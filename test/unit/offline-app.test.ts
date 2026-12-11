// The app half of "works with no signal" (src/areas/workspace/offlineApp.ts): which build the page runs, how the
// worker is registered and where it stands, and the files stored ahead of time.
import { describe, expect, it, vi } from 'vitest'
import { buildIdOf, CONSOLE_CHUNK_NAMES, loadedAssetUrls, notStoredAmong, preloadConsoleChunks, registerConsoleWorker, updateConsoleWorker, waitForWorker, workerState, workerUrl } from '@/areas/workspace/offlineApp'
import { retireConsoleWorker } from '@/areas/workspace/retireWorker'

const doc = (srcs: string[]) => ({ querySelectorAll: () => srcs.map((s) => ({ getAttribute: () => s })) }) as unknown as Pick<Document, 'querySelectorAll'>

describe('the build the page runs', () => {
  it('is the entry script\'s file name, which changes with every build', () => {
    expect(buildIdOf(doc(['/assets/index-AbC123.js']))).toBe('index-AbC123')
    expect(buildIdOf(doc(['/other.js', '/assets/main-9zX.js?x=1']))).toBe('main-9zX')
    expect(buildIdOf(doc([]))).toBe('dev')
    expect(buildIdOf(null)).toBe('dev')
  })
  it('goes into the worker\'s address, with any extra routes', () => {
    expect(workerUrl('index-1')).toBe('/console-sw.js?v=index-1')
    expect(workerUrl('index-1', ['/a', '/b'])).toBe('/console-sw.js?v=index-1&routes=%2Fa%2C%2Fb')
  })
})

function fakeNav(over: { register?: () => Promise<unknown>; reg?: unknown; controller?: unknown } = {}) {
  const reg = 'reg' in over ? over.reg : { active: {}, waiting: null, installing: null }
  return {
    serviceWorker: {
      register: vi.fn(over.register ?? (async () => ({}))),
      getRegistration: vi.fn(async () => reg),
      controller: 'controller' in over ? over.controller : {},
    },
  } as unknown as Pick<Navigator, 'serviceWorker'>
}

describe('registering the worker', () => {
  it('does nothing in a browser with no service workers', async () => {
    expect(await registerConsoleWorker([], {} as Pick<Navigator, 'serviceWorker'>)).toBe('unsupported')
    expect(await registerConsoleWorker([], null)).toBe('unsupported')
  })
  it('registers the build\'s worker at the site root and says where it stands', async () => {
    const nav = fakeNav()
    expect(await registerConsoleWorker(['/x'], nav)).toBe('ready')
    expect(nav.serviceWorker.register).toHaveBeenCalledWith(expect.stringMatching(/^\/console-sw\.js\?v=.*&routes=%2Fx$/), { scope: '/' })
  })
  it('never throws when registering fails', async () => {
    expect(await registerConsoleWorker([], fakeNav({ register: async () => { throw new Error('blocked') } }))).toBe('not-registered')
  })
})

describe('where the worker stands', () => {
  it('is ready only when it is active and this page runs under it', async () => {
    expect(await workerState(fakeNav())).toBe('ready')
    expect(await workerState(fakeNav({ controller: null }))).toBe('waiting')
    expect(await workerState(fakeNav({ reg: undefined }))).toBe('not-registered')
    expect(await workerState(fakeNav({ reg: { installing: {}, active: null } }))).toBe('installing')
    expect(await workerState(fakeNav({ reg: { waiting: {}, active: {} } }))).toBe('waiting')
  })
  it('waits for a worker that is still installing, up to a limit', async () => {
    const nav = fakeNav({ reg: { installing: {}, active: null } })
    const started = Date.now()
    expect(await waitForWorker(300, nav)).toBe('installing')
    expect(Date.now() - started).toBeGreaterThanOrEqual(250)
  })
})

describe('the files stored ahead of time', () => {
  it('lists the files under /assets/ the page has loaded, once each', () => {
    const perf = { getEntriesByType: () => [{ name: 'https://x.test/assets/a-1.js' }, { name: 'https://x.test/assets/a-1.js' }, { name: 'https://x.test/assets/b-2.css?v=1' }, { name: 'https://x.test/api/me' }, { name: 'https://x.test/logo.png' }] } as unknown as Pick<Performance, 'getEntriesByType'>
    expect(loadedAssetUrls(perf)).toEqual(['https://x.test/assets/a-1.js', 'https://x.test/assets/b-2.css?v=1'])
    expect(loadedAssetUrls(null)).toEqual([])
  })
  it('loads each route file, asks for each loaded file again, and says which route files failed', async () => {
    const fetched: string[] = []
    const out = await preloadConsoleChunks(
      async () => [{ name: 'One', ok: true }, { name: 'Two', ok: false }],
      async (u) => { fetched.push(u); if (u.endsWith('bad.js')) throw new Error('x') },
      () => ['/assets/a.js', '/assets/bad.js'],
      async () => [],
    )
    expect(out.chunks).toEqual([{ name: 'One', ok: true }, { name: 'Two', ok: false }])
    expect(out.notStored).toEqual([])
    expect(fetched).toEqual(['/assets/a.js', '/assets/bad.js'])
  })
  it('names the console, print, TV, pairings and standings pages', () => {
    expect([...CONSOLE_CHUNK_NAMES]).toEqual(['Event console', 'Print pages', 'Hall TV', 'Pairings', 'Standings'])
  })
})

describe('looking each stored file up', () => {
  it('names the files and the app page that no cache holds, tried a few times as the worker stores a file just after it answers', async () => {
    const seen = new Map<string, number>()
    const match = async (u: string) => {
      seen.set(u, (seen.get(u) ?? 0) + 1)
      if (u === '/assets/late.js') return seen.get(u)! >= 3 ? {} : undefined
      return u === '/assets/gone.js' || u === '/' ? undefined : {}
    }
    const out = await notStoredAmong(['/assets/ok.js', '/assets/late.js', 'https://x.test/assets/gone.js?v=1'].map((u) => (u.startsWith('http') ? '/assets/gone.js' : u)), match, 5, 1)
    expect(out).toEqual(['the app page', 'gone.js'])
    expect(seen.get('/assets/late.js')).toBe(3)
  })
})

describe('taking the worker back out when the switch is off', () => {
  const worker = (url: string) => ({ scriptURL: `https://x.test${url}`, postMessage: vi.fn() })
  const reg = (script: string, unregistered = true) => ({ active: worker(script), waiting: null, installing: null, unregister: vi.fn(async () => unregistered) })

  it('tells each of the console\'s registrations to retire, unregisters it, and deletes the worker\'s stores and no one else\'s', async () => {
    const mine = reg('/console-sw.js?v=b1')
    const other = reg('/other-sw.js')
    const nav = { serviceWorker: { getRegistrations: async () => [mine, other], register: vi.fn() } } as unknown as Pick<Navigator, 'serviceWorker'>
    const deleted: string[] = []
    const store = { keys: async () => ['lca-console-shell-b1', 'lca-console-shell-b0', 'workbox-x'], delete: async (n: string) => { deleted.push(n); return true } }
    expect(await retireConsoleWorker(nav, store)).toEqual({ retired: 1 })
    expect(mine.active.postMessage).toHaveBeenCalledWith({ type: 'retire' })
    expect(mine.unregister).toHaveBeenCalled()
    expect(other.unregister).not.toHaveBeenCalled()
    expect(deleted).toEqual(['lca-console-shell-b1', 'lca-console-shell-b0'])
  })
  it('replaces a registration that cannot be removed with the killer version, and never throws', async () => {
    const stuck = reg('/console-sw.js?v=b1', false)
    const register = vi.fn(async () => ({}))
    await retireConsoleWorker({ serviceWorker: { getRegistrations: async () => [stuck], register } } as unknown as Pick<Navigator, 'serviceWorker'>, null)
    expect(register).toHaveBeenCalledWith('/console-sw.js?kill=1', { scope: '/' })
    await expect(retireConsoleWorker({ serviceWorker: { getRegistrations: async () => { throw new Error('no') } } } as unknown as Pick<Navigator, 'serviceWorker'>, { keys: async () => { throw new Error('no') }, delete: async () => true })).resolves.toEqual({ retired: 0 })
    expect(await retireConsoleWorker(null, null)).toEqual({ retired: 0 })
  })
})

describe('Update now', () => {
  it('tells a waiting worker to take over, and does nothing when none waits', async () => {
    const waiting = { postMessage: vi.fn() }
    expect(await updateConsoleWorker({ serviceWorker: { getRegistration: async () => ({ waiting }) } } as unknown as Pick<Navigator, 'serviceWorker'>)).toBe(true)
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'skip-waiting' })
    expect(await updateConsoleWorker({ serviceWorker: { getRegistration: async () => ({ waiting: null }) } } as unknown as Pick<Navigator, 'serviceWorker'>)).toBe(false)
    expect(await updateConsoleWorker(null)).toBe(false)
  })
})
