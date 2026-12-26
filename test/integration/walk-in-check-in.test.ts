// test/integration/walk-in-check-in.test.ts
//
// A walk-in can be checked in as the entry is made (checkIn true in the
// director's request, sent by the "Check in now" box of the walkInCheckIn
// switch). The check-in is part of the same batch as the entry:
// - asked for, the entry is written checked in, and the answer carries the time;
// - left out or false, the entry is not checked in, as it always was;
// - a walk-in that is refused (the event is full, the player is already in,
//   the section or the US Chess ID is wrong) leaves nothing behind, checked in
//   or not;
// - only someone who may manage this event can add a walk-in at all, and a
//   refusal writes nothing;
// - anything but true or false is refused in plain words.
// Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedDirector, seedMember, seedTournament, seedTournamentDirector } from './factories'

import { onRequestPost as walkInPost } from '../../functions/api/admin/tournaments/[id]/walk-ins'
import { onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'

beforeEach(resetHarness)

const walkIn = (as: string | undefined, tournamentId: string, body: Record<string, unknown> = {}) =>
  invoke(walkInPost, { method: 'POST', as, params: { id: tournamentId }, body: { fullName: 'Door Example', section: 'Open', ...body } })

interface EntryRow { id: string; checked_in_at: string | null; payment_status: string; withdrawn_at: string | null; waitlisted_at: string | null }
const entries = async (tournamentId: string) =>
  (await env.DB.prepare('SELECT id, checked_in_at, payment_status, withdrawn_at, waitlisted_at FROM registrations WHERE tournament_id = ? ORDER BY registered_at, id')
    .bind(tournamentId).all<EntryRow>()).results ?? []
const count = async (sqlText: string, ...binds: unknown[]) =>
  (await env.DB.prepare(sqlText).bind(...binds).first<{ n: number }>())?.n ?? 0
const guests = () => count(`SELECT COUNT(*) n FROM members WHERE role = 'guest'`)

describe('a walk-in checked in as it is added', () => {
  it('writes the entry checked in when asked, and the answer carries the time', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 20 }] })
    const before = Date.now()
    const res = await walkIn(admin, tournamentId, { checkIn: true })
    expect(res.status).toBe(201)
    const answer = await res.json() as { registration: { id: string; checked_in_at: string | null }; guestId: string }
    const rows = await entries(tournamentId)
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe(answer.registration.id)
    expect(rows[0].checked_in_at).not.toBeNull()
    expect(answer.registration.checked_in_at).toBe(rows[0].checked_in_at)
    const at = Date.parse(rows[0].checked_in_at as string)
    expect(at).toBeGreaterThanOrEqual(before - 1000)
    expect(at).toBeLessThanOrEqual(Date.now() + 1000)
    // The rest of the walk-in is as it always was: paid at the door, one guest record, one payment row.
    expect(rows[0].payment_status).toBe('paid')
    expect(await count('SELECT COUNT(*) n FROM payments WHERE reference_id = ?', rows[0].id)).toBe(1)
  })

  it.each([
    ['left out', {}],
    ['false', { checkIn: false }],
  ])('leaves the entry not checked in when checkIn is %s', async (_label, body) => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 0 }] })
    const res = await walkIn(admin, tournamentId, body)
    expect(res.status).toBe(201)
    const answer = await res.json() as { registration: { checked_in_at: string | null } }
    expect(answer.registration.checked_in_at).toBeNull()
    expect((await entries(tournamentId))[0].checked_in_at).toBeNull()
  })

  it('works with a fee still owed: checked in and pending', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 20 }] })
    expect((await walkIn(admin, tournamentId, { checkIn: true, markPaid: false })).status).toBe(201)
    const [row] = await entries(tournamentId)
    expect(row.payment_status).toBe('pending')
    expect(row.checked_in_at).not.toBeNull()
  })

  it('lets the director of the event do it, and the check-in can be taken back afterwards', async () => {
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 0 }] })
    const director = await seedDirector()
    await seedTournamentDirector(tournamentId, director)
    expect((await walkIn(director, tournamentId, { checkIn: true })).status).toBe(201)
    const [row] = await entries(tournamentId)
    expect(row.checked_in_at).not.toBeNull()
    const undo = await invoke(registrationPatch, { method: 'PATCH', as: director, params: { id: row.id }, body: { checkedIn: false } })
    expect(undo.status).toBe(200)
    expect((await entries(tournamentId))[0].checked_in_at).toBeNull()
  })

  it('checks in only the walk-in just added, not the entries already there', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 0 }] })
    expect((await walkIn(admin, tournamentId, { fullName: 'First Example' })).status).toBe(201)
    const second = await walkIn(admin, tournamentId, { fullName: 'Second Example', checkIn: true })
    const { registration } = await second.json() as { registration: { id: string } }
    const rows = await entries(tournamentId)
    expect(rows).toHaveLength(2)
    expect(rows.filter((r) => r.checked_in_at !== null).map((r) => r.id)).toEqual([registration.id])
  })
})

describe('a refused walk-in is checked in nowhere', () => {
  it('a full event: told it is full, and no entry, guest record or check-in is left', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee: 0 }] })
    expect((await walkIn(admin, tournamentId, { fullName: 'First Example' })).status).toBe(201)
    const guestsBefore = await guests()
    const res = await walkIn(admin, tournamentId, { fullName: 'Late Example', checkIn: true })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'This tournament is full' })
    const rows = await entries(tournamentId)
    expect(rows).toHaveLength(1)
    expect(rows[0].checked_in_at).toBeNull()
    expect(await guests()).toBe(guestsBefore)
  })

  it('a player already entered: refused, and the entry they have is not checked in by the second try', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ isRated: true, sections: [{ name: 'Open', entryFee: 0 }] })
    expect((await walkIn(admin, tournamentId, { uscfId: '12345678' })).status).toBe(201)
    const res = await walkIn(admin, tournamentId, { uscfId: '12345678', checkIn: true })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'A player with this US Chess ID is already registered.' })
    const rows = await entries(tournamentId)
    expect(rows).toHaveLength(1)
    expect(rows[0].checked_in_at).toBeNull()
  })

  it.each([
    ['a section the event does not have', { section: 'No Such Section' }, 400, 'Invalid section'],
    ['a US Chess ID that is not 8 digits', { uscfId: '123' }, 400, 'A US Chess ID is 8 digits.'],
    ['no name', { fullName: '   ' }, 400, "Enter the player's name."],
  ])('%s: refused with nothing written', async (_label, body, status, words) => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 0 }] })
    const guestsBefore = await guests()
    const res = await walkIn(admin, tournamentId, { ...body, checkIn: true })
    expect(res.status).toBe(status)
    expect(JSON.stringify(await res.json())).toContain(words)
    expect(await entries(tournamentId)).toEqual([])
    expect(await guests()).toBe(guestsBefore)
  })

  it('a rated event with no US Chess ID: refused with nothing written', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ isRated: true, sections: [{ name: 'Open', entryFee: 0 }] })
    const res = await walkIn(admin, tournamentId, { checkIn: true })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: string }).error).toBe('A US Chess ID is required for walk-ins to rated tournaments.')
    expect(await entries(tournamentId)).toEqual([])
  })
})

describe('who may add a checked-in walk-in', () => {
  it('refuses a visitor who is not signed in, a plain member and the director of another event, and writes nothing', async () => {
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 0 }] })
    const otherEvent = await seedTournament({ sections: [{ name: 'Open', entryFee: 0 }] })
    const member = await seedMember()
    const otherDirector = await seedDirector()
    await seedTournamentDirector(otherEvent, otherDirector)
    const guestsBefore = await guests()

    expect((await walkIn(undefined, tournamentId, { checkIn: true })).status).toBe(401)
    expect((await walkIn(member, tournamentId, { checkIn: true })).status).toBe(403)
    expect((await walkIn(otherDirector, tournamentId, { checkIn: true })).status).toBe(403)

    expect(await entries(tournamentId)).toEqual([])
    expect(await guests()).toBe(guestsBefore)
  })
})

describe('what checkIn may be', () => {
  it.each([['the word yes', 'yes'], ['the number 1', 1], ['nothing (null)', null]])('refuses %s in plain words and writes nothing', async (_label, value) => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 0 }] })
    const res = await walkIn(admin, tournamentId, { checkIn: value })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain('Say whether to check the player in.')
    expect(await entries(tournamentId)).toEqual([])
  })
})
