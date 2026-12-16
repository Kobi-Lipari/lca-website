// test/integration/contracts/event-mode.test.ts
//
// GET /api/me/event-mode keeps its contract (domain/contracts/eventMode.ts,
// WS02 step 13): an answer for each viewer (a player, a guardian, a director
// and an admin) checked through expectContract, which fails a field the schema
// does not name as well as one it lacks; the 401 in the shape every error
// takes (errorBodySchema); and 204 with nothing in it. The rows are this
// file's own, and the clock is held at 8:00 AM on Saturday, June 12, 2027 in
// Louisiana, check-in of the Paul Morphy Open.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { eventModeItemSchema, eventModeResponseSchema } from '../../../domain/contracts/eventMode'
import { lcaTimeToMs } from '../../../domain/format/centralTime'
import { onRequestGet } from '../../../functions/api/me/event-mode'
import { seedAdmin, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

// These cases pin the answer's own rules (who is shown what, and the rep's own events) as they run with Site settings
// unset, which the build switch leaves for every setting; Site settings has its own cases in site-settings*.test.ts.
vi.mock('../../../functions/utils/siteSettingsSwitch', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../functions/utils/siteSettingsSwitch')>()), SITE_SETTINGS_ON: false }))


const ask = (as?: string) => invoke(onRequestGet, { path: '/api/me/event-mode', as })

async function clearEvents() {
  for (const table of ['tournament_games', 'registrations', 'tournament_directors', 'tournament_schedule_rounds', 'tournament_schedules', 'tournament_sections', 'tournaments']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
}

beforeEach(async () => {
  resetHarness()
  await clearEvents()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(lcaTimeToMs('2027-06-12 08:00')))
})
afterEach(() => {
  vi.useRealTimers()
})

async function event(over: { schedule?: boolean } = {}): Promise<string> {
  const id = await seedTournament({ id: 'morphy', name: 'Paul Morphy Open', date: '2027-06-12', rounds: 3 })
  await env.DB.prepare('UPDATE tournaments SET end_date = ?, venue = ? WHERE id = ?').bind('2027-06-13', 'Hotel Monteleone', id).run()
  if (over.schedule !== false) {
    await env.DB.prepare('UPDATE tournaments SET round_schedule = ? WHERE id = ?').bind(JSON.stringify([
      { round: 1, date: '2027-06-12', time: '10:00' }, { round: 2, date: '2027-06-12', time: '14:30' }, { round: 3, date: '2027-06-13', time: '09:30' },
    ]), id).run()
  }
  return id
}

describe('GET /api/me/event-mode contract', () => {
  const contract = contracts['me/event-mode'].GET

  it('is in the registry with a response and no request', () => {
    expect(contract.response).toBe(eventModeResponseSchema)
    expect('request' in contract && contract.request).toBeFalsy()
  })

  it('holds for a player, with a bye, a check-in time and an unpaid entry', async () => {
    const id = await event()
    const who = await seedMember({ fullName: 'Maya Poe' })
    await env.DB.prepare('UPDATE members SET first_name = ? WHERE id = ?').bind('Maya', who).run()
    await seedRegistration({ tournamentId: id, memberId: who, paymentStatus: 'pending', byeRounds: [2] })
    await env.DB.prepare('UPDATE registrations SET checked_in_at = ? WHERE member_id = ?').bind('2027-06-12T13:30:00.000Z', who).run()
    const res = await ask(who)
    expect(res.status).toBe(200)
    const body = await expectContract(res, contract.response)
    expect(body.pollSeconds).toBe(20)
    expect(body.items[0].players[0]).toEqual({
      memberId: who, firstName: 'Maya', section: 'Open', paid: false, bye: { round: 2, points: '½' }, checkedInAt: '2027-06-12T08:30:00-05:00',
    })
  })

  it('holds for a guardian\'s rows and a waitlisted child', async () => {
    const id = await event()
    const parent = await seedMember()
    const kid = await seedMember({ fullName: 'Theo Roe' })
    await env.DB.prepare('UPDATE members SET guardian_id = ?, first_name = ? WHERE id = ?').bind(parent, 'Theo', kid).run()
    await seedRegistration({ tournamentId: id, memberId: kid })
    await env.DB.prepare('UPDATE registrations SET waitlisted_at = ? WHERE member_id = ?').bind('2027-06-01 10:00:00', kid).run()
    const body = await expectContract(await ask(parent), contract.response)
    expect(body.items[0]).toMatchObject({ viewer: 'guardian', players: [{ firstName: 'Theo', waitlistPosition: 1 }] })
  })

  it('holds for a director and an admin, with their counts and fix-it', async () => {
    const id = await event({ schedule: false })
    const td = await seedMember()
    await seedTournamentDirector(id, td)
    await seedRegistration({ tournamentId: id, memberId: await seedMember() })
    const forTd = await expectContract(await ask(td), contract.response)
    expect(forTd.items[0]).toMatchObject({ viewer: 'td', players: [], td: { registered: 1, fixits: [{ code: 'round_times_missing', href: `/admin/tournaments/${id}` }] } })
    expect(forTd.items[0].round).toBeUndefined()
    expect(forTd.items[0].key).toBe(`${id}:checkin:0`)
    const forAdmin = await expectContract(await ask(await seedAdmin()), contract.response)
    expect(forAdmin.items[0].viewer).toBe('admin')
  })

  it('holds for two events at once, with a final one that names no round', async () => {
    const id = await event()
    const who = await seedMember()
    await seedRegistration({ tournamentId: id, memberId: who })
    const done = await seedTournament({ id: 'done', name: 'Friday Open', date: '2027-06-11', status: 'completed' })
    await seedRegistration({ tournamentId: done, memberId: who })
    const body = await expectContract(await ask(who), contract.response)
    expect(body.items.map((i) => [i.tournamentId, i.phase])).toEqual([[id, 'checkin'], [done, 'after']])
    expect(body.items[1].round).toBeUndefined()
    expect(body.items[1].nextRoundStart).toBeUndefined()
  })

  it('gives an error body for a signed-out request, and nothing in 204', async () => {
    await event()
    const refused = await ask()
    expect(refused.status).toBe(401)
    await expectContract(refused, errorBodySchema)
    const none = await ask(await seedMember())
    expect(none.status).toBe(204)
    expect(await none.response.text()).toBe('')
  })

  it('is strict: a field it does not name, a bad instant or an empty list fails', () => {
    const item = {
      tournamentId: 't', name: 'N', href: '/tournaments/t', viewer: 'player', phase: 'week', roundsTotal: 3,
      updatedAt: '2027-06-12T08:00:00-05:00', startDate: '2027-06-12', endDate: null, venue: null, status: 'upcoming',
      resultsComplete: false, players: [], playersSee: 'This week', key: 't:week:0',
    }
    expect(eventModeItemSchema.safeParse(item).success).toBe(true)
    expect(eventModeItemSchema.safeParse({ ...item, extra: 1 }).success).toBe(false)
    expect(eventModeItemSchema.safeParse({ ...item, updatedAt: '2027-06-12 08:00:00' }).success).toBe(false)
    expect(eventModeItemSchema.safeParse({ ...item, phase: 'later' }).success).toBe(false)
    expect(eventModeItemSchema.safeParse({ ...item, viewer: 'observer' }).success).toBe(false)
    expect(eventModeResponseSchema.safeParse({ items: [item], pollSeconds: 20 }).success).toBe(true)
    expect(eventModeResponseSchema.safeParse({ items: [item], pollSeconds: 60 }).success).toBe(false)
    expect(eventModeResponseSchema.safeParse({ items: [], pollSeconds: 300 }).success).toBe(false)
  })
})
