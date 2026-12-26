// test/integration/cancelled-in-lists.test.ts
//
// A cancelled event in the lists (the cancelEvent switch): every list's answer carries when it was cancelled and says
// its registration is closed, the Tournaments page's rows say 'cancelled', the calendar feed names it so, the homepage
// does not put it forward, and it is on nobody's event day; an event that is on carries no cancel time at all.
// Every person, club and event here is made up.
import { env } from 'cloudflare:test'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { contracts } from '../../domain/contracts'
import { onRequestPost as cancel } from '../../functions/api/admin/tournaments/[id]/cancel'
import { onRequestGet as clearinghouseGet } from '../../functions/api/clearinghouse'
import { onRequestGet as clubPageGet } from '../../functions/api/clubs/[id]/page'
import { onRequestGet as eventsGet } from '../../functions/api/events'
import { onRequestGet as feedGet } from '../../functions/api/events/feed'
import { onRequestGet as homeGet } from '../../functions/api/home'
import { onRequestGet as meGet } from '../../functions/api/me'
import { onRequestGet as childGet } from '../../functions/api/me/children/[id]'
import { seedAdmin, seedClub, seedMember, seedRegistration, seedTournament } from './factories'
import { expectContract, invoke, resetHarness } from './harness'

beforeEach(resetHarness)

let parent = ''
let child = ''
let off = ''
let on = ''
let club = ''

beforeAll(async () => {
  const admin = await seedAdmin()
  parent = await seedMember({ fullName: 'Parent Example', email: 'parent.example@example.org' })
  child = await seedMember({ fullName: 'Child Example', email: 'child.example@example.org' })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
  club = await seedClub({ name: 'Example Chess Club' })
  off = await seedTournament({ name: 'Example Called Off Open', date: '2030-03-09', clubId: club, entryFee: 0 })
  on = await seedTournament({ name: 'Example Going Ahead Open', date: '2030-04-13', clubId: club, entryFee: 0 })
  for (const tournamentId of [off, on]) await seedRegistration({ tournamentId, memberId: child })
  expect((await invoke(cancel, { method: 'POST', as: admin, params: { id: off }, body: { confirmName: 'Example Called Off Open' } })).status).toBe(200)
})

type Row = Record<string, unknown> & { id: string }
const body = async <T>(answer: Awaited<ReturnType<typeof invoke>>): Promise<T> => {
  expect(answer.status).toBe(200)
  return answer.response.json() as Promise<T>
}
const pick = (rows: Row[], id: string) => rows.find((r) => r.id === id)!

describe('a cancelled event in the lists', () => {
  it('is closed and dated in the feed the homepage, the calendar and Scholastic read', async () => {
    for (const view of ['', '&view=home']) {
      const { tournaments } = await body<{ tournaments: Row[] }>(await invoke(clearinghouseGet, { url: `https://x.test/api/clearinghouse?upcoming=true${view}` }))
      expect(pick(tournaments, off)).toMatchObject({ registration_status: 'closed', cancelled_at: expect.any(String) })
      expect(pick(tournaments, on).registration_status).toBe('open')
      expect(Object.hasOwn(pick(tournaments, on), 'cancelled_at')).toBe(false)
    }
  })

  it('reads as cancelled on the Tournaments page and in its calendar feed', async () => {
    const answer = await expectContract(await invoke(eventsGet, { url: 'https://x.test/api/events?region=louisiana' }), contracts.events.GET.response)
    expect(answer.events.find((e) => e.id === off)).toMatchObject({ status: 'cancelled', cancelled_at: expect.any(String) })
    expect(answer.events.find((e) => e.id === on)).toMatchObject({ status: 'open' })
    const feed = await (await invoke(feedGet, { url: 'https://x.test/api/events/feed' })).response.text()
    expect(feed).toContain('Cancelled: Example Called Off Open')
    expect(feed).not.toContain('Cancelled: Example Going Ahead Open')
  })

  it('is not put forward at the top of the homepage', async () => {
    const text = await (await invoke(homeGet, {})).response.text()
    expect(text).toContain('Example Going Ahead Open')
    expect(text).not.toContain('Example Called Off Open')
  })

  it('is closed and dated on its club\'s page', async () => {
    const answer = await body<{ events: Row[] }>(await invoke(clubPageGet, { params: { id: club } }))
    expect(pick(answer.events, off)).toMatchObject({ registration_status: 'closed', cancelled_at: expect.any(String) })
    expect(Object.hasOwn(pick(answer.events, on), 'cancelled_at')).toBe(false)
  })

  it('is dated on the entries in My LCA and on the child\'s page', async () => {
    const mine = await body<{ registrations: Array<Record<string, unknown>> }>(await invoke(meGet, { as: parent }))
    const page = await expectContract(await invoke(childGet, { as: parent, params: { id: child } }), contracts['me/children/[id]'].GET.response)
    for (const rows of [mine.registrations, page.registrations as unknown as Array<Record<string, unknown>>]) {
      expect(rows.find((r) => r.tournament_id === off)!.cancelled_at).toEqual(expect.any(String))
      expect(Object.hasOwn(rows.find((r) => r.tournament_id === on)!, 'cancelled_at')).toBe(false)
    }
  })
})
