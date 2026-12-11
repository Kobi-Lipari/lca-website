// @vitest-environment jsdom
// "Get ready for offline" (src/areas/workspace/prepareOffline.ts and its panel): it keeps the event, the live answer,
// the print pages' answer and the rating report's inputs, loads the route files, checks the worker, and answers a
// checklist: "Ready, saved 6:42 PM, N players" or exactly what is missing. Nothing here calls a real server.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isReady, loadReadiness, prepareForOffline, type PrepareDeps } from '@/areas/workspace/prepareOffline'
import { ConsoleReadyPanel } from '@/areas/workspace/components/ConsoleReadyPanel'
import { loadOfflineCopy } from '@/areas/workspace/offlineCopy'
import { loadPrintCopy } from '@/areas/workspace/printCopy'
import { memoryBackend, multiStore, type Backend } from '@/areas/workspace/deviceStore'

afterEach(cleanup)

const persistent = (): Backend => ({ ...memoryBackend(), persistent: true })
const roster = [{ withdrawn_at: null, waitlisted_at: null }, { withdrawn_at: null }, { withdrawn_at: '2026-10-01T00:00:00Z' }, { withdrawn_at: null, waitlisted_at: '2026-10-02T00:00:00Z' }]

function deps(over: Partial<PrepareDeps> = {}): PrepareDeps {
  return {
    store: multiStore([persistent()]),
    now: () => new Date(Date.UTC(2026, 9, 23, 22, 42)),
    fetchManage: vi.fn(async () => ({ tournament: { id: 'e1', name: 'Fall' }, roster, games: [], standings: [], directors: [] })) as unknown as PrepareDeps['fetchManage'],
    fetchLive: vi.fn(async () => ({ kind: 'changed', data: { tournament: { name: 'Fall' } }, etag: 'x' })) as unknown as PrepareDeps['fetchLive'],
    fetchPage: vi.fn(async () => ({ tournament: { id: 'e1' }, pairings: [], standings: [], roster: [], myRegistration: { id: 'mine' } })) as unknown as PrepareDeps['fetchPage'],
    fetchReport: vi.fn(async () => ({ tournament: { name: 'Fall' } })) as unknown as PrepareDeps['fetchReport'],
    chunks: async () => ({ chunks: [{ name: 'Event console', ok: true }], notStored: [] }),
    worker: async () => 'ready',
    ...over,
  }
}

describe('getting ready', () => {
  it('keeps everything, counts the players still in, and is ready', async () => {
    const d = deps()
    const r = await prepareForOffline('u1', 'e1', d)
    expect(isReady(r)).toBe(true)
    expect(r.players).toBe(2)
    expect(r.items.map((i) => [i.key, i.ok])).toEqual([['event', true], ['live', true], ['print', true], ['report', true], ['pages', true], ['worker', true]])
    expect((await loadOfflineCopy('u1', 'e1', d.store))?.report).toEqual({ tournament: { name: 'Fall' } })
    expect((await loadPrintCopy('live', 'u1', 'e1', d.store))?.data).toMatchObject({ tournament: { name: 'Fall' } })
    expect(((await loadPrintCopy('public', 'u1', 'e1', d.store))?.data as { myRegistration?: unknown }).myRegistration).toBeUndefined()
    expect((await loadReadiness('u1', 'e1', d.store))?.players).toBe(2)
    expect(await loadReadiness('u2', 'e1', d.store)).toBeNull()
  })

  it('is still ready when only the rating report is missing (it cannot be built before games are played)', async () => {
    const r = await prepareForOffline('u1', 'e1', deps({ fetchReport: vi.fn(async () => { throw new Error('No games yet') }) as unknown as PrepareDeps['fetchReport'] }))
    expect(isReady(r)).toBe(true)
    expect(r.items.find((i) => i.key === 'report')).toMatchObject({ ok: false, optional: true, missing: expect.stringContaining('No games yet') })
  })

  it('says exactly what is missing when the event cannot be loaded, a route file fails or the worker is not there', async () => {
    const r = await prepareForOffline('u1', 'e1', deps({
      fetchManage: vi.fn(async () => { throw new Error('Failed to fetch') }) as unknown as PrepareDeps['fetchManage'],
      chunks: async () => ({ chunks: [{ name: 'Print pages', ok: false }, { name: 'Hall TV', ok: false }], notStored: ['chunk-a.js'] }),
      worker: async () => 'not-registered',
    }))
    expect(isReady(r)).toBe(false)
    const missing = Object.fromEntries(r.items.filter((i) => !i.ok).map((i) => [i.key, i.missing]))
    expect(missing.event).toBe('Could not load it: Failed to fetch')
    expect(missing.pages).toBe('Could not load: Print pages, Hall TV. Not stored on this device: chunk-a.js')
    expect(missing.worker).toMatch(/Reload this page once with a signal/)
  })

  it('explains each state the worker can be in', async () => {
    for (const [state, text] of [['unsupported', /cannot reload with no signal/], ['installing', /still being saved/], ['waiting', /Close the other tabs/]] as const) {
      const r = await prepareForOffline('u1', 'e1', deps({ worker: async () => state }))
      expect(r.items.find((i) => i.key === 'worker')?.missing).toMatch(text)
    }
  })
})

describe('reading everything back before saying ready', () => {
  const failing = (): Backend => ({ ...memoryBackend(), persistent: true, put: async () => { throw new Error('QuotaExceededError') } })

  it('says the event is missing, and why, when this device refuses to store it (storage full)', async () => {
    const r = await prepareForOffline('u1', 'e1', deps({ store: multiStore([failing()]) }))
    expect(isReady(r)).toBe(false)
    const named = Object.fromEntries(r.items.filter((i) => !i.ok && !i.optional).map((i) => [i.key, i.missing]))
    expect(Object.keys(named)).toEqual(['event', 'live', 'print'])
    expect(named.event).toMatch(/refused to store it\. Its storage may be full/)
  })

  it('says a copy over the size cap was skipped, as missing, with the number', async () => {
    const big = { tournament: { id: 'e1' }, roster: [{ name: 'x'.repeat(2_100_000), withdrawn_at: null }], games: [], directors: [] }
    const r = await prepareForOffline('u1', 'e1', deps({ fetchManage: vi.fn(async () => big) as unknown as PrepareDeps['fetchManage'] }))
    expect(isReady(r)).toBe(false)
    expect(r.items.find((i) => i.key === 'event')?.missing).toMatch(/over 2 million characters, so it was not kept/)
  })

  it('does not trust a copy the device holds at a different size than was written', async () => {
    const real = multiStore([persistent()])
    const lying = { ...real, list: async (prefix: string) => (await real.list(prefix)).map((r) => ({ ...r, value: r.value.replace(/"games":\[\]/, '"games":[1]') })) }
    const r = await prepareForOffline('u1', 'e1', deps({ store: lying }))
    expect(r.items.find((i) => i.key === 'event')).toMatchObject({ ok: false, missing: expect.stringMatching(/not the same size/) })
    expect(isReady(r)).toBe(false)
  })

  it('is not ready while a route file or the app page is not in the worker\'s store, naming each', async () => {
    const r = await prepareForOffline('u1', 'e1', deps({ chunks: async () => ({ chunks: [{ name: 'Event console', ok: true }], notStored: ['the app page', 'TournamentPrintPage-abc.js'] }) }))
    expect(isReady(r)).toBe(false)
    expect(r.items.find((i) => i.key === 'pages')?.missing).toBe('Not stored on this device: the app page, TournamentPrintPage-abc.js')
  })

  it('records where the worker stands, so a waiting version can be offered', async () => {
    const r = await prepareForOffline('u1', 'e1', deps({ worker: async () => 'waiting' }))
    expect(r.items.find((i) => i.key === 'worker')).toMatchObject({ ok: false, state: 'waiting' })
  })
})

describe('the panel', () => {
  it('offers Update now only when told a newer version can be taken, and calls back on a press', () => {
    const onUpdate = vi.fn()
    const readiness = { savedAt: '2026-10-23T22:42:00Z', players: 1, items: [{ key: 'worker' as const, label: 'Reloading with no signal', ok: false, missing: 'x', state: 'waiting' as const }] }
    const { rerender } = render(<ConsoleReadyPanel readiness={readiness} running={false} onRun={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Update now' })).toBeNull()
    rerender(<ConsoleReadyPanel readiness={readiness} running={false} onRun={vi.fn()} onUpdate={onUpdate} />)
    fireEvent.click(screen.getByRole('button', { name: 'Update now' }))
    expect(onUpdate).toHaveBeenCalled()
  })
  it('says Ready with the time and the players', () => {
    const readiness = { savedAt: '2026-10-23T22:42:00Z', players: 23, items: [{ key: 'event' as const, label: 'The event', ok: true }] }
    render(<ConsoleReadyPanel readiness={readiness} running={false} onRun={vi.fn()} />)
    expect(screen.getByRole('status').textContent).toMatch(/^Ready, saved \d{1,2}:42 [AP]M, 23 players$/)
  })
  it('lists what is missing, with what to do, and runs again on a press', () => {
    const onRun = vi.fn()
    const readiness = { savedAt: '2026-10-23T22:42:00Z', players: 1, items: [{ key: 'worker' as const, label: 'Reloading with no signal', ok: false, missing: 'Reload this page once with a signal.' }, { key: 'report' as const, label: 'The rating report\'s inputs', ok: false, optional: true, missing: 'Not available yet.' }] }
    render(<ConsoleReadyPanel readiness={readiness} running={false} onRun={onRun} />)
    expect(screen.getByRole('status').textContent).toBe('Not ready: 1 thing missing')
    expect(screen.getByText(/Reloading with no signal: Reload this page once/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(onRun).toHaveBeenCalled()
  })
  it('says so before it has ever run, and disables the button while it runs', () => {
    const { rerender } = render(<ConsoleReadyPanel readiness={null} running={false} onRun={vi.fn()} />)
    expect(screen.getByRole('status').textContent).toBe('Not done yet on this device.')
    rerender(<ConsoleReadyPanel readiness={null} running onRun={vi.fn()} />)
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true)
  })
})
