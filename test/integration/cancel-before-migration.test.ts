// test/integration/cancel-before-migration.test.ts
//
// The window a merge opens: the site's build live, migration 0113 (tournaments.cancelled_at) not yet run. The column is
// dropped here, as such a database stands, with cancelEvent on, and the handlers that read or write events answer: the
// public and member lists, the event, the homepage, the calendar feed, the manage page, a setup save, a registration
// save, a new event, and the cancel step itself, which refuses in words. Every person and event here is made up.
import { env } from 'cloudflare:test'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { onRequestGet as clubGet } from '../../functions/api/admin/clubs/[id]'
import { onRequestGet as manageGet } from '../../functions/api/admin/tournaments/[id]/manage'
import { onRequestDelete as restore, onRequestGet as cancelGet, onRequestPost as cancel } from '../../functions/api/admin/tournaments/[id]/cancel'
import { onRequestPost as createTournament } from '../../functions/api/admin/tournaments'
import { onRequestPatch as patchTournament } from '../../functions/api/admin/tournaments/[id]'
import { onRequestPatch as patchRegistration } from '../../functions/api/admin/tournaments/[id]/registration'
import { onRequestGet as clearinghouseGet } from '../../functions/api/clearinghouse'
import { onRequestGet as eventsGet } from '../../functions/api/events'
import { onRequestGet as feedGet } from '../../functions/api/events/feed'
import { onRequestGet as meGet } from '../../functions/api/me'
import { onRequestGet as tournamentsGet } from '../../functions/api/tournaments'
import { onRequestGet as tournamentGet } from '../../functions/api/tournaments/[id]'
import { onRequestGet as homeGet } from '../../functions/api/home'
import { CANCEL_WORDS } from '../../domain/events/cancel'
import { seedAdmin, seedClub, seedMember, seedRegistration, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(resetHarness)

let admin = ''
let player = ''
let event = ''

beforeAll(async () => {
  admin = await seedAdmin()
  player = await seedMember({ fullName: 'Player Example', email: 'player.example@example.org' })
  const club = await seedClub({ name: 'Example Chess Club' })
  event = await seedTournament({ name: 'Example Window Open', date: '2030-03-09', clubId: club, entryFee: 0 })
  await seedRegistration({ tournamentId: event, memberId: player })
  await env.DB.prepare('ALTER TABLE tournaments DROP COLUMN cancelled_at').run()
})
afterAll(async () => {
  await env.DB.prepare('ALTER TABLE tournaments ADD cancelled_at text').run()
})

const json = async <T>(answer: Awaited<ReturnType<typeof invoke>>): Promise<T> => {
  expect(answer.status).toBeLessThan(300)
  return answer.response.json() as Promise<T>
}

describe('with cancelEvent on and migration 0113 not yet run', () => {
  it('answers every list with the event, open as it was and with no cancel time', async () => {
    const list = await json<{ tournaments: Array<Record<string, unknown>> }>(await invoke(clearinghouseGet, { url: 'https://x.test/api/clearinghouse?upcoming=true' }))
    const row = list.tournaments.find((t) => t.id === event)!
    expect(row.registration_status).toBe('open')
    expect(Object.hasOwn(row, 'cancelled_at')).toBe(false)
    const home = await json<{ tournaments: Array<{ id: string }> }>(await invoke(clearinghouseGet, { url: 'https://x.test/api/clearinghouse?upcoming=true&view=home' }))
    expect(home.tournaments.map((t) => t.id)).toContain(event)
    const events = await json<{ events: Array<Record<string, unknown>> }>(await invoke(eventsGet, { url: 'https://x.test/api/events?region=louisiana' }))
    expect(events.events.find((e) => e.id === event)).toMatchObject({ status: 'open' })
    const feed = await invoke(feedGet, { url: 'https://x.test/api/events/feed' })
    expect(await feed.response.text()).not.toContain('Cancelled')
    const mine = await json<{ registrations: Array<Record<string, unknown>> }>(await invoke(meGet, { as: player }))
    expect(mine.registrations).toHaveLength(1)
    expect(Object.hasOwn(mine.registrations[0], 'cancelled_at')).toBe(false)
    expect((await invoke(tournamentsGet, {})).status).toBe(200)
    expect((await invoke(tournamentGet, { params: { id: event } })).status).toBe(200)
    expect((await invoke(homeGet, {})).status).toBe(200)
  })

  it('answers the manage page and takes a setup save and a registration save', async () => {
    expect((await invoke(manageGet, { as: admin, params: { id: event } })).status).toBe(200)
    const { club_id } = (await env.DB.prepare('SELECT club_id FROM tournaments WHERE id = ?').bind(event).first<{ club_id: string }>())!
    const kept = await json<{ tournaments: Array<Record<string, unknown>> }>(await invoke(clubGet, { as: admin, params: { id: club_id } }))
    expect(Object.hasOwn(kept.tournaments.find((t) => t.id === event)!, 'cancelled_at')).toBe(false)
    expect((await invoke(patchTournament, { method: 'PATCH', as: admin, params: { id: event }, body: { venue: 'Example Hall' } })).status).toBe(200)
    expect((await invoke(patchRegistration, { method: 'PATCH', as: admin, params: { id: event }, body: { registration_status: 'open' } })).status).toBe(200)
  })

  it('creates an event', async () => {
    const answer = await invoke(createTournament, { method: 'POST', as: admin, body: { name: 'Example New Open', location: 'Kenner, LA', date: '2030-04-06', entryFee: 0 } })
    expect(answer.status).toBeLessThan(300)
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM tournaments WHERE name = 'Example New Open'`).first()).toEqual({ n: 1 })
  })

  it('refuses the cancel step in words and writes nothing', async () => {
    for (const [handler, method] of [[cancelGet, 'GET'], [cancel, 'POST'], [restore, 'DELETE']] as const) {
      const answer = await invoke(handler, { method, as: admin, params: { id: event }, body: method === 'POST' ? { confirmName: 'Example Window Open' } : undefined })
      expect(answer.status, method).toBe(409)
      expect(await answer.response.json(), method).toEqual({ error: CANCEL_WORDS.off })
    }
    expect(await env.DB.prepare('SELECT registration_status FROM tournaments WHERE id = ?').bind(event).first()).toEqual({ registration_status: 'open' })
  })
})
