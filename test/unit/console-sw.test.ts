// public/console-sw.js, the real file, run in a sandbox with a fake worker scope, cache store and network: what it
// answers and what it leaves alone, how the app shell is stored per release, and that it never skips waiting.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const SOURCE = readFileSync('public/console-sw.js', 'utf8')
const ORIGIN = 'https://lca.test'

class FakeResponse {
  headers: { get: (name: string) => string | null }
  constructor(public body: string, public status = 200, public type = 'text/html') {
    this.headers = { get: (name) => (name.toLowerCase() === 'content-type' ? this.type : null) }
  }
  get ok() { return this.status >= 200 && this.status < 300 }
  clone() { return new FakeResponse(this.body, this.status, this.type) }
  async text() { return this.body }
}
const typeOf = (path: string) => (path.endsWith('.css') ? 'text/css' : path.endsWith('.woff2') ? 'font/woff2' : path.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript')

function boot(query = '?v=build1', network: (url: string, init?: unknown) => Promise<FakeResponse> | FakeResponse) {
  const stores = new Map<string, Map<string, FakeResponse>>()
  const listeners: Record<string, (e: unknown) => void> = {}
  const calls = { skipWaiting: 0, claim: 0, unregister: 0 }
  const key = (r: unknown) => new URL(typeof r === 'string' ? r : (r as { url: string }).url, ORIGIN).pathname
  const caches = {
    keys: async () => [...stores.keys()],
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map())
      const m = stores.get(name)!
      return { put: async (r: unknown, res: FakeResponse) => void m.set(key(r), res), match: async (r: unknown) => m.get(key(r)) }
    },
    delete: async (name: string) => stores.delete(name),
  }
  const self = {
    location: { href: `${ORIGIN}/console-sw.js${query}`, origin: ORIGIN },
    addEventListener: (type: string, fn: (e: unknown) => void) => { listeners[type] = fn },
    skipWaiting: () => { calls.skipWaiting += 1 },
    clients: { claim: async () => { calls.claim += 1 } },
    registration: { unregister: async () => { calls.unregister += 1 } },
  }
  runInNewContext(SOURCE, { self, caches, URL, URLSearchParams, Promise, setTimeout, clearTimeout, fetch: async (r: unknown, init?: unknown) => network(typeof r === 'string' ? `${ORIGIN}${r}` : (r as { url: string }).url, init), console }, { filename: 'console-sw.js' })
  const request = (path: string, mode: 'navigate' | 'no-cors' = 'no-cors', method = 'GET', origin = ORIGIN) => ({ url: `${origin}${path}`, method, mode })
  const ask = async (req: ReturnType<typeof request>) => {
    let answered: Promise<FakeResponse> | undefined
    listeners.fetch({ request: req, respondWith: (p: Promise<FakeResponse>) => { answered = p } })
    return answered === undefined ? undefined : await answered
  }
  const lifecycle = async (type: 'install' | 'activate') => {
    let waited: Promise<unknown> = Promise.resolve()
    listeners[type]({ waitUntil: (p: Promise<unknown>) => { waited = p } })
    await waited
  }
  const message = async (data: unknown) => {
    let waited: Promise<unknown> = Promise.resolve()
    listeners.message({ data, waitUntil: (p: Promise<unknown>) => { waited = p } })
    await waited
  }
  return { stores, calls, ask, request, lifecycle, listeners, message }
}

const SHELL = '<html><script type="module" src="/assets/index-a.js"></script><link rel="stylesheet" href="/assets/index-a.css"></html>'
const CSS = '@font-face{src:url(/assets/geist-1.woff2) format("woff2"),url(/assets/geist-1.woff) format("woff")} .x{background:url(/assets/pic.png)}'
const online = (url: string) => {
  const path = new URL(url).pathname
  if (path === '/') return new FakeResponse(SHELL)
  if (path === '/assets/index-a.css') return new FakeResponse(CSS, 200, 'text/css')
  if (path === '/icons.svg') return new FakeResponse('<svg/>', 200, 'image/svg+xml')
  if (path.startsWith('/assets/')) return new FakeResponse(`file ${path}`, 200, typeOf(path))
  if (path.startsWith('/admin/tournaments/')) return new FakeResponse('live page')
  return new FakeResponse('x')
}

describe('installing', () => {
  it('stores the app shell and the files it names, in a store named for the build, and never skips waiting', async () => {
    const w = boot('?v=build1', online)
    await w.lifecycle('install')
    expect([...w.stores.keys()]).toEqual(['lca-console-shell-build1'])
    expect([...w.stores.get('lca-console-shell-build1')!.keys()].sort()).toEqual(['/', '/assets/geist-1.woff2', '/assets/index-a.css', '/assets/index-a.js', '/icons.svg'])
    expect(w.calls.skipWaiting).toBe(0)
  })
  it('stores the fonts its stylesheets name (woff2 only) and the icon sheet, and carries on without the icon sheet when the site has none', async () => {
    const w = boot('?v=b', (u) => (new URL(u).pathname === '/icons.svg' ? new FakeResponse('nope', 404) : online(u)))
    await w.lifecycle('install')
    const held = [...w.stores.get('lca-console-shell-b')!.keys()]
    expect(held).toContain('/assets/geist-1.woff2')
    expect(held).not.toContain('/assets/geist-1.woff')
    expect(held).not.toContain('/assets/pic.png')
    expect(held).not.toContain('/icons.svg')
  })
  it('fails the install when the site answers a file under /assets/ with a page (its answer for an address it does not know)', async () => {
    await expect(boot('?v=b', (u) => (u.endsWith('index-a.js') ? new FakeResponse('<html>app</html>', 200, 'text/html; charset=utf-8') : online(u))).lifecycle('install')).rejects.toThrow(/index-a.js answered 200 as text\/html/)
  })
  it('fails the install, to be tried again, when the shell or a file it names cannot be had', async () => {
    await expect(boot('?v=b', () => new FakeResponse('down', 503)).lifecycle('install')).rejects.toThrow(/answered 503/)
    await expect(boot('?v=b', (u) => (u.endsWith('.css') ? new FakeResponse('x', 404, 'text/css') : online(u))).lifecycle('install')).rejects.toThrow(/index-a.css answered 404/)
  })
  it('keeps only this release\'s store when it takes over, and takes over pages that have no worker yet', async () => {
    const w = boot('?v=build2', online)
    await w.lifecycle('install')
    w.stores.set('lca-console-shell-build1', new Map())
    w.stores.set('someone-elses', new Map())
    await w.lifecycle('activate')
    expect([...w.stores.keys()].sort()).toEqual(['lca-console-shell-build2', 'someone-elses'])
    expect(w.calls.claim).toBe(1)
  })
})

describe('what it answers', () => {
  it('leaves alone every write, every other origin (sign-in), every /api request and every page it does not serve', async () => {
    const w = boot('?v=b', online)
    await w.lifecycle('install')
    expect(await w.ask(w.request('/api/admin/tournaments/e1/manage'))).toBeUndefined()
    expect(await w.ask(w.request('/api/me', 'navigate'))).toBeUndefined()
    expect(await w.ask(w.request('/admin/tournaments/e1', 'no-cors', 'PATCH'))).toBeUndefined()
    expect(await w.ask(w.request('/auth/v1/token', 'no-cors', 'GET', 'https://abc.supabase.co'))).toBeUndefined()
    expect(await w.ask(w.request('/membership', 'navigate'))).toBeUndefined()
    expect(await w.ask(w.request('/admin/members', 'navigate'))).toBeUndefined()
  })
  it('opens the console, print, TV, pairings and standings pages from the network when there is one', async () => {
    const w = boot('?v=b', online)
    await w.lifecycle('install')
    for (const path of ['/admin/tournaments/e1', '/tournaments/e1/print', '/tournaments/e1/tv', '/tournaments/e1/pairings', '/tournaments/e1/standings']) {
      expect((await w.ask(w.request(path, 'navigate')))?.body, path).toBe(path.startsWith('/admin') ? 'live page' : 'x')
    }
  })
  it('opens the stored shell for those pages when the network is down, slow or broken, and for nothing else', async () => {
    let up = true
    const w = boot('?v=b', (u) => { if (!up) throw new TypeError('Failed to fetch'); return online(u) })
    await w.lifecycle('install')
    up = false
    expect((await w.ask(w.request('/tournaments/e1/print', 'navigate')))?.body).toBe(SHELL)
    expect((await w.ask(w.request('/admin/tournaments/e1', 'navigate')))?.body).toBe(SHELL)
    expect(await w.ask(w.request('/dashboard', 'navigate'))).toBeUndefined()
    up = true
    const broken = boot('?v=b', (u) => (new URL(u).pathname === '/' || u.includes('/assets/') ? online(u) : new FakeResponse('oops', 502)))
    await broken.lifecycle('install')
    expect((await broken.ask(broken.request('/tournaments/e1/print', 'navigate')))?.body).toBe(SHELL)
  })
  it('serves files under /assets/ from the store first and stores the ones it had not seen', async () => {
    let fetched = 0
    const w = boot('?v=b', (u) => { fetched += 1; return online(u) })
    await w.lifecycle('install')
    const before = fetched
    expect((await w.ask(w.request('/assets/index-a.js')))?.body).toBe('file /assets/index-a.js')
    expect(fetched).toBe(before)
    expect((await w.ask(w.request('/assets/chunk-z.js')))?.body).toBe('file /assets/chunk-z.js')
    expect(w.stores.get('lca-console-shell-b')!.has('/assets/chunk-z.js')).toBe(true)
    expect((await w.ask(w.request('/assets/chunk-z.js')))?.body).toBe('file /assets/chunk-z.js')
  })
  it('stores only answers of a kind a file under /assets/ is, never a page', async () => {
    const w = boot('?v=b', (u) => (u.includes('chunk-page') ? new FakeResponse('<html>fallback</html>', 200, 'text/html') : u.includes('chunk-font') ? new FakeResponse('f', 200, 'font/woff2') : online(u)))
    await w.lifecycle('install')
    expect((await w.ask(w.request('/assets/chunk-page.js')))?.body).toContain('fallback')
    expect(w.stores.get('lca-console-shell-b')!.has('/assets/chunk-page.js')).toBe(false)
    await w.ask(w.request('/assets/chunk-font.woff2'))
    expect(w.stores.get('lca-console-shell-b')!.has('/assets/chunk-font.woff2')).toBe(true)
  })
  it('answers extra pages a registration names, and only those', async () => {
    const w = boot('?v=b&routes=%2F__fixtures%2Fconsole-offline', (u) => online(u))
    await w.lifecycle('install')
    expect(await w.ask(w.request('/__fixtures/console-offline', 'navigate'))).toBeDefined()
    expect(await w.ask(w.request('/__fixtures/other', 'navigate'))).toBeUndefined()
  })
})

describe('taking it back out, and taking a new version', () => {
  it('takes over only when a page asks (Update now), never on its own', async () => {
    const w = boot('?v=b', online)
    await w.lifecycle('install')
    expect(w.calls.skipWaiting).toBe(0)
    await w.message({ type: 'skip-waiting' })
    expect(w.calls.skipWaiting).toBe(1)
    await w.message({ type: 'something else' })
    expect(w.calls.skipWaiting).toBe(1)
  })
  it('retires on a message from a page with the console switch off: stores deleted, registration removed', async () => {
    const w = boot('?v=b', online)
    await w.lifecycle('install')
    w.stores.set('someone-elses', new Map())
    await w.message({ type: 'retire' })
    expect([...w.stores.keys()]).toEqual(['someone-elses'])
    expect(w.calls.unregister).toBe(1)
  })
  it('the killer version (?kill=1) replaces whatever was there at once, deletes the stores and unregisters, and stores nothing', async () => {
    let fetched = 0
    const w = boot('?kill=1', (u) => { fetched += 1; return online(u) })
    w.stores.set('lca-console-shell-old', new Map())
    w.stores.set('someone-elses', new Map())
    await w.lifecycle('install')
    expect(w.calls.skipWaiting).toBe(1)
    expect(fetched).toBe(0)
    await w.lifecycle('activate')
    expect([...w.stores.keys()]).toEqual(['someone-elses'])
    expect(w.calls.unregister).toBe(1)
    expect(w.calls.claim).toBe(0)
  })
})
