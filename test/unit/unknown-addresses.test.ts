// test/unit/unknown-addresses.test.ts
//
// Cloudflare Pages answers an address it holds no file for with the app's
// shell and a 200, so functions/_middleware.ts answers 404 for an address
// that is neither a route of the app nor a file, and sends old addresses on
// with a server redirect. Reads files and calls the handler with a stand-in
// for what runs after it; no network.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { FEATURES } from '@/lib/features'
import { fixedPagePaths } from '../../functions/utils/fixedPage'
import { onRequest } from '../../functions/_middleware'
import { isAppRoute } from '../../functions/utils/appRoutes'
import { movedAddresses } from '../../domain/site/movedAddresses'

const MOVED = movedAddresses({ newAbout: FEATURES.newAbout, newMembership: FEATURES.newMembership, championsPage: FEATURES.championsPage, recordsPage: FEATURES.recordsPage, chrome: FEATURES.newNav && FEATURES.newLook })
/** A stand-in for the built files: the list of moved addresses, when the build wrote one. */
const files = (moved: unknown) => ({ fetch: async () => (moved ? Response.json(moved) : html()) })

const ROOT = join(__dirname, '../..')
const SHELL = '<!doctype html><title>shell</title>'
const html = (status = 200) => new Response(SHELL, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"abc"' } })

async function ask(path: string, behind: Response = html(), method = 'GET', moved: unknown = MOVED) {
  const next = vi.fn(async () => behind)
  const res = await (onRequest as unknown as (c: unknown) => Promise<Response>)({
    request: new Request(`https://www.louisianachess.org${path}`, { method }),
    env: { ASSETS: files(moved) },
    next,
  })
  return { res, next }
}

/** Every address written on a Route in src/App.tsx, with a sample value for each of its parts. */
const APP_PATHS = [...readFileSync(join(ROOT, 'src/App.tsx'), 'utf8').matchAll(/<Route\s+path="([^"*]+)"/g)]
  .map((m) => m[1].replace(/:\w+/g, 'sample-1'))

describe('every address the app routes', () => {
  it('finds the routes', () => {
    expect(APP_PATHS.length).toBeGreaterThan(60)
  })

  it.each([...new Set(APP_PATHS)])('%s is known to the server', (path) => {
    expect(isAppRoute(path)).toBe(true)
  })

  it('takes a trailing slash and capital letters as the router does', () => {
    for (const path of ['/clubs/', '/Clubs', '/ABOUT/Board', '/']) expect(isAppRoute(path), path).toBe(true)
  })

  it('has every fixed page', () => {
    for (const path of fixedPagePaths()) expect(isAppRoute(path), path).toBe(true)
  })
})

describe('an unknown address', () => {
  for (const path of ['/no-such-page', '/wp-login.php', '/tournaments/a/b/c', '/about/nothing', '/champions/photos/missing.jpg']) {
    it(`answers 404 with the shell: ${path}`, async () => {
      const { res } = await ask(path)
      expect(res.status).toBe(404)
      expect(await res.text()).toBe(SHELL)
      expect(res.headers.get('X-Robots-Tag')).toBe('noindex')
      expect(res.headers.get('Cache-Control')).toBe('no-store')
      expect(res.headers.get('ETag')).toBeNull()
    })
  }
})

describe('what passes through as it is', () => {
  it.each([
    ['/clubs/a-club', html()],
    ['/favicon.svg', new Response('<svg/>', { headers: { 'Content-Type': 'image/svg+xml' } })],
    ['/sitemap.xml', new Response('<x/>', { headers: { 'Content-Type': 'application/xml' } })],
    ['/index.html', new Response(null, { status: 308, headers: { Location: '/' } })],
    ['/api/nothing', html()],
    ['/news/fb-1', html(404)],
  ] as const)('%s', async (path, behind) => {
    const { res } = await ask(path, behind)
    expect(res).toBe(behind)
  })

  it('a POST to an unknown address', async () => {
    const behind = html()
    expect((await ask('/no-such-page', behind, 'POST')).res).toBe(behind)
  })
})

describe('an old address', () => {
  it('is not moved by a build that wrote no list, or whose switches are off', async () => {
    for (const moved of [null, movedAddresses({ newAbout: false, newMembership: false, championsPage: false, recordsPage: false, chrome: false })]) {
      const behind = html()
      for (const path of ['/donate', '/governance/board', '/about/champions', '/about/minutes']) expect((await ask(path, behind, 'GET', moved)).res.status, path).toBe(200)
    }
  })

  it.each([
    ['/donate', '/give'],
    ['/donate?amount=25', '/give?amount=25'],
    ['/donate/success?session_id=cs_1', '/give/thanks?session_id=cs_1'],
    ['/governance', '/about/board'],
    ['/governance/board', '/about/board'],
    ['/governance/minutes', '/about/records'],
    ['/about/minutes', '/about/records'],
    ['/about/minutes/?year=2025', '/about/records?year=2025'],
    ['/Governance/Bylaws/', '/about/bylaws'],
    ['/governance/rules', '/about/bylaws#tournament-rules'],
    ['/governance/other', '/about'],
    ['/state-champions', '/champions'],
    ['/about/champions', '/champions'],
    ['/about/champions?title=scholastic', '/champions#scholastic-champions'],
    ['/signup?tier=adult', '/register?tier=adult'],
  ])('%s moves to %s', async (from, to) => {
    const { res, next } = await ask(from)
    expect(res.status).toBe(301)
    expect(res.headers.get('Location')).toBe(to)
    expect(next).not.toHaveBeenCalled()
  })
})
