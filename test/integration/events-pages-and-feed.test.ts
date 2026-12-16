// test/integration/events-pages-and-feed.test.ts
// The server's side of WS04's sharing: the partner page's link preview and Event structured data, the LCA event page's
// structured data for a listed event and none for a hidden draft, and the calendar feed (/api/events/feed) that holds listed
// events only. The real route functions run on D1 with the app shell as the next answer. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Env } from '../../functions/types'
import { onRequestGet as partnerPageGet } from '../../functions/tournaments/p/[slug]'
import { onRequestGet as eventPageGet } from '../../functions/tournaments/[id]'
import { onRequestGet as feedGet } from '../../functions/api/events/feed'
import { seedTournament } from './factories'
import { resetHarness } from './harness'

const SHELL = Object.values(import.meta.glob('../../index.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0]
const SITE = 'https://www.louisianachess.org'

beforeEach(async () => {
  await resetHarness()
  await env.DB.batch([env.DB.prepare('DELETE FROM clearinghouse'), env.DB.prepare('DELETE FROM tournaments')])
})

function context(path: string, params: Record<string, string> = {}) {
  return {
    request: new Request(`${SITE}${path}`),
    env: env as unknown as Env,
    params,
    data: {},
    functionPath: path,
    waitUntil: () => {},
    passThroughOnException: () => {},
    next: async () => new Response(SHELL, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
  } as unknown as EventContext<Env, string, Record<string, unknown>>
}

async function partner(id: string, over: Record<string, string | null> = {}): Promise<void> {
  const r = { name: 'Gulfport Open', start_date: '2099-12-05', end_date: null, organizer: 'Example Partner Club', city: 'Gulfport', state: 'MS', venue: 'Example Hall', link: 'partner.example.org', ...over }
  await env.DB.prepare(
    `INSERT INTO clearinghouse (id, slug, name, start_date, end_date, organizer, city, state, venue, link, is_lca) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
  ).bind(id, id, r.name, r.start_date, r.end_date, r.organizer, r.city, r.state, r.venue, r.link).run()
}

const ldOf = (html: string): Record<string, unknown> | null => {
  const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)
  return m ? (JSON.parse(m[1]) as Record<string, unknown>) : null
}

describe('a partner listing\'s page', () => {
  it('carries its preview and an Event with its place and organizer, and no offers', async () => {
    await partner('gulfport-open-2099-12-05')
    const html = await (await partnerPageGet(context('/tournaments/p/gulfport-open-2099-12-05', { slug: 'gulfport-open-2099-12-05' }))).text()
    expect(html).toContain('<title>Gulfport Open | Louisiana Chess Association</title>')
    expect(html).toContain('Organized by Example Partner Club')
    expect(html).toContain(`<link rel="canonical" href="${SITE}/tournaments/p/gulfport-open-2099-12-05" />`)
    const ld = ldOf(html)!
    expect(ld).toMatchObject({ '@type': 'Event', name: 'Gulfport Open', startDate: '2099-12-05', location: { name: 'Example Hall', address: { addressLocality: 'Gulfport', addressRegion: 'MS' } }, organizer: { name: 'Example Partner Club' } })
    expect(ld).not.toHaveProperty('offers')
  })

  it('gives no structured data for a date that is not a real day, and says the date is to be confirmed', async () => {
    await partner('tba-event', { name: 'Someday Open', start_date: 'TBA' })
    const html = await (await partnerPageGet(context('/tournaments/p/tba-event', { slug: 'tba-event' }))).text()
    expect(ldOf(html)).toBeNull()
    expect(html).toContain('Date to be confirmed by the organizer')
  })

  it('leaves the shell as it is for an unknown listing, and cannot be broken out of by a name', async () => {
    const shell = await (await partnerPageGet(context('/tournaments/p/none', { slug: 'none' }))).text()
    expect(shell).toBe(SHELL)
    await partner('evil', { name: '</script><script>alert(1)</script>' })
    const html = await (await partnerPageGet(context('/tournaments/p/evil', { slug: 'evil' }))).text()
    // One script of ours and no other: the name sits only inside a quoted attribute, where it opens no tag.
    const count = (text: string) => (text.replace(/"[^"]*"/g, '""').match(/<script/g) ?? []).length
    expect(count(html)).toBe(count(SHELL) + 1)
    expect(ldOf(html)?.name).toBe('</script><script>alert(1)</script>')
  })
})

describe('an LCA event\'s page', () => {
  it('carries an Event with its offer for a listed event, and no data for a hidden draft', async () => {
    const shown = await seedTournament({ date: '2099-10-24', maxPlayers: 40, entryFee: 30, sections: [{ name: 'Open', entryFee: 30 }, { name: 'U1200', entryFee: 20 }] })
    const hidden = await seedTournament({ isVisible: false, registrationStatus: 'draft', date: '2099-10-25' })
    const html = await (await eventPageGet(context(`/tournaments/${shown}`, { id: shown }))).text()
    const ld = ldOf(html)!
    expect(ld).toMatchObject({ '@type': 'Event', startDate: '2099-10-24', location: { address: { addressLocality: 'Kenner', addressRegion: 'LA' } }, offers: { price: 20, priceCurrency: 'USD', availability: 'https://schema.org/InStock' } })
    const draft = await (await eventPageGet(context(`/tournaments/${hidden}`, { id: hidden }))).text()
    expect(ldOf(draft)).toBeNull()
    expect(draft).toBe(SHELL)
  })
})

describe('the calendar feed', () => {
  it('is a text/calendar file of listed events, LCA and partner, and never a hidden draft', async () => {
    const shown = await seedTournament({ date: '2099-10-24', name: 'Fall Open' })
    await seedTournament({ isVisible: false, date: '2099-10-25', name: 'Secret Draft' })
    await partner('gulfport-open-2099-12-05')
    const response = await feedGet(context('/api/events/feed'))
    expect(response.headers.get('Content-Type')).toContain('text/calendar')
    const text = await response.text()
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(text).toContain('SUMMARY:Fall Open')
    expect(text).toContain(`URL:${SITE}/tournaments/${shown}`)
    expect(text).toContain(`URL:${SITE}/tournaments/p/gulfport-open-2099-12-05`)
    expect(text).not.toContain('Secret Draft')
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2)
  })

  it('takes the list\'s filters, so a subscriber\'s calendar holds what the page showed', async () => {
    await seedTournament({ date: '2099-10-24', name: 'Fall Open' })
    await partner('gulfport-open-2099-12-05')
    const text = await (await feedGet(context('/api/events/feed?region=mississippi'))).text()
    expect(text).toContain('SUMMARY:Gulfport Open')
    expect(text).not.toContain('SUMMARY:Fall Open')
  })
})
