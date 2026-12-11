// The app half of "works with no signal" (src/areas/workspace/offlineApp.ts): which build the page runs, how the
// worker is registered and where it stands, and the files stored ahead of time.
import { describe, expect, it, vi } from 'vitest'
import { buildIdOf, loadedAssetUrls, preloadConsoleChunks, registerConsoleWorker, waitForWorker, workerState, workerUrl, CONSOLE_CHUNKS } from '@/areas/workspace/offlineApp'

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
      [{ name: 'One', load: async () => undefined }, { name: 'Two', load: async () => { throw new Error('offline') } }],
      async (u) => { fetched.push(u); if (u.endsWith('bad.js')) throw new Error('x') },
      () => ['/assets/a.js', '/assets/bad.js'],
    )
    expect(out).toEqual([{ name: 'One', ok: true }, { name: 'Two', ok: false }])
    expect(fetched).toEqual(['/assets/a.js', '/assets/bad.js'])
  })
  it('names the console, print, TV, pairings and standings pages', () => {
    expect(CONSOLE_CHUNKS.map((c) => c.name)).toEqual(['Event console', 'Print pages', 'Hall TV', 'Pairings', 'Standings'])
  })
})
