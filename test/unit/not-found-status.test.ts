// test/unit/not-found-status.test.ts
//
// functions/[[path]].ts: an address no function answers and the app has no page for gets status 404 with the app's
// own shell (so the Page not found page still draws); every other answer is passed through untouched: a page the app
// routes, a real file, a redirect, a request that is not GET or HEAD. Calls the handler with a stand-in for the built
// files; no network.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isShell, notFoundShell, onRequestGet, onRequestHead } from '../../functions/[[path]]'

const ROOT = join(__dirname, '../..')
const SHELL = '<!doctype html><title>shell</title><div id="root"></div>'

/** What Pages gives: the shell with status 200 for an address with no file, and the real file for one that has. */
function built(path: string): Response {
  if (path === '/favicon.svg') return new Response('<svg/>', { headers: { 'Content-Type': 'image/svg+xml' } })
  if (path === '/kit/how-to-scan.pdf') return new Response('%PDF', { headers: { 'Content-Type': 'application/pdf' } })
  if (path === '/old') return new Response(null, { status: 308, headers: { Location: '/new' } })
  return new Response(SHELL, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' } })
}

const ask = (path: string, method = 'GET') => {
  let nexts = 0
  const handler = method === 'HEAD' ? onRequestHead : onRequestGet
  const promise = (handler as unknown as (c: unknown) => Promise<Response>)({
    request: new Request(`https://www.louisianachess.org${path}`, { method }),
    env: {},
    next: async () => {
      nexts += 1
      return built(path)
    },
  })
  return promise.then((res) => ({ res, nexts }))
}

describe('an address the app has no page for', () => {
  for (const path of ['/nope', '/wp-login.php', '/tournaments/a/b/c', '/contact/extra', '/favicon.ico', '/api/does-not-exist']) {
    it(`answers 404 with the shell: ${path}`, async () => {
      const { res } = await ask(path)
      expect(res.status).toBe(404)
      expect(res.headers.get('Content-Type')).toContain('text/html')
      expect(res.headers.get('X-Robots-Tag')).toBe('noindex')
      expect(await res.text()).toBe(SHELL)
    })
  }

  it('answers a HEAD the same way', async () => {
    const { res } = await ask('/nope', 'HEAD')
    expect(res.status).toBe(404)
  })
})

describe('everything else is left as the built files answer it', () => {
  for (const path of ['/contact', '/Contact/', '/tournaments/some-event', '/tournaments/some-event/pairings', '/clubs/confirm/abc', '/admin/payments', '/privacy', '/donate', '/give', '/governance/bylaws']) {
    it(`passes a real route through with status 200: ${path}`, async () => {
      const { res } = await ask(path)
      expect(res.status).toBe(200)
      expect(res.headers.get('X-Robots-Tag')).toBeNull()
      expect(await res.text()).toBe(SHELL)
    })
  }

  it('passes a real file through, whatever its name', async () => {
    for (const path of ['/favicon.svg', '/kit/how-to-scan.pdf']) {
      const { res } = await ask(path)
      expect(res.status).toBe(200)
      expect(res.headers.get('Content-Type')).not.toContain('html')
    }
  })

  it('passes a redirect through', async () => {
    const { res } = await ask('/old')
    expect(res.status).toBe(308)
  })

  it('handles GET and HEAD alone, so any other method goes on to the built files', async () => {
    const source = readFileSync(join(ROOT, 'functions/[[path]].ts'), 'utf8')
    expect(source).toMatch(/export const onRequestGet = answer/)
    expect(source).toMatch(/export const onRequestHead = answer/)
    expect(source).not.toMatch(/export const onRequest[:\s=]/)
    expect(source).not.toMatch(/onRequestPost|onRequestPut|onRequestPatch|onRequestDelete/)
  })
})

describe('the helpers', () => {
  it('knows the shell: a successful HTML answer only', () => {
    expect(isShell(new Response(SHELL, { headers: { 'Content-Type': 'text/html' } }))).toBe(true)
    expect(isShell(new Response('x', { headers: { 'Content-Type': 'text/css' } }))).toBe(false)
    expect(isShell(new Response(SHELL, { status: 404, headers: { 'Content-Type': 'text/html' } }))).toBe(false)
  })

  it('keeps the shell\'s headers and body when it makes it a 404', async () => {
    const out = notFoundShell(new Response(SHELL, { headers: { 'Content-Type': 'text/html', 'X-Kept': '1' } }))
    expect(out.status).toBe(404)
    expect(out.headers.get('X-Kept')).toBe('1')
    expect(await out.text()).toBe(SHELL)
  })
})

describe('the files that make it work', () => {
  it('has the catch-all at the one path Pages routes every other address to, beside the /assets one', () => {
    expect(existsSync(join(ROOT, 'functions/[[path]].ts'))).toBe(true)
    expect(existsSync(join(ROOT, 'functions/assets/[[path]].ts'))).toBe(true)
  })

  it('sends every address to the functions except static files, and none under /assets or /api', () => {
    const routes = JSON.parse(readFileSync(join(ROOT, 'public/_routes.json'), 'utf8')) as { version: number; include: string[]; exclude: string[] }
    expect(routes.version).toBe(1)
    expect(routes.include).toEqual(['/*'])
    expect(routes.exclude.length).toBeGreaterThan(0)
    for (const rule of routes.exclude) {
      expect(rule.startsWith('/assets'), rule).toBe(false)
      expect(rule.startsWith('/api'), rule).toBe(false)
      expect(rule === '/*' || rule === '/', rule).toBe(false)
    }
  })

  it('excludes only files public/ holds', () => {
    const routes = JSON.parse(readFileSync(join(ROOT, 'public/_routes.json'), 'utf8')) as { exclude: string[] }
    for (const rule of routes.exclude) {
      const path = rule.endsWith('/*') ? rule.slice(0, -2) : rule
      expect(existsSync(join(ROOT, 'public', path)), rule).toBe(true)
    }
  })
})
