// test/integration/walk-in-seats.test.ts
//
// A walk-in takes a seat like any other entry. The director's request
// counts the seats and then writes the guest record, the entry and the cash
// or check payment row. When an online entry (or a second director at the
// door) arrives at the same moment, both used to see one seat left and both
// wrote. The walk-in's entry now goes through the guarded insert online
// entries use (functions/utils/registration/guardedEntries.ts): the one that
// misses the seat is told the event is full, and nothing of it is left, no
// entry, no payment row and no guest record.
//
// Requests started together with Promise.all do not always meet in the
// harness: one can finish its count and its write before the other counts.
// So the races for one seat hold the first request's write until the other
// request has finished (holdWrites below), the order in which an oversell
// happens: both count one seat left, then both write.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedDirector, seedMember, seedTournament, seedTournamentDirector } from './factories'

import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as walkInPost } from '../../functions/api/admin/tournaments/[id]/walk-ins'

beforeEach(resetHarness)

const count = async (sqlText: string, ...binds: unknown[]) =>
  (await env.DB.prepare(sqlText).bind(...binds).first<{ n: number }>())?.n ?? 0

const entered = (tournamentId: string) =>
  count('SELECT COUNT(*) n FROM registrations WHERE tournament_id = ?', tournamentId)

/** Payment rows for the event's entries, matched by the entry id they were written for. */
const paymentRows = (tournamentId: string) =>
  count(`SELECT COUNT(*) n FROM payments WHERE type = 'tournament' AND reference_id LIKE ?`, `reg-${tournamentId}-%`)

/** Payment rows whose entry does not exist. */
const strayPayments = (tournamentId: string) =>
  count(
    `SELECT COUNT(*) n FROM payments p WHERE p.reference_id LIKE ?
      AND NOT EXISTS (SELECT 1 FROM registrations r WHERE r.id = p.reference_id)`,
    `reg-${tournamentId}-%`,
  )

const allGuests = () => count(`SELECT COUNT(*) n FROM members WHERE role = 'guest'`)

/** Guest records with no entry anywhere: what a walk-in that missed its seat must not leave. */
const allOrphanGuests = () => count(
  `SELECT COUNT(*) n FROM members m WHERE m.role = 'guest'
    AND NOT EXISTS (SELECT 1 FROM registrations r WHERE r.member_id = m.id)`,
)

/**
 * The guest records a test adds, and how many of those have no entry. The
 * database is shared by the tests in this file, so each test counts from
 * where it starts.
 */
const watchGuests = async () => {
  const [guestsBefore, orphansBefore] = [await allGuests(), await allOrphanGuests()]
  return {
    added: async () => (await allGuests()) - guestsBefore,
    orphans: async () => (await allOrphanGuests()) - orphansBefore,
  }
}

/**
 * The database as one request sees it, with its batched writes held: `reached`
 * settles when the request gets to its write, after every check it makes,
 * and the write runs once `release` is called.
 */
const holdWrites = () => {
  let reachedWrite!: () => void
  const reached = new Promise<void>((resolve) => { reachedWrite = resolve })
  let release!: () => void
  const released = new Promise<void>((resolve) => { release = resolve })
  const db = new Proxy(env.DB, {
    get(target, prop) {
      if (prop === 'batch') {
        return async (statements: D1PreparedStatement[]) => {
          reachedWrite()
          await released
          return target.batch(statements)
        }
      }
      const value = Reflect.get(target, prop)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
  return { db, reached, release }
}

const walkIn = (as: string, tournamentId: string, body: Record<string, unknown> = {}, db?: D1Database) =>
  invoke(walkInPost, {
    method: 'POST', as, params: { id: tournamentId }, body: { fullName: 'Door Player', section: 'Open', ...body },
    ...(db ? { env: { DB: db } } : {}),
  })

const register = (memberId: string, tournamentId: string, db?: D1Database) =>
  invoke(registrationsPost, {
    method: 'POST', as: memberId, body: { tournamentId, section: 'Open' }, ...(db ? { env: { DB: db } } : {}),
  })

/**
 * Two requests for the last seat, started together. The first counts the
 * seats and gets to its write, the second then runs to the end, and only
 * after that is the first one's write let through.
 */
const race = async <A, B>(first: (db: D1Database) => Promise<A>, second: () => Promise<B>): Promise<[A, B]> => {
  const held = holdWrites()
  return Promise.all([
    first(held.db),
    (async () => {
      await held.reached
      try {
        return await second()
      } finally {
        held.release()
      }
    })(),
  ])
}

const fullOnline = { error: 'This tournament is full. You can join the waitlist.', full: true }

describe('a walk-in and an online entry going for the last seat at the same moment', () => {
  it.each([
    ['a free section', 0],
    ['a paid section', 20],
  ])('%s: the online entry writes first', async (_label, entryFee) => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee }] })
    const member = await seedMember()
    const guests = await watchGuests()

    const [atTheDoor, online] = await race(
      (db) => walkIn(admin, tournamentId, {}, db),
      () => register(member, tournamentId),
    )

    expect(online.status).toBe(201)
    if (entryFee > 0) {
      // Still unpaid, the online entry takes no place, so the walk-in gets it.
      expect(atTheDoor.status).toBe(201)
      expect(await entered(tournamentId)).toBe(2)
      expect(await paymentRows(tournamentId)).toBe(2)
    } else {
      // The walk-in is told the event is full and leaves no guest record.
      expect(atTheDoor.status).toBe(400)
      expect(await atTheDoor.json()).toEqual({ error: 'This tournament is full' })
      expect(await entered(tournamentId)).toBe(1)
      expect(await paymentRows(tournamentId)).toBe(1)
    }
    expect(await strayPayments(tournamentId)).toBe(0)
    expect(await guests.added()).toBe(entryFee > 0 ? 1 : 0)
    expect(await guests.orphans()).toBe(0)
  })

  it.each([
    ['a free section', 0],
    ['a paid section', 20],
  ])('%s: the walk-in writes first, so the online entry is told the event is full', async (_label, entryFee) => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee }] })
    const member = await seedMember()
    const guests = await watchGuests()

    const [online, atTheDoor] = await race(
      (db) => register(member, tournamentId, db),
      () => walkIn(admin, tournamentId),
    )

    expect(atTheDoor.status).toBe(201)
    expect(online.status).toBe(400)
    expect(await online.json()).toEqual(fullOnline)
    expect(await entered(tournamentId)).toBe(1)
    expect(await paymentRows(tournamentId)).toBe(1)
    expect(await strayPayments(tournamentId)).toBe(0)
    expect(await guests.added()).toBe(1)
    expect(await guests.orphans()).toBe(0)
  })

  it('started together with nothing held: one of them is entered, and no guest record is left over', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee: 0 }] })
    const member = await seedMember()
    const guests = await watchGuests()

    const [atTheDoor, online] = await Promise.all([walkIn(admin, tournamentId), register(member, tournamentId)])

    expect([atTheDoor.status, online.status].sort()).toEqual([201, 400])
    if (atTheDoor.status === 400) expect(await atTheDoor.json()).toEqual({ error: 'This tournament is full' })
    else expect(await online.json()).toEqual(fullOnline)
    expect(await entered(tournamentId)).toBe(1)
    expect(await paymentRows(tournamentId)).toBe(1)
    expect(await guests.added()).toBe(atTheDoor.status === 201 ? 1 : 0)
    expect(await guests.orphans()).toBe(0)
  })
})

describe('two directors entering walk-ins for the last seat at the same moment', () => {
  it('one walk-in is entered and the other is told the event is full, leaving nothing behind', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee: 20 }] })
    const admin = await seedAdmin()
    const director = await seedDirector()
    await seedTournamentDirector(tournamentId, director)
    const guests = await watchGuests()

    const [lost, won] = await race(
      (db) => walkIn(admin, tournamentId, { fullName: 'Door Player One' }, db),
      () => walkIn(director, tournamentId, { fullName: 'Door Player Two' }),
    )

    expect(won.status).toBe(201)
    expect(lost.status).toBe(400)
    expect(await lost.json()).toEqual({ error: 'This tournament is full' })
    const body = await won.json<{ guestId: string; registration: { member_id: string } }>()
    expect(body.registration.member_id).toBe(body.guestId)
    expect(await entered(tournamentId)).toBe(1)
    expect(await paymentRows(tournamentId)).toBe(1)
    expect(await strayPayments(tournamentId)).toBe(0)
    expect(await guests.added()).toBe(1)
    expect(await guests.orphans()).toBe(0)
    expect(await env.DB.prepare(
      `SELECT full_name FROM members WHERE role = 'guest' AND id = ?`,
    ).bind(body.guestId).first()).toEqual({ full_name: 'Door Player Two' })
  })

  it('five walk-ins for two seats: two are entered, three are turned away with nothing left behind', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 2, sections: [{ name: 'Open', entryFee: 0 }] })
    const guests = await watchGuests()

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => walkIn(admin, tournamentId, { fullName: `Door Player ${n}` })),
    )

    expect(results.filter((r) => r.status === 201)).toHaveLength(2)
    expect(results.filter((r) => r.status === 400)).toHaveLength(3)
    expect(await entered(tournamentId)).toBe(2)
    expect(await paymentRows(tournamentId)).toBe(2)
    expect(await guests.added()).toBe(2)
    expect(await guests.orphans()).toBe(0)
  })
})

describe('the same player entered twice by US Chess ID', () => {
  const alreadyIn = { error: 'A player with this US Chess ID is already registered.' }

  it('two directors entering the same US Chess ID at the same moment: one entry, the other told the player is in', async () => {
    const tournamentId = await seedTournament({ maxPlayers: null, sections: [{ name: 'Open', entryFee: 20 }] })
    const admin = await seedAdmin()
    const director = await seedDirector()
    await seedTournamentDirector(tournamentId, director)
    const guests = await watchGuests()

    const [lost, won] = await race(
      (db) => walkIn(admin, tournamentId, { uscfId: '12345678' }, db),
      () => walkIn(director, tournamentId, { uscfId: '12345678' }),
    )

    expect(won.status).toBe(201)
    expect(lost.status).toBe(409)
    expect(await lost.json()).toEqual(alreadyIn)
    expect(await entered(tournamentId)).toBe(1)
    expect(await paymentRows(tournamentId)).toBe(1)
    expect(await strayPayments(tournamentId)).toBe(0)
    expect(await guests.added()).toBe(1)
    expect(await guests.orphans()).toBe(0)
  })

  it('a player already in a full event is told they are in, not that the event is full', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee: 0 }] })
    const guests = await watchGuests()
    expect((await walkIn(admin, tournamentId, { uscfId: '12345678' })).status).toBe(201)

    const again = await walkIn(admin, tournamentId, { uscfId: '12345678', fullName: 'Door Player Again' })

    expect(again.status).toBe(409)
    expect(await again.json()).toEqual(alreadyIn)
    expect(await guests.added()).toBe(1)
  })

  it('the same answer when the event filled and the player was entered after the checks', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee: 0 }] })
    const admin = await seedAdmin()
    const director = await seedDirector()
    await seedTournamentDirector(tournamentId, director)
    const guests = await watchGuests()

    const [lost, won] = await race(
      (db) => walkIn(admin, tournamentId, { uscfId: '12345678' }, db),
      () => walkIn(director, tournamentId, { uscfId: '12345678' }),
    )

    expect(won.status).toBe(201)
    expect(lost.status).toBe(409)
    expect(await lost.json()).toEqual(alreadyIn)
    expect(await entered(tournamentId)).toBe(1)
    expect(await guests.added()).toBe(1)
    expect(await guests.orphans()).toBe(0)
  })

  it('two different US Chess IDs at the same moment are both entered', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: null, sections: [{ name: 'Open', entryFee: 0 }] })

    const [first, second] = await race(
      (db) => walkIn(admin, tournamentId, { uscfId: '12345678' }, db),
      () => walkIn(admin, tournamentId, { uscfId: '87654321' }),
    )

    expect([first.status, second.status]).toEqual([201, 201])
    expect(await entered(tournamentId)).toBe(2)
  })

  it('entering the same US Chess ID again later is refused, and leaves no guest record', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 0 }] })
    const guests = await watchGuests()
    expect((await walkIn(admin, tournamentId, { uscfId: '12345678' })).status).toBe(201)

    const again = await walkIn(admin, tournamentId, { uscfId: '12345678', fullName: 'Door Player Again' })

    expect(again.status).toBe(409)
    expect(await again.json()).toEqual(alreadyIn)
    expect(await entered(tournamentId)).toBe(1)
    expect(await guests.added()).toBe(1)
    expect(await guests.orphans()).toBe(0)
  })
})

describe('a walk-in with no race', () => {
  it('enters a free event with no limit: paid, with a zero payment row and no Stripe session', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: null, entryFee: 0, sections: [{ name: 'Open', entryFee: 0 }] })

    const res = await walkIn(admin, tournamentId, { uscfId: '12345678', uscfRating: 1432 })

    expect(res.status).toBe(201)
    const body = await res.json<{
      guestId: string
      registration: { id: string; member_id: string; section: string; section_id: string | null; payment_status: string; rating_at_entry: number | null; bye_rounds: string | null }
    }>()
    const sectionId = (await env.DB.prepare(
      'SELECT id FROM tournament_sections WHERE tournament_id = ? AND name = ?',
    ).bind(tournamentId, 'Open').first<{ id: string }>())?.id
    expect(body.registration).toMatchObject({
      member_id: body.guestId,
      section: 'Open',
      section_id: sectionId,
      payment_status: 'paid',
      rating_at_entry: 1432,
      bye_rounds: null,
    })
    expect(await env.DB.prepare(
      'SELECT amount, status, stripe_session_id, member_id FROM payments WHERE reference_id = ?',
    ).bind(body.registration.id).first()).toEqual({ amount: 0, status: 'completed', stripe_session_id: null, member_id: body.guestId })
    expect(await env.DB.prepare('SELECT role, membership_status, uscf_id, uscf_rating FROM members WHERE id = ?').bind(body.guestId).first())
      .toEqual({ role: 'guest', membership_status: 'none', uscf_id: '12345678', uscf_rating: 1432 })
  })

  it.each([
    ['paid at the door', true, 'paid', 'completed'],
    ['still owing the fee', false, 'pending', 'pending'],
  ] as const)('%s: the entry and its cash or check payment row say so', async (_label, markPaid, entryStatus, paymentStatus) => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 4, sections: [{ name: 'Open', entryFee: 30 }] })

    const res = await walkIn(admin, tournamentId, { markPaid })

    expect(res.status).toBe(201)
    const body = await res.json<{ guestId: string; registration: { id: string; payment_status: string } }>()
    expect(body.registration.payment_status).toBe(entryStatus)
    expect(await env.DB.prepare(
      'SELECT amount, status, stripe_session_id, type FROM payments WHERE reference_id = ?',
    ).bind(body.registration.id).first()).toEqual({ amount: 30, status: paymentStatus, stripe_session_id: null, type: 'tournament' })
  })

  it('a full event turns a walk-in away and leaves no guest record', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee: 0 }] })
    const guests = await watchGuests()
    expect((await walkIn(admin, tournamentId)).status).toBe(201)

    const res = await walkIn(admin, tournamentId, { fullName: 'Door Player Two' })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'This tournament is full' })
    expect(await guests.added()).toBe(1)
  })

  it('stays for the director: a member is refused and nothing is written', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 2, sections: [{ name: 'Open', entryFee: 0 }] })
    const guests = await watchGuests()

    const res = await walkIn(await seedMember(), tournamentId)

    expect(res.status).toBe(403)
    expect(await entered(tournamentId)).toBe(0)
    expect(await guests.added()).toBe(0)
  })
})
