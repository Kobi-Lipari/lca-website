// test/integration/home-page.test.ts
// The page function for `/` (functions/index.ts): the first HTML names the hero picture, the hall photo the live hero draws in
// every rung, through a preload built from the files the build wrote down, with the sizes the hero draws it with; with no such
// file it serves the shell untouched. Every name is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as homePage } from '../../functions/index'
import type { Env } from '../../functions/types'
import { seedTournament } from './factories'
import { day, freezeClock, thawClock } from './homeClock'
import { resetHarness } from './harness'

beforeEach(async () => {
  resetHarness()
  vi.stubGlobal('caches', undefined)
  freezeClock()
  await env.DB.batch([env.DB.prepare('DELETE FROM tournaments'), env.DB.prepare('DELETE FROM clearinghouse')])
})
afterEach(() => { vi.unstubAllGlobals(); thawClock() })

const SHELL = '<!doctype html><html><head><title>LCA</title></head><body><div id="root"></div></body></html>'
const MANIFEST = { avif: [{ src: '/assets/LCA_Slide_3-640-abc.avif', width: 640 }, { src: '/assets/LCA_Slide_3-1024-def.avif', width: 1024 }] }

async function open(assets: Env['ASSETS'] | undefined, shell = new Response(SHELL, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })) {
  const context = {
    request: new Request('https://lca-website.pages.dev/'),
    env: { ...(env as unknown as Env), ASSETS: assets },
    params: {}, data: {}, functionPath: '/', waitUntil: () => {}, passThroughOnException: () => {},
    next: async () => shell,
  } as unknown as EventContext<Env, string, unknown>
  const res = await homePage(context)
  return { res, html: await res.text() }
}

const assetsWith = (body: unknown, type = 'application/json'): Env['ASSETS'] => ({
  fetch: async (req: Request) => (new URL(req.url).pathname === '/hero-preload.json'
    ? new Response(JSON.stringify(body), { headers: { 'Content-Type': type } })
    : new Response('not found', { status: 404 })),
}) as unknown as Env['ASSETS']

/** The page without the home page's own address, which every answer carries: what is left must be the shell. */
const bare = (html: string) => html.replace(/ {4}<link rel="canonical" href="[^"]+\/" \/>\n {4}<meta property="og:url" content="[^"]+\/" \/>\n {2}/, '')

describe('the first HTML of /', () => {
  it('names the hero picture, the files and the sizes the hero draws', async () => {
    await seedTournament({ name: 'Sample Fall Open', date: day(10) })
    const { html } = await open(assetsWith(MANIFEST))
    expect(html).toContain('<link rel="preload" as="image" type="image/avif" imagesrcset="/assets/LCA_Slide_3-640-abc.avif 640w, /assets/LCA_Slide_3-1024-def.avif 1024w"')
    expect(html).toContain('imagesizes="100vw"')
    expect(html.indexOf('<link rel="preload"')).toBeLessThan(html.indexOf('</head>'))
  })

  it('writes the preload for an event being played and an announced one too', async () => {
    await seedTournament({ date: day(0) })
    expect((await open(assetsWith(MANIFEST))).html).toContain('rel="preload"')
    await env.DB.prepare('DELETE FROM tournaments').run()
    await seedTournament({ date: day(40), registrationStatus: 'draft' })
    expect((await open(assetsWith(MANIFEST))).html).toContain('rel="preload"')
  })

  it('writes the sizes the build names, so a build that draws the older still hero is preloaded for that hero', async () => {
    const still = { avif: [{ src: '/assets/LCA_Slide_1-640-abc.avif', width: 640 }, { src: '/assets/LCA_Slide_1-1600-def.avif', width: 1600 }], sizes: '(max-width: 695px) 696px, 100vw' }
    const { html } = await open(assetsWith(still))
    expect(html).toContain('imagesrcset="/assets/LCA_Slide_1-640-abc.avif 640w, /assets/LCA_Slide_1-1600-def.avif 1600w"')
    expect(html).toContain('imagesizes="(max-width: 695px) 696px, 100vw"')
    // A file with no sizes, or sizes that are not words, gets the live hero's.
    expect((await open(assetsWith({ avif: still.avif }))).html).toContain('imagesizes="100vw"')
    expect((await open(assetsWith({ ...still, sizes: 5 }))).html).toContain('imagesizes="100vw"')
  })

  it('writes it in the quiet and clubs rungs too, which draw the same photo, and without asking the calendar', async () => {
    expect((await open(assetsWith(MANIFEST))).html).toContain('rel="preload"')
    await seedTournament({ date: day(100) })
    expect((await open(assetsWith(MANIFEST))).html).toContain('rel="preload"')
  })

  it('serves the shell untouched when the build wrote no file, a file that is not JSON, or no list', async () => {
    await seedTournament({ date: day(10) })
    expect(bare((await open(undefined)).html)).toBe(SHELL)
    expect(bare((await open({ fetch: async () => new Response('missing', { status: 404 }) } as unknown as Env['ASSETS'])).html)).toBe(SHELL)
    expect(bare((await open(assetsWith(MANIFEST, 'text/html'))).html)).toBe(SHELL)
    expect(bare((await open(assetsWith({ avif: 'no' }))).html)).toBe(SHELL)
    expect(bare((await open(assetsWith({ avif: [] }))).html)).toBe(SHELL)
  })

  it('names its one address, whatever else the head gets', async () => {
    const { html } = await open(undefined)
    expect(html.match(/<link rel="canonical" href="[^"]+\/" \/>/g)).toHaveLength(1)
    expect(html).toContain('<meta property="og:url"')
  })

  it('leaves a shell that is not HTML alone', async () => {
    await seedTournament({ date: day(10) })
    const { res, html } = await open(assetsWith(MANIFEST), new Response('x', { status: 404 }))
    expect(res.status).toBe(404)
    expect(html).toBe('x')
  })

  it('writes no personal word: the head is the same for every visitor', async () => {
    await seedTournament({ date: day(10) })
    const { html } = await open(assetsWith(MANIFEST))
    expect(html).not.toMatch(/entered|finished|member/i)
  })
})
