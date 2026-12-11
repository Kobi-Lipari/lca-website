// test/integration/manual-events-discovery.test.ts
// Hand-entered tournaments on the event discovery reads (list and map: GET /api/events; calendar: GET
// /api/events/feed; the partner page: GET /api/events/partner/:slug), with MANUAL_EVENTS_ON set through a getter on a
// mock of its module. Only an approved entry shows; it shows like a partner event with its own slug; an entry the
// merge rule joins to a feed listing is one card, the feed's; with the switch off nothing of it is read. A slug is
// made from the title and the start date, is unique, and an edit keeps it. All data is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { partnerEventResponseSchema } from '../../domain/contracts'
import { onRequestGet as eventsGet } from '../../functions/api/events'
import { onRequestGet as feedGet } from '../../functions/api/events/feed'
import { onRequestGet as partnerGet } from '../../functions/api/events/partner/[slug]'
import { onRequestPost as eventsPost } from '../../functions/api/admin/manual-events'
import { onRequestPut as eventPut } from '../../functions/api/admin/manual-events/[id]'
import { seedAdmin } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/events/external', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/events/external')>()
  return { ...real, get MANUAL_EVENTS_ON() { return flags.on } }
})

type Row = { id: string; slug: string; name: string; source: string; city: string | null; state: string | null }

async function manual(id: string, slug: string | null, name: string, date: string, more: { city?: string; state?: string; reviewed?: boolean; by?: string } = {}) {
  await env.DB.prepare(`INSERT INTO manual_events (id, slug, name, start_date, city, state, organizer, link, created_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, 'Made Up Club', 'https://example.org/x', ?, ${more.reviewed === false ? 'NULL' : "datetime('now')"})`)
    .bind(id, slug, name, date, more.city ?? 'Houma', more.state ?? 'LA', more.by ?? 'u1').run()
}

const list = async (query = '') => ((await (await invoke(eventsGet, { path: `/api/events?region=all${query}` })).json()) as { events: Row[] }).events

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.batch([
    env.DB.prepare('DELETE FROM manual_events'), env.DB.prepare('DELETE FROM event_merge_overrides'),
    env.DB.prepare(`DELETE FROM clearinghouse WHERE id LIKE 'ch-md-%'`),
    env.DB.prepare(`INSERT INTO clearinghouse (id, slug, name, start_date, state, city, is_lca) VALUES ('ch-md-1', 'ch-md-1', 'Crescent Classic 2099', '2099-05-01', 'LA', 'Houma', 0)`),
  ])
  await manual('manual-ok', 'bayou-open-2099-06-06', 'Bayou Open', '2099-06-06')
  await manual('manual-wait', 'waiting-open-2099-07-01', 'Waiting Open', '2099-07-01', { reviewed: false })
  await manual('manual-dup', 'annual-crescent-classic-2099-05-03', 'Annual Crescent Classic', '2099-05-03')
})

describe('the list and the map (GET /api/events)', () => {
  it('lists an approved manual event as a partner card with its own slug, and never an unapproved one', async () => {
    const rows = await list()
    const mine = rows.find((r) => r.id === 'manual-ok')
    expect(mine).toMatchObject({ source: 'partner', slug: 'bayou-open-2099-06-06', city: 'Houma', state: 'LA' })
    expect(rows.some((r) => r.id === 'manual-wait')).toBe(false)
    expect(JSON.stringify(rows)).not.toMatch(/created_by|reviewed_at/)
  })

  it('shows a merged group once, the feed listing, and keeps both cards after a not-the-same answer', async () => {
    let rows = await list()
    expect(rows.filter((r) => /Crescent Classic/.test(r.name)).map((r) => r.id)).toEqual(['ch-md-1'])
    await env.DB.prepare('INSERT INTO event_merge_overrides (pair_key) VALUES (?)').bind('ch-md-1|manual-dup').run()
    rows = await list()
    expect(rows.filter((r) => /Crescent Classic/.test(r.name)).map((r) => r.id).sort()).toEqual(['ch-md-1', 'manual-dup'])
  })

  it('answers the map\'s filters the same way (by state), and reads nothing manual with the switch off', async () => {
    expect((await list('&state=LA')).some((r) => r.id === 'manual-ok')).toBe(true)
    expect((await list('&state=TX')).some((r) => r.id === 'manual-ok')).toBe(false)
    flags.on = false
    const off = await list()
    expect(off.some((r) => r.id.startsWith('manual-'))).toBe(false)
    expect(off.some((r) => r.id === 'ch-md-1')).toBe(true)
  })
})

describe('the calendar feed (GET /api/events/feed)', () => {
  it('carries the approved event with its partner page address, and not the unapproved or merged one', async () => {
    const text = await (await invoke(feedGet, { path: '/api/events/feed?region=all', env: { SITE_URL: 'https://example.test' } })).response.text()
    expect(text).toContain('Bayou Open')
    expect(text).toContain('https://example.test/tournaments/p/bayou-open-2099-06-06')
    expect(text).not.toContain('Waiting Open')
    expect(text).not.toContain('Annual Crescent Classic')
    expect(text).toContain('Crescent Classic')
  })
})

describe('the partner page (GET /api/events/partner/:slug)', () => {
  const page = (slug: string) => invoke(partnerGet, { path: `/api/events/partner/${slug}`, params: { slug } })

  it('answers an approved manual event by slug, marked manual, with no sync time and its city\'s other events', async () => {
    const res = await page('bayou-open-2099-06-06')
    expect(res.status).toBe(200)
    const body = partnerEventResponseSchema.parse(await res.json())
    expect(body.listing).toMatchObject({ id: 'manual-ok', name: 'Bayou Open', synced_at: null, manual: true, contact: null })
    expect(body.also_near.some((e) => e.id === 'ch-md-1')).toBe(true)
  })

  it('answers by id too, 404 for an unapproved entry, and 404 with the switch off', async () => {
    expect((await page('manual-ok')).status).toBe(200)
    expect((await page('waiting-open-2099-07-01')).status).toBe(404)
    expect((await page('manual-wait')).status).toBe(404)
    flags.on = false
    expect((await page('bayou-open-2099-06-06')).status).toBe(404)
  })

  it('still serves a feed listing, with no manual flag', async () => {
    const res = await page('ch-md-1')
    const body = partnerEventResponseSchema.parse(await res.json())
    expect(body.listing.manual).toBeUndefined()
  })
})

describe('a manual event\'s slug', () => {
  const body = { name: 'Gulf Coast Open!', start_date: '2099-09-12', city: 'Mobile', state: 'AL', organizer: 'Club', link: 'https://example.org/gc' }

  it('is made from the title and start date, unique for a repeat, and kept through an edit', async () => {
    const admin = await seedAdmin()
    const slugOf = async (id: string) => (await env.DB.prepare('SELECT slug FROM manual_events WHERE id = ?').bind(id).first<{ slug: string }>())?.slug
    const a = ((await (await invoke(eventsPost, { method: 'POST', as: admin, body })).json()) as { event: { id: string } }).event.id
    const b = ((await (await invoke(eventsPost, { method: 'POST', as: admin, body })).json()) as { event: { id: string } }).event.id
    expect(await slugOf(a)).toBe('gulf-coast-open-2099-09-12')
    expect(await slugOf(b)).toBe('gulf-coast-open-2099-09-12-2')
    await invoke(eventPut, { method: 'PUT', as: admin, params: { id: a }, body: { ...body, name: 'Renamed Open', start_date: '2099-10-01' } })
    expect(await slugOf(a)).toBe('gulf-coast-open-2099-09-12')
  })

  it('never takes a slug or id the clearinghouse already holds', async () => {
    const admin = await seedAdmin()
    await env.DB.prepare(`INSERT INTO clearinghouse (id, slug, name, start_date, is_lca) VALUES ('ch-md-slug', 'taken-open-2099-11-01', 'Taken Open', '2099-11-01', 0)`).run()
    const res = await invoke(eventsPost, { method: 'POST', as: admin, body: { ...body, name: 'Taken Open', start_date: '2099-11-01' } })
    const id = ((await res.json()) as { event: { id: string } }).event.id
    expect((await env.DB.prepare('SELECT slug FROM manual_events WHERE id = ?').bind(id).first<{ slug: string }>())?.slug).toBe('taken-open-2099-11-01-2')
  })
})
