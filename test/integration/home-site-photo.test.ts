// test/integration/home-site-photo.test.ts
// The page function for `/` (functions/index.ts) with Site photos (sitePhotos): when a photo is chosen for the home page's top,
// the first HTML carries its preload and a JSON note naming it, and is not cached for others; a random place gives each visitor
// a pick, and the note and the preload name the same photo; with the switch off, nothing chosen or a place left to its built-in
// picture, the page is exactly what it was. A description with markup cannot close the note. Every name is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as homePage } from '../../functions/index'
import type { Env } from '../../functions/types'
import { NOTE_ID } from '../../functions/utils/sitePhotoHead'
import { SITE_PHOTO_NOTE_ID } from '../../src/lib/sitePhotos'
import { resetHarness } from './harness'

const flags = vi.hoisted(() => ({ settingsOn: true, photosOn: true }))
vi.mock('../../functions/utils/siteSettingsSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/siteSettingsSwitch')>()
  return {
    ...real,
    get SITE_SETTINGS_ON() { return flags.settingsOn },
    get SITE_PHOTOS_ON() { return flags.photosOn },
  }
})

beforeEach(async () => {
  resetHarness()
  vi.stubGlobal('caches', undefined)
  flags.settingsOn = true
  flags.photosOn = true
  await env.DB.prepare("DELETE FROM site_settings WHERE key LIKE 'photos.%'").run()
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

const SHELL = '<!doctype html><html><head><title>LCA</title></head><body><div id="root"></div></body></html>'
const photo = (id: string, over: Record<string, unknown> = {}) => ({
  id, type: 'webp', widths: [640, 1024, 1600], width: 1600, height: 1200, alt: 'Players at tables in a hall', focusX: 40, focusY: 70,
  peopleShown: true, peopleAgreed: true, rightsOk: true, softening: 'light', permissionNote: 'Release forms, folder A', scrim: 0.72, ...over,
})
const A = 'a'.repeat(32)
const B = 'b'.repeat(32)

async function keep(photos: unknown[], randomOrder = false) {
  await env.DB.prepare("INSERT INTO site_settings (key, value, updated_by) VALUES ('photos.homeTop', ?, NULL)").bind(JSON.stringify({ randomOrder, photos })).run()
}

async function open() {
  const context = {
    request: new Request('https://lca-website.pages.dev/'),
    env: { ...(env as unknown as Env), ASSETS: undefined },
    params: {}, data: {}, functionPath: '/', waitUntil: () => {}, passThroughOnException: () => {},
    next: async () => new Response(SHELL, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
  } as unknown as EventContext<Env, string, unknown>
  const res = await homePage(context)
  return { res, html: await res.text() }
}
const noteOf = (html: string) => JSON.parse(/<script type="application\/json" id="site-photos-note">(.*?)<\/script>/.exec(html)![1]) as Record<string, { id: string }>

/** The page without the home page's own address, which every answer carries: what is left must be the shell. */
const bare = (html: string) => html.replace(/ {4}<link rel="canonical" href="[^"]+\/" \/>\n {4}<meta property="og:url" content="[^"]+\/" \/>\n {2}/, '')

describe('the first HTML of / with a site photo chosen', () => {
  it('holds the same id for the note as the page reads', () => {
    expect(NOTE_ID).toBe(SITE_PHOTO_NOTE_ID)
  })

  it('writes the photo\'s preload and a note naming it into the head, and keeps the page from being cached for others', async () => {
    await keep([photo(A)])
    const { res, html } = await open()
    expect(html).toContain(`<link rel="preload" as="image" type="image/webp" href="/api/site-photos/${A}-1600.webp" imagesrcset="/api/site-photos/${A}-640.webp 640w, /api/site-photos/${A}-1024.webp 1024w, /api/site-photos/${A}-1600.webp 1600w" imagesizes="100vw" fetchpriority="high" />`)
    expect(noteOf(html).homeTop).toMatchObject({ id: A, focusX: 40, focusY: 70, scrim: 0.72 })
    expect(html.indexOf('id="site-photos-note"')).toBeLessThan(html.indexOf('</head>'))
    expect(res.headers.get('Cache-Control')).toBe('private, no-cache')
    expect(html).not.toContain('Release forms')
    expect(html).toContain('<div id="root"></div>')
  })

  it('shows the first photo in the listed order, or a random one when the place says so, the preload and the note agreeing', async () => {
    await keep([photo(A), photo(B)], false)
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    expect(noteOf((await open()).html).homeTop.id).toBe(A)
    await env.DB.prepare("DELETE FROM site_settings WHERE key = 'photos.homeTop'").run()
    await keep([photo(A), photo(B)], true)
    const { html } = await open()
    expect(noteOf(html).homeTop.id).toBe(B)
    expect(html).toContain(`href="/api/site-photos/${B}-1600.webp"`)
    expect(html).not.toContain(`${A}-`)
  })

  it('cannot be closed or broken by markup in a description', async () => {
    await keep([photo(A, { alt: '</script><script>window.x=1</script> & "quotes" \u2028' })])
    const { html } = await open()
    expect(html.match(/<script/g)).toHaveLength(1)
    expect(noteOf(html).homeTop.id).toBe(A)
    expect(html).not.toContain('window.x=1</script>')
  })
})

describe('the first HTML of / with nothing to add', () => {
  it('is the shell but for its address, with the switch off, with no photo chosen, and with a row that holds nothing a page can read', async () => {
    await keep([photo(A)])
    for (const flag of ['photosOn', 'settingsOn'] as const) {
      flags[flag] = false
      expect(bare((await open()).html)).toBe(SHELL)
      flags[flag] = true
    }
    await env.DB.prepare("DELETE FROM site_settings WHERE key = 'photos.homeTop'").run()
    expect(bare((await open()).html)).toBe(SHELL)
    await env.DB.prepare("INSERT INTO site_settings (key, value, updated_by) VALUES ('photos.homeTop', 'not json', NULL)").run()
    expect(bare((await open()).html)).toBe(SHELL)
  })
})
