// test/integration/registration-byes-walk-ins.test.ts
//
// Byes asked for at entry follow one set of rules on every path (alone, on
// the waitlist, in a family checkout): whole round numbers, a round asked
// for twice counted once, at most one less than the number of rounds, and
// only rounds the event has (functions/utils/registration/byes.ts). And a
// walk-in counts seats as online registration does: people on the waitlist
// do not hold one.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'

import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPost as walkInPost } from '../../functions/api/admin/tournaments/[id]/walk-ins'

beforeEach(resetHarness)

const register = (as: string, body: Record<string, unknown>) =>
  invoke(registrationsPost, { method: 'POST', as, body })

const byesOf = async (memberId: string) => (await env.DB.prepare(
  'SELECT bye_rounds FROM registrations WHERE member_id = ?',
).bind(memberId).first<{ bye_rounds: string | null }>())?.bye_rounds

const errorOf = async (res: { json: <T>() => Promise<T> }) => (await res.json<{ error: string }>()).error

describe('byes asked for when joining the waitlist', () => {
  it('are checked as for an entry, since the waitlist entry becomes one, byes and all', async () => {
    const tournamentId = await seedTournament({ rounds: 4, maxPlayers: 1, sections: [{ name: 'Open', entryFee: 0 }] })
    await seedRegistration({ tournamentId, memberId: await seedMember() })
    const waiting = await seedMember()

    const notARound = await register(waiting, { tournamentId, section: 'Open', waitlist: true, byeRounds: [9] })
    expect(notARound.status).toBe(400)
    expect(await errorOf(notARound)).toBe('Round 9 is not valid for this tournament')
    const everyRound = await register(waiting, { tournamentId, section: 'Open', waitlist: true, byeRounds: [1, 2, 3, 4] })
    expect(everyRound.status).toBe(400)
    expect(await errorOf(everyRound)).toBe('You can request at most 3 byes (one less than total rounds)')
    const half = await register(waiting, { tournamentId, section: 'Open', waitlist: true, byeRounds: [1.5] })
    expect(half.status).toBe(400)
    expect(await errorOf(half)).toBe('Each bye must be a whole round number.')
    expect(await byesOf(waiting)).toBeUndefined()

    const fine = await register(waiting, { tournamentId, section: 'Open', waitlist: true, byeRounds: [2, 2] })
    expect(fine.status).toBe(201)
    expect((await fine.json<{ registration: { waitlisted?: boolean } }>()).registration.waitlisted).toBe(true)
    expect(await byesOf(waiting)).toBe('[2]')
  })
})

describe('byes asked for when entering alone', () => {
  it('must be whole rounds', async () => {
    const tournamentId = await seedTournament({ rounds: 4, sections: [{ name: 'Open', entryFee: 0 }] })
    const half = await seedMember()
    expect((await register(half, { tournamentId, section: 'Open', byeRounds: [1.5] })).status).toBe(400)
    expect((await register(half, { tournamentId, section: 'Open', byeRounds: ['2'] })).status).toBe(400)
    expect(await byesOf(half)).toBeUndefined()
  })

  it('count a round asked for twice once, and store it once, in order', async () => {
    const tournamentId = await seedTournament({ rounds: 4, sections: [{ name: 'Open', entryFee: 0 }] })
    const twice = await seedMember()
    expect((await register(twice, { tournamentId, section: 'Open', byeRounds: [3, 1, 3] })).status).toBe(201)
    expect(await byesOf(twice)).toBe('[1,3]')
  })

  it('a round repeated does not use up the limit: two rounds of three, one sent twice, are allowed', async () => {
    const tournamentId = await seedTournament({ rounds: 3, sections: [{ name: 'Open', entryFee: 0 }] })
    const member = await seedMember()
    expect((await register(member, { tournamentId, section: 'Open', byeRounds: [1, 1, 2] })).status).toBe(201)
    expect(await byesOf(member)).toBe('[1,2]')
  })
})

describe('byes in a family checkout', () => {
  it('follow the same rules as entering alone', async () => {
    const tournamentId = await seedTournament({ rounds: 4, sections: [{ name: 'Open', entryFee: 0 }] })
    const parent = await seedMember()
    const child = await seedMember()
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
    const enter = (byeRounds: unknown) => invoke(batchPost, {
      method: 'POST', as: parent, body: { tournamentId, entries: [{ memberId: child, section: 'Open', byeRounds }] },
    })

    // Not a list, or not numbers: refused before the handler reads them.
    for (const bad of ['2', 2, ['2']]) {
      expect((await enter(bad)).status, JSON.stringify(bad)).toBe(400)
    }
    // Not whole rounds, not a round of this event, every round.
    for (const bad of [[1.5], [9], [1, 2, 3, 4]]) {
      const res = await enter(bad)
      expect(res.status, JSON.stringify(bad)).toBe(400)
      expect(await errorOf(res)).toMatch(/bye/)
    }
    expect(await byesOf(child)).toBeUndefined()

    // A round asked for twice counts once, and is stored once.
    const fine = await enter([3, 1, 3, 1])
    expect(fine.status).toBe(201)
    expect(await byesOf(child)).toBe('[1,3]')
  })
})

describe('a walk-in and the waitlist', () => {
  it('people on the waitlist do not take a seat away from a walk-in', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 2, sections: [{ name: 'Open', entryFee: 0 }] })
    const leaving = await seedRegistration({ tournamentId, memberId: await seedMember() })
    await seedRegistration({ tournamentId, memberId: await seedMember() })
    const waiting = await seedMember()
    expect((await register(waiting, { tournamentId, section: 'Open', waitlist: true })).status).toBe(201)

    const walkIn = () => invoke(walkInPost, {
      method: 'POST', as: admin, params: { id: tournamentId }, body: { fullName: 'Door Player', section: 'Open' },
    })
    // Two entered, one waiting: full.
    const full = await walkIn()
    expect(full.status).toBe(400)
    expect(await errorOf(full)).toBe('This tournament is full')

    // One player withdraws. There is a free seat now, and the director can
    // give it to someone at the door; the person waiting does not hold it.
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE id = ?`).bind(leaving).run()
    expect((await walkIn()).status).toBe(201)
    // And that filled it again.
    expect((await walkIn()).status).toBe(400)
  })

  it('a walk-in is allowed when only waitlisted entries reach the limit', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee: 0 }] })
    const seat = await seedRegistration({ tournamentId, memberId: await seedMember() })
    expect((await register(await seedMember(), { tournamentId, section: 'Open', waitlist: true })).status).toBe(201)
    // The one seated player withdraws: one entry left, and it is waiting.
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE id = ?`).bind(seat).run()

    const res = await invoke(walkInPost, {
      method: 'POST', as: admin, params: { id: tournamentId }, body: { fullName: 'Door Player', section: 'Open' },
    })
    expect(res.status).toBe(201)
  })

  it('stays for the director: a member is refused', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 2, sections: [{ name: 'Open', entryFee: 0 }] })
    const res = await invoke(walkInPost, {
      method: 'POST', as: await seedMember(), params: { id: tournamentId }, body: { fullName: 'Door Player', section: 'Open' },
    })
    expect(res.status).toBe(403)
  })
})
