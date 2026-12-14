// test/integration/partner-events-end.test.ts
// GET /api/clearinghouse?upcoming=true keeps a partner event until its last day is over in Louisiana. The feed gives
// days and no times, so a one-day event shows through the whole of its day in Central time, and an event over several
// days shows through its last day. Before, the read compared the start day with the database's own day, which is the
// day in UTC: at 6 PM Central (7 PM in summer) the UTC day turned over and the day's events left "upcoming", and an
// event over a weekend left after its first day. The clock is held in Central time with a fake clock; the read now
// takes its day from that clock, not from the database. Each case is read three ways: the whole feed, the homepage's
// short read (view=home), and with the manualEvents switch on, an approved event added by hand. All data is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lcaTimeToMs } from '../../domain/format/centralTime'
import { onRequestGet as feed } from '../../functions/api/clearinghouse'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: false }))
vi.mock('../../functions/utils/events/external', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/events/external')>()
  return { ...real, get MANUAL_EVENTS_ON() { return flags.on } }
})

/** This file's rows, made up here; any other row in the database is left out of what the cases compare. */
const OURS = /^(ch|manual)-end-/

/** Holds the clock at a wall time in Central time, "YYYY-MM-DD HH:MM". */
const at = (wall: string) => vi.setSystemTime(new Date(lcaTimeToMs(wall)))

/** The ids of the partner rows (feed and manual) in the upcoming feed, as the Tournaments page or the homepage reads it. */
async function upcomingIds(view: 'all' | 'home' = 'all'): Promise<string[]> {
  const path = view === 'home' ? '/api/clearinghouse?upcoming=true&view=home' : '/api/clearinghouse?upcoming=true'
  const res = await invoke(feed, { path })
  expect(res.status).toBe(200)
  const body = await res.json<{ tournaments: { id: string; source: string }[] }>()
  return body.tournaments.filter((t) => t.source !== 'lca' && OURS.test(t.id)).map((t) => t.id).sort()
}

async function partner(id: string, start: string, end: string | null, state = 'LA') {
  await env.DB.prepare(
    `INSERT INTO clearinghouse (id, name, start_date, end_date, state, city, is_lca) VALUES (?, ?, ?, ?, ?, 'Houma', 0)`,
  ).bind(id, `Made Up ${id}`, start, end, state).run()
}

async function manual(id: string, start: string, end: string | null) {
  await env.DB.prepare(
    `INSERT INTO manual_events (id, name, start_date, end_date, city, state, organizer, link, created_by, reviewed_at)
     VALUES (?, ?, ?, ?, 'Thibodaux', 'LA', 'Made Up', 'https://example.org/x', 'u1', datetime('now'))`,
  ).bind(id, `Hand Added ${id}`, start, end).run()
}

beforeEach(async () => {
  resetHarness()
  flags.on = false
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM manual_events WHERE id LIKE 'manual-end-%'`),
    env.DB.prepare(`DELETE FROM clearinghouse WHERE id LIKE 'ch-end-%'`),
  ])
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  flags.on = false
})

describe('a one-day partner event on Saturday, January 16, 2027 (Central standard time)', () => {
  beforeEach(async () => {
    await partner('ch-end-day', '2027-01-16', null)
    // The sheet writes no end day as an empty cell too, which counts as none.
    await partner('ch-end-empty', '2027-01-16', '')
    await partner('ch-end-same', '2027-01-16', '2027-01-16')
    await partner('ch-end-ga', '2027-01-16', null, 'GA')
    await partner('ch-end-friday', '2027-01-15', null)
  })
  const sameDay = ['ch-end-day', 'ch-end-empty', 'ch-end-ga', 'ch-end-same']

  it('shows in the morning, and the day before\'s event does not', async () => {
    at('2027-01-16 09:00')
    expect(await upcomingIds()).toEqual(sameDay)
  })

  it('still shows at 6 PM Central, when the day in UTC has already turned over', async () => {
    at('2027-01-16 18:00')
    expect(new Date().toISOString().slice(0, 10)).toBe('2027-01-17')
    expect(await upcomingIds()).toEqual(sameDay)
    expect(await upcomingIds('home')).toEqual(sameDay)
  })

  it('shows at 11:59 PM Central and is gone at midnight', async () => {
    at('2027-01-16 23:59')
    expect(await upcomingIds()).toEqual(sameDay)
    at('2027-01-17 00:00')
    expect(await upcomingIds()).toEqual([])
    expect(await upcomingIds('home')).toEqual([])
  })

  it('still shows at 5:59 PM Central, the minute before the old read dropped it', async () => {
    at('2027-01-16 17:59')
    expect(await upcomingIds()).toEqual(sameDay)
  })

  it('upcoming=false still lists every row, past ones included', async () => {
    at('2027-01-17 12:00')
    const res = await invoke(feed, { path: '/api/clearinghouse?upcoming=false' })
    const ids = (await res.json<{ tournaments: { id: string }[] }>()).tournaments.map((t) => t.id).filter((id) => OURS.test(id))
    expect(ids).toEqual(expect.arrayContaining([...sameDay, 'ch-end-friday']))
  })
})

describe('a partner event over three days, Friday to Sunday, July 9 to 11, 2027 (Central daylight time)', () => {
  beforeEach(async () => {
    await partner('ch-end-weekend', '2027-07-09', '2027-07-11')
  })

  it('shows on its first evening, after 7 PM Central, when the day in UTC has turned over', async () => {
    at('2027-07-09 19:30')
    expect(new Date().toISOString().slice(0, 10)).toBe('2027-07-10')
    expect(await upcomingIds()).toEqual(['ch-end-weekend'])
  })

  it('shows on its middle day and its last day, which the old read dropped as already started', async () => {
    at('2027-07-10 12:00')
    expect(await upcomingIds()).toEqual(['ch-end-weekend'])
    expect(await upcomingIds('home')).toEqual(['ch-end-weekend'])
    at('2027-07-11 22:00')
    expect(await upcomingIds()).toEqual(['ch-end-weekend'])
  })

  it('is gone once its last day is over in Louisiana', async () => {
    at('2027-07-12 00:00')
    expect(await upcomingIds()).toEqual([])
    expect(await upcomingIds('home')).toEqual([])
  })
})

describe('an event over the night the clocks change, Saturday and Sunday, March 13 and 14, 2027', () => {
  it('shows through the Sunday, an hour shorter, and is gone on Monday', async () => {
    await partner('ch-end-dst', '2027-03-13', '2027-03-14')
    at('2027-03-14 23:59')
    expect(await upcomingIds()).toEqual(['ch-end-dst'])
    at('2027-03-15 00:00')
    expect(await upcomingIds()).toEqual([])
  })
})

describe('with the manualEvents switch on, an approved event added by hand keeps to the same rule', () => {
  beforeEach(() => { flags.on = true })

  it('a one-day event shows until midnight Central on its day', async () => {
    await manual('manual-end-day', '2027-01-16', null)
    await manual('manual-end-empty', '2027-01-16', '')
    at('2027-01-16 18:30')
    expect(await upcomingIds()).toEqual(['manual-end-day', 'manual-end-empty'])
    expect(await upcomingIds('home')).toEqual(['manual-end-day', 'manual-end-empty'])
    at('2027-01-17 00:00')
    expect(await upcomingIds()).toEqual([])
  })

  it('an event over several days shows through its last evening and is gone the next day', async () => {
    await manual('manual-end-weekend', '2027-07-09', '2027-07-11')
    at('2027-07-11 21:00')
    expect(await upcomingIds()).toEqual(['manual-end-weekend'])
    at('2027-07-12 00:00')
    expect(await upcomingIds()).toEqual([])
  })
})
