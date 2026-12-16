// test/integration/registration-races.test.ts
//
// Requests that arrive together. Each one checks "is there a seat" and "is
// this member already entered", and writes several statements later (for a
// paid section, a Stripe call later). With the checks and the write apart,
// every request passes the checks: the event goes over its limit, or one
// member ends up entered twice. The checks are now part of the insert
// (functions/utils/registration/guardedEntries.ts), so the requests that lose
// are answered as a full event or an entry already made, and nothing is
// written for them: no entry and no payment row.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke, resetHarness, stripeSessions } from './harness'
import { seedMember, seedRegistration, seedTournament } from './factories'

import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'

beforeEach(resetHarness)
afterEach(() => { vi.restoreAllMocks() })

const count = async (sqlText: string, ...binds: unknown[]) =>
  (await env.DB.prepare(sqlText).bind(...binds).first<{ n: number }>())?.n ?? 0

/** Every entry in the event, seated or waiting. */
const entered = (tournamentId: string) =>
  count('SELECT COUNT(*) n FROM registrations WHERE tournament_id = ?', tournamentId)

const seated = (tournamentId: string) =>
  count('SELECT COUNT(*) n FROM registrations WHERE tournament_id = ? AND waitlisted_at IS NULL', tournamentId)

const waiting = (tournamentId: string) =>
  count('SELECT COUNT(*) n FROM registrations WHERE tournament_id = ? AND waitlisted_at IS NOT NULL', tournamentId)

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

const register = (memberId: string, tournamentId: string, extra: Record<string, unknown> = {}) =>
  invoke(registrationsPost, { method: 'POST', as: memberId, body: { tournamentId, section: 'Open', ...extra } })

const sections = (entryFee: number) => [{ name: 'Open', entryFee }]

describe('ten people going for three seats at the same moment', () => {
  it.each([
    ['a free section', 0],
    ['a paid section', 20],
  ])('%s: exactly three are entered and seven are told the event is full', async (_label, entryFee) => {
    const tournamentId = await seedTournament({ maxPlayers: 3, sections: sections(entryFee) })
    const people: string[] = []
    for (let i = 0; i < 10; i++) people.push(await seedMember())

    const results = await Promise.all(people.map((m) => register(m, tournamentId)))

    expect(results.filter((r) => r.status === 201)).toHaveLength(3)
    const turnedAway = results.filter((r) => r.status === 400)
    expect(turnedAway).toHaveLength(7)
    for (const r of turnedAway) {
      expect(await r.json()).toEqual({ error: 'This tournament is full. You can join the waitlist.', full: true })
    }
    expect(await entered(tournamentId)).toBe(3)
    expect(await paymentRows(tournamentId)).toBe(3)
    expect(await strayPayments(tournamentId)).toBe(0)
  })
})

describe('two people going for the last seat, both asking for the waitlist if it is gone', () => {
  it.each([
    ['a free section', 0],
    ['a paid section', 20],
  ])('%s: one is entered and the one who misses it is put on the waitlist, not told the event is full', async (_label, entryFee) => {
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: sections(entryFee) })
    const a = await seedMember()
    const b = await seedMember()

    const results = await Promise.all([
      register(a, tournamentId, { waitlist: true }),
      register(b, tournamentId, { waitlist: true }),
    ])

    expect(results.map((r) => r.status)).toEqual([201, 201])
    const bodies = await Promise.all(results.map((r) =>
      r.json<{ registration: { waitlisted?: boolean }; paymentUrl: string | null }>()))
    const onWaitlist = bodies.filter((body) => body.registration.waitlisted)
    expect(onWaitlist).toHaveLength(1)
    expect(onWaitlist[0].paymentUrl).toBeNull()
    expect(await seated(tournamentId)).toBe(1)
    expect(await waiting(tournamentId)).toBe(1)
    // The waitlist costs nothing until a spot is offered: the one payment row is the seat's.
    expect(await paymentRows(tournamentId)).toBe(1)
    expect(await strayPayments(tournamentId)).toBe(0)
  })

  it('a request that did not ask for the waitlist is still told the event is full', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: sections(0) })
    const a = await seedMember()
    const b = await seedMember()

    const results = await Promise.all([register(a, tournamentId), register(b, tournamentId)])

    expect(results.map((r) => r.status).sort()).toEqual([201, 400])
    expect(await results.find((r) => r.status === 400)!.json()).toMatchObject({ full: true })
    expect(await entered(tournamentId)).toBe(1)
  })
})

describe('one member submitting the form twice at the same moment', () => {
  it.each([
    ['a free section', 0],
    ['a paid section', 20],
  ])('%s: entered once, with one payment row', async (_label, entryFee) => {
    const tournamentId = await seedTournament({ sections: sections(entryFee) })
    const member = await seedMember()

    const results = await Promise.all([register(member, tournamentId), register(member, tournamentId)])

    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    const refused = results.find((r) => r.status === 409)!
    expect(await refused.json()).toEqual({ error: 'You are already registered for this tournament' })
    expect(await entered(tournamentId)).toBe(1)
    expect(await paymentRows(tournamentId)).toBe(1)
    expect(await strayPayments(tournamentId)).toBe(0)
  })

  it('joining the waitlist twice at the same moment puts the member on it once', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: sections(20) })
    await seedRegistration({ tournamentId, memberId: await seedMember() })
    const member = await seedMember()

    const results = await Promise.all([
      register(member, tournamentId, { waitlist: true }),
      register(member, tournamentId, { waitlist: true }),
    ])

    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect(await results.find((r) => r.status === 409)!.json())
      .toEqual({ error: "You're already on the waitlist for this tournament" })
    expect(await count(
      'SELECT COUNT(*) n FROM registrations WHERE tournament_id = ? AND member_id = ?', tournamentId, member,
    )).toBe(1)
  })
})

describe('family checkouts racing for the last seats', () => {
  const family = async () => {
    const parent = await seedMember()
    const kids = [await seedMember(), await seedMember()]
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id IN (?, ?)').bind(parent, ...kids).run()
    return { parent, kids }
  }
  const registerFamily = (f: { parent: string; kids: string[] }, tournamentId: string) =>
    invoke(batchPost, {
      method: 'POST', as: f.parent,
      body: { tournamentId, entries: f.kids.map((memberId) => ({ memberId, section: 'Open' })) },
    })
  const familiesEntered = (tournamentId: string) => count(
    'SELECT COUNT(DISTINCT m.guardian_id) n FROM registrations r JOIN members m ON m.id = r.member_id WHERE r.tournament_id = ?',
    tournamentId,
  )

  it.each([
    ['a free section', 0],
    ['a paid section', 20],
  ])('%s: one family gets both of the last two seats, the other gets none and no payment rows', async (_label, entryFee) => {
    const tournamentId = await seedTournament({ maxPlayers: 2, sections: sections(entryFee) })
    const one = await family()
    const two = await family()

    const results = await Promise.all([registerFamily(one, tournamentId), registerFamily(two, tournamentId)])

    expect(results.map((r) => r.status).sort()).toEqual([201, 400])
    expect(await entered(tournamentId)).toBe(2)
    expect(await familiesEntered(tournamentId)).toBe(1)
    expect(await paymentRows(tournamentId)).toBe(2)
    expect(await strayPayments(tournamentId)).toBe(0)
  })

  it('one family submitting twice at the same moment is entered once', async () => {
    const tournamentId = await seedTournament({ sections: sections(20) })
    const one = await family()

    const results = await Promise.all([registerFamily(one, tournamentId), registerFamily(one, tournamentId)])

    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect((await results.find((r) => r.status === 409)!.json<{ error: string }>()).error)
      .toMatch(/is already registered for this tournament$/)
    expect(await entered(tournamentId)).toBe(2)
    expect(await paymentRows(tournamentId)).toBe(2)
    expect(await strayPayments(tournamentId)).toBe(0)
  })

  it('the losing family is told the event is full, and its checkout holds no payment rows', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 2, sections: sections(20) })
    const one = await family()
    const two = await family()

    const results = await Promise.all([registerFamily(one, tournamentId), registerFamily(two, tournamentId)])

    const lost = results.find((r) => r.status === 400)!
    expect(await lost.json()).toEqual({ error: 'This tournament is full' })
    // Both families reached Stripe. The checkout handed to the winner has its
    // two payment rows; the loser's was never handed out and has none, so
    // nothing can be paid through it.
    expect(stripeSessions).toHaveLength(2)
    const won = await results.find((r) => r.status === 201)!.json<{ paymentUrl: string }>()
    const handedOut = stripeSessions.find((s) => s.url === won.paymentUrl)!
    const notHandedOut = stripeSessions.find((s) => s !== handedOut)!
    expect(await count('SELECT COUNT(*) n FROM payments WHERE stripe_session_id = ?', handedOut.id)).toBe(2)
    expect(await count('SELECT COUNT(*) n FROM payments WHERE stripe_session_id = ?', notHandedOut.id)).toBe(0)
  })
})

describe('two entries made in the same millisecond', () => {
  it.each([
    ['a free section', 0],
    ['a paid section', 20],
  ])('%s: both are entered, each with its own id', async (_label, entryFee) => {
    const tournamentId = await seedTournament({ sections: sections(entryFee) })
    const a = await seedMember()
    const b = await seedMember()
    const frozen = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(frozen)

    const first = await register(a, tournamentId)
    const second = await register(b, tournamentId)

    expect([first.status, second.status]).toEqual([201, 201])
    const ids = await Promise.all([first, second].map(async (r) => (await r.json<{ registration: { id: string } }>()).registration.id))
    expect(new Set(ids).size).toBe(2)
    expect(await entered(tournamentId)).toBe(2)
    expect(await paymentRows(tournamentId)).toBe(2)
  })

  it('two players joining the waitlist in the same millisecond are both on it', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: sections(20) })
    await seedRegistration({ tournamentId, memberId: await seedMember() })
    const a = await seedMember()
    const b = await seedMember()
    vi.spyOn(Date, 'now').mockReturnValue(Date.now())

    const first = await register(a, tournamentId, { waitlist: true })
    const second = await register(b, tournamentId, { waitlist: true })

    expect([first.status, second.status]).toEqual([201, 201])
    expect(await waiting(tournamentId)).toBe(2)
  })
})
