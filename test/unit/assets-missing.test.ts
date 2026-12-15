// test/unit/assets-missing.test.ts
//
// A file asked for under /assets that the build does not hold must answer a
// real 404 that nothing keeps, and a file the build does hold must pass
// through as it is. Cloudflare Pages answers an unknown address with the
// app's shell (200, text/html), and public/_headers gives /assets/* a year, so
// without functions/assets/[[path]].ts a missing script would be kept as HTML
// for a year. Reads files and calls the handler with a stand-in for the built
// files; no network.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { onRequestGet as onRequest, onRequestHead } from '../../functions/assets/[[path]]'

const ROOT = join(__dirname, '../..')

const SHELL = '<!doctype html><title>shell</title>'
/** A stand-in for the built files: one hashed script, one font, and the shell for every other address. */
const built = {
  fetch: async (req: Request) => {
    const path = new URL(req.url).pathname
    if (path === '/assets/index-abc123.js') {
      return new Response('x=1', { headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'public, max-age=31536000, immutable' } })
    }
    if (path === '/assets/font-abc123.woff2') return new Response('font', { headers: { 'Content-Type': 'font/woff2' } })
    if (path === '/assets/gone.css') return new Response('', { status: 404 })
    return new Response(SHELL, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' } })
  },
}
const ask = (path: string, ASSETS: unknown = built) =>
  (onRequest as unknown as (c: unknown) => Promise<Response>)({
    request: new Request(`https://www.louisianachess.org${path}`),
    env: { ASSETS },
    next: async () => new Response(SHELL, { headers: { 'Content-Type': 'text/html' } }),
  })

describe('a missing file under /assets', () => {
  for (const path of ['/assets/does-not-exist-12345.js', '/assets/old-hash.css', '/assets/a.woff2', '/assets/a.webp', '/assets/a.avif', '/assets/a.png', '/assets/a.svg', '/assets/', '/assets/dir/x']) {
    it(`answers 404 with no body and no-store: ${path}`, async () => {
      const res = await ask(path)
      expect(res.status).toBe(404)
      expect(res.headers.get('Cache-Control')).toBe('no-store')
      expect(res.headers.get('Content-Type') ?? '').not.toContain('html')
      expect(await res.text()).toBe('')
    })
  }

  it('answers 404 no-store when the built files themselves say 404', async () => {
    const res = await ask('/assets/gone.css')
    expect(res.status).toBe(404)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('does not trust the shell even where the built files give none to ask (no ASSETS binding)', async () => {
    const res = await ask('/assets/x.js', undefined)
    expect(res.status).toBe(404)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })
})

describe('a file the build holds under /assets', () => {
  it('passes through untouched, with the year-long header it came with', async () => {
    const res = await ask('/assets/index-abc123.js')
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/javascript')
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
    expect(await res.text()).toBe('x=1')
  })

  it('passes a font through', async () => {
    const res = await ask('/assets/font-abc123.woff2')
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('font')
  })
})

describe('HEAD', () => {
  it('is answered by the same handler', () => {
    expect(onRequestHead).toBe(onRequest)
  })
})

describe('the files that make it work', () => {
  it('keeps the year-long rule for the hashed files, and holds no _redirects or _routes.json that would route around the handler', () => {
    expect(readFileSync(join(ROOT, 'public/_headers'), 'utf8')).toContain('/assets/*\n  Cache-Control: public, max-age=31536000, immutable')
    expect(existsSync(join(ROOT, 'public/_redirects'))).toBe(false)
    // A _routes.json exists for the catch-all function (functions/[[path]].ts): it sends every address to the functions and
    // leaves out only static files, never anything under /assets, so the handler above still answers every missing file.
    const routes = JSON.parse(readFileSync(join(ROOT, 'public/_routes.json'), 'utf8')) as { include: string[]; exclude: string[] }
    expect(routes.include).toEqual(['/*'])
    expect(routes.exclude.filter((rule) => rule.startsWith('/assets'))).toEqual([])
  })

  it('has the handler at the one path Pages routes /assets/* to', () => {
    expect(existsSync(join(ROOT, 'functions/assets/[[path]].ts'))).toBe(true)
  })
})
