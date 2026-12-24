// test/unit/reload-on-stale-chunk-mid-deploy.test.ts
//
// A reload that lands while a deploy is still going out: the page the first
// reload brought finds a file missing too. The guard asks for one more reload
// after a wait, and no more than that. A page whose own starting files are
// missing never runs the guard, so index.html carries a small script that
// applies the same two reloads with the same marks. Both are driven here over
// one stand-in tab.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { PRELOAD_ERROR_EVENT, reloadOnStaleChunk, RETRY_DELAY_MS, RETRY_WINDOW_MS, STALE_RELOAD_KEY, STALE_RETRY_KEY } from '@/lib/reloadOnStaleChunk'

/** One tab: its storage, its clock, its address and the timers it has been asked for. */
function tab() {
  const map = new Map<string, string>()
  const state = { now: 1_000_000, address: 'https://lca.test/news' }
  const timers: { run: () => void; ms: number }[] = []
  const reload = vi.fn()
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v) } }
  /** A page load: a fresh guard over the tab's storage; fail() is one file failing on it. */
  const page = () => {
    const win = new EventTarget()
    reloadOnStaleChunk(win, () => storage, reload, {
      later: (run, ms) => { timers.push({ run, ms }) },
      now: () => state.now,
      address: () => state.address,
    })
    return () => {
      const event = new Event(PRELOAD_ERROR_EVENT, { cancelable: true })
      win.dispatchEvent(event)
      return event
    }
  }
  return { map, state, timers, reload, storage, page }
}

describe('a reload that lands mid-deploy', () => {
  it('waits, then reloads once more, and never a third time', () => {
    const t = tab()
    t.page()()
    expect(t.reload).toHaveBeenCalledTimes(1)
    t.state.now += 2_000
    const second = t.page()
    expect(second().defaultPrevented).toBe(false)
    second()
    expect(t.reload).toHaveBeenCalledTimes(1)
    expect(t.timers.map((x) => x.ms)).toEqual([RETRY_DELAY_MS])
    t.timers[0].run()
    expect(t.reload).toHaveBeenCalledTimes(2)
    t.state.now += RETRY_DELAY_MS
    t.page()()
    expect(t.timers).toHaveLength(1)
    expect(t.reload).toHaveBeenCalledTimes(2)
  })

  it('spends nothing on a second file failing on the page that is already reloading', () => {
    const t = tab()
    const fail = t.page()
    fail()
    fail()
    expect(t.timers).toHaveLength(0)
    expect(t.map.get(STALE_RETRY_KEY)).toBe(String(t.state.now))
  })

  it('leaves a visitor who has moved to another address where they are', () => {
    const t = tab()
    t.page()()
    t.page()()
    t.state.address = 'https://lca.test/clubs'
    t.timers[0].run()
    expect(t.reload).toHaveBeenCalledTimes(1)
  })

  it('asks for no second reload for a failure long after the first', () => {
    const t = tab()
    t.page()()
    t.state.now += RETRY_WINDOW_MS
    t.page()()
    expect(t.timers).toHaveLength(0)
  })
})

describe('index.html, for a page whose starting files are missing', () => {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
  const source = /<script>(window\.addEventListener\('error'[\s\S]*?)<\/script>/.exec(html)?.[1] ?? ''
  const module = (src: string) => ({ tagName: 'SCRIPT', type: 'module', src })

  function run(t: ReturnType<typeof tab>, target: unknown) {
    let listener: (e: { target: unknown }) => void = () => {}
    const win = { sessionStorage: t.storage, addEventListener: (_: string, f: typeof listener) => { listener = f } }
    const later = (f: () => void, ms: number) => { t.timers.push({ run: f, ms }) }
    new Function('window', 'location', 'setTimeout', 'Date', source)(win, { reload: t.reload }, later, { now: () => t.state.now })
    listener({ target })
  }

  it('reloads at once, then once more after the same wait, with the guard\'s marks', () => {
    const t = tab()
    const entry = module('https://lca.test/assets/index-old.js')
    run(t, entry)
    expect(t.map.get(STALE_RELOAD_KEY)).toBe('1')
    expect(t.reload).toHaveBeenCalledTimes(1)
    run(t, entry)
    expect(t.timers.map((x) => x.ms)).toEqual([RETRY_DELAY_MS])
    run(t, entry)
    expect(t.timers).toHaveLength(1)
    expect(t.reload).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a picture', { tagName: 'IMG', src: 'https://lca.test/assets/photo.webp' }],
    ['another site\'s script', module('https://maps.example/api.js')],
  ])('leaves %s alone', (_, target) => {
    const t = tab()
    run(t, target)
    expect(t.reload).not.toHaveBeenCalled()
  })
})
