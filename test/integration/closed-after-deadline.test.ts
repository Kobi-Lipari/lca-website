// test/integration/closed-after-deadline.test.ts
// Online entry ends at the closing time the director typed, in Louisiana time. The entry endpoints refuse from that
// minute, but the stored switch is only turned off by the next morning's job, so the lists that read the switch
// (the home page and Tournaments feed, the events list) offered Register through the night. They now answer closed
// from the same minute the entry endpoints refuse. Every name is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as feedGet } from '../../functions/api/clearinghouse'
import { onRequestGet as eventsGet } from '../../functions/api/events'
import { onRequestPost as registerPost } from '../../functions/api/registrations'
import { registrationStatusAt } from '../../functions/utils/events/registrationState'
import { seedMember, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(async () => {
  await resetHarness()
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
})

const feedStatus = async (id: string) =>
  (await (await invoke(feedGet, { path: '/api/clearinghouse' })).json<{ tournaments: Array<{ id: string; registration_status: string }> }>())
    .tournaments.find((t) => t.id === id)?.registration_status
const listStatus = async (id: string) =>
  (await (await invoke(eventsGet, { path: '/api/events' })).json<{ events: Array<{ id: string; status: string }> }>())
    .events.find((e) => e.id === id)?.status
const enter = async (id: string) =>
  (await invoke(registerPost, { method: 'POST', as: await seedMember(), body: { tournamentId: id, section: 'U1200' } })).status

describe('a list says closed from the closing time, in Louisiana time', () => {
  it('a close at 6:00 PM on Friday: open at 5:59 PM, closed at 6:00 PM, with the switch still on', async () => {
    const id = await seedTournament({ name: 'Fixture Winter Open', date: '2026-12-19', registrationClosesAt: '2026-12-11T18:00' })

    vi.setSystemTime(Date.UTC(2026, 11, 11, 23, 59, 30))
    expect(await feedStatus(id)).toBe('open')
    expect(await listStatus(id)).toBe('open')
    expect(await enter(id)).not.toBe(400)

    vi.setSystemTime(Date.UTC(2026, 11, 12, 0, 0, 30))
    expect(await feedStatus(id)).toBe('closed')
    expect(await listStatus(id)).toBe('closed')
    expect(await enter(id)).toBe(400)
    const stored = await env.DB.prepare('SELECT registration_status FROM tournaments WHERE id = ?').bind(id).first<{ registration_status: string }>()
    expect(stored?.registration_status).toBe('open')
  })

  it('a close typed as a day alone lasts through 11:59 PM that day in Louisiana, not until midnight UTC', async () => {
    const id = await seedTournament({ name: 'Fixture Winter Open', date: '2026-12-19', registrationClosesAt: '2026-12-11' })

    // 6:30 PM on the 11th in Louisiana is already the 12th in UTC.
    vi.setSystemTime(Date.UTC(2026, 11, 12, 0, 30))
    expect(await feedStatus(id)).toBe('open')
    vi.setSystemTime(Date.UTC(2026, 11, 12, 5, 59, 30))
    expect(await feedStatus(id)).toBe('open')
    expect(await listStatus(id)).toBe('open')
    vi.setSystemTime(Date.UTC(2026, 11, 12, 6, 0, 30))
    expect(await feedStatus(id)).toBe('closed')
    expect(await listStatus(id)).toBe('closed')
  })

  it('an event with no closing time, or one switched off or not yet open, reads as stored', async () => {
    vi.setSystemTime(Date.UTC(2026, 11, 12, 6, 0, 30))
    const open = await seedTournament({ name: 'Fixture Spring Open', date: '2026-12-19' })
    expect(await feedStatus(open)).toBe('open')
    expect(registrationStatusAt('draft', '2026-12-11', Date.now())).toBe('draft')
    expect(registrationStatusAt('closed', null, Date.now())).toBe('closed')
  })

  it('reads the closing time across both clock changes', () => {
    // March 14, 2027: 2:00 AM becomes 3:00 AM. A close at 1:30 AM is 7:30 AM UTC; one at 3:30 AM is 8:30 AM UTC.
    expect(registrationStatusAt('open', '2027-03-14T01:30', Date.UTC(2027, 2, 14, 7, 29, 30))).toBe('open')
    expect(registrationStatusAt('open', '2027-03-14T01:30', Date.UTC(2027, 2, 14, 7, 30, 30))).toBe('closed')
    expect(registrationStatusAt('open', '2027-03-14T03:30', Date.UTC(2027, 2, 14, 8, 29, 30))).toBe('open')
    expect(registrationStatusAt('open', '2027-03-14T03:30', Date.UTC(2027, 2, 14, 8, 30, 30))).toBe('closed')
    // November 1, 2026: a day alone ends at 11:59 PM standard time, which is 5:59 AM UTC on the 2nd.
    expect(registrationStatusAt('open', '2026-11-01', Date.UTC(2026, 10, 2, 5, 58, 30))).toBe('open')
    expect(registrationStatusAt('open', '2026-11-01', Date.UTC(2026, 10, 2, 6, 0, 30))).toBe('closed')
  })
})
