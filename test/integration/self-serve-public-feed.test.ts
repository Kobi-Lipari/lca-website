// test/integration/self-serve-public-feed.test.ts
// GET /api/clearinghouse with the manualEvents switch (MANUAL_EVENTS_ON) off and on: off, the feed's rows alone, as
// before; on, events added by hand join them, one card per event (the feed's record wins), an LCA event is never
// merged, and a "not the same" answer keeps two cards. All data is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as feed } from '../../functions/api/clearinghouse'
import { pairKey } from '../../domain/events/dedupe'
import { seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: false }))
vi.mock('../../functions/utils/events/external', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/events/external')>()
  return { ...real, get MANUAL_EVENTS_ON() { return flags.on } }
})

type Row = { id: string; name: string; source: string; manual?: boolean; is_lca: number }
const names = async () => ((await (await invoke(feed, { path: '/api/clearinghouse?upcoming=true' })).json()) as { tournaments: Row[] }).tournaments

async function manual(id: string, name: string, date: string, more: { city?: string; state?: string; reviewed?: boolean; by?: string } = {}) {
  await env.DB.prepare(`INSERT INTO manual_events (id, name, start_date, city, state, organizer, link, created_by, reviewed_at) VALUES (?, ?, ?, ?, ?, 'Made Up', 'https://example.org/x', ?, ${more.reviewed === false ? 'NULL' : "datetime('now')"})`)
    .bind(id, name, date, more.city ?? 'Houma', more.state ?? 'LA', more.by ?? 'u1').run()
}

beforeEach(async () => {
  resetHarness()
  flags.on = false
  await env.DB.batch([
    env.DB.prepare('DELETE FROM manual_events'), env.DB.prepare('DELETE FROM event_merge_overrides'),
    env.DB.prepare(`DELETE FROM clearinghouse WHERE id LIKE 'ch-pub-%'`),
    env.DB.prepare(`INSERT INTO clearinghouse (id, name, start_date, state, city, is_lca) VALUES ('ch-pub-1', 'Crescent City Open 2099', '2099-05-01', 'LA', 'Houma', 0)`),
  ])
})
afterEach(() => { flags.on = false })

describe('GET /api/clearinghouse and manual events', () => {
  it('shows the feed alone while the switch is off', async () => {
    await manual('manual-1', 'Crescent City Open', '2099-05-03')
    await manual('manual-2', 'Only Manual Classic', '2099-06-01')
    const rows = await names()
    expect(rows.filter((r) => r.id.startsWith('manual-'))).toEqual([])
    expect(rows.some((r) => r.id === 'ch-pub-1')).toBe(true)
  })

  it('merges to one card, the feed record, and adds an event only the manual list has, with the switch on', async () => {
    flags.on = true
    await manual('manual-1', 'Annual Crescent City Open', '2099-05-03')
    await manual('manual-2', 'Only Manual Classic', '2099-06-01')
    const rows = await names()
    expect(rows.some((r) => r.id === 'manual-1')).toBe(false)
    expect(rows.some((r) => r.id === 'ch-pub-1')).toBe(true)
    const only = rows.find((r) => r.id === 'manual-2')
    expect(only).toMatchObject({ source: 'clearinghouse', manual: true, is_lca: 0 })
  })

  it('keeps a manual entry in another state or city from hiding a feed event (the hijack)', async () => {
    flags.on = true
    await manual('manual-tx', 'Crescent City Open', '2099-05-03', { state: 'TX' })
    await manual('manual-city', 'Crescent City Open', '2099-05-04', { city: 'Shreveport', by: 'u2' })
    const ids = (await names()).map((r) => r.id)
    expect(ids).toContain('ch-pub-1')
    expect(ids).toContain('manual-tx')
    expect(ids).toContain('manual-city')
  })

  it('leaves an entry nobody has approved out of every public read, and carries no private field', async () => {
    flags.on = true
    await manual('manual-wait', 'Waiting Open', '2099-06-01', { reviewed: false })
    await manual('manual-ok', 'Approved Open', '2099-06-02')
    const res = await invoke(feed, { path: '/api/clearinghouse?upcoming=true' })
    const text = JSON.stringify(await res.json())
    expect(text).not.toContain('manual-wait')
    expect(text).toContain('manual-ok')
    for (const key of ['created_by', 'created_at', 'reviewed_at', 'reviewed_by', '"origin"']) expect(text).not.toContain(key)
  })

  it('reads at most five manual rows in Louisiana and five elsewhere for the home view', async () => {
    flags.on = true
    for (let i = 0; i < 8; i++) await manual(`manual-la-${i}`, `Home LA ${i} Classic`, `2099-07-0${i + 1}`)
    for (let i = 0; i < 8; i++) await manual(`manual-tx-${i}`, `Home TX ${i} Classic`, `2099-08-0${i + 1}`, { state: 'TX' })
    const rows = ((await (await invoke(feed, { path: '/api/clearinghouse?upcoming=true&view=home' })).json()) as { tournaments: Row[] }).tournaments.filter((r) => r.id.startsWith('manual-'))
    expect(rows.filter((r) => r.id.startsWith('manual-la-'))).toHaveLength(5)
    expect(rows.filter((r) => r.id.startsWith('manual-tx-'))).toHaveLength(5)
  })

  it('keeps both cards after a not-the-same answer, and never hides an LCA event of the same name', async () => {
    flags.on = true
    await manual('manual-1', 'Crescent City Open', '2099-05-03')
    await env.DB.prepare('INSERT INTO event_merge_overrides (pair_key) VALUES (?)').bind(pairKey('manual-1', 'ch-pub-1')).run()
    await seedTournament({ name: 'Crescent City Open', date: '2099-05-01' })
    const rows = await names()
    expect(rows.filter((r) => r.name.includes('Crescent City Open')).map((r) => r.id).sort()).toHaveLength(3)
  })
})
