// @vitest-environment jsdom
//
// The reading job's polling (src/areas/scanner/jobPolling.ts, WS15 part 2):
// no live feed of the read, only the job's state, asked about every 3
// seconds while the page is visible and never while it is hidden (2.4's rule
// for pages that poll). The asking stops once the job has ended, and when
// the session has expired or the job cannot be found; a lost connection is
// said, and the next ask tries again. The call is a stand-in; nothing is
// sent anywhere.
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/http'
import type { ApiScanJobState } from '@/areas/scanner/api'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const { POLL_MS, jobEnded, useJobPolling } = await import('@/areas/scanner/jobPolling')

let visibility: DocumentVisibilityState = 'visible'
function setVisibility(next: DocumentVisibilityState) {
  visibility = next
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const state = (stage: ApiScanJobState['stage']): ApiScanJobState => ({
  status: stage === 'ready' ? 'read' : stage === 'matching' ? 'reading' : stage,
  stage,
  notes: [],
  gameIds: ['game-1'],
})

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

describe('asking where the reading is', () => {
  it('asks about every 3 seconds, never at once and never more often', async () => {
    const read = vi.fn(async () => state('reading'))
    const { result } = renderHook(() => useJobPolling('job-1', read))
    expect(POLL_MS).toBe(3000)
    expect(read).not.toHaveBeenCalled()
    await wait(2999)
    expect(read).not.toHaveBeenCalled()
    await wait(1)
    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith('job-1')
    expect(result.current.state?.stage).toBe('reading')
    await wait(9000)
    expect(read).toHaveBeenCalledTimes(4)
  })

  it('never asks while the page is hidden, and starts again when it is visible', async () => {
    const read = vi.fn(async () => state('reading'))
    renderHook(() => useJobPolling('job-1', read))
    await wait(3000)
    expect(read).toHaveBeenCalledTimes(1)
    act(() => setVisibility('hidden'))
    await wait(60_000)
    expect(read).toHaveBeenCalledTimes(1)
    act(() => setVisibility('visible'))
    await wait(3000)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('does not start while the page opens hidden', async () => {
    visibility = 'hidden'
    const read = vi.fn(async () => state('reading'))
    renderHook(() => useJobPolling('job-1', read))
    await wait(30_000)
    expect(read).not.toHaveBeenCalled()
  })

  it.each(['ready', 'unreadable', 'failed'] as const)('stops once the job has ended (%s)', async (stage) => {
    const read = vi.fn(async () => state(stage))
    const { result } = renderHook(() => useJobPolling('job-1', read))
    await wait(3000)
    expect(result.current.state?.stage).toBe(stage)
    await wait(30_000)
    expect(read).toHaveBeenCalledTimes(1)
    expect(jobEnded(stage)).toBe(true)
  })

  it('follows the stages until ready, then stops', async () => {
    const answers = [state('reading'), state('matching'), state('ready')]
    const read = vi.fn(async () => answers.shift() ?? state('ready'))
    const { result } = renderHook(() => useJobPolling('job-1', read))
    await wait(3000)
    expect(result.current.state?.stage).toBe('reading')
    await wait(3000)
    expect(result.current.state?.stage).toBe('matching')
    await wait(3000)
    expect(result.current.state?.stage).toBe('ready')
    await wait(30_000)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it.each([
    [401, 'session'],
    [404, 'notFound'],
  ] as const)('stops on a %i, and says why', async (status, problem) => {
    const read = vi.fn(async (): Promise<ApiScanJobState> => {
      throw new ApiError('No', status)
    })
    const { result } = renderHook(() => useJobPolling('job-1', read))
    await wait(3000)
    expect(result.current.problem).toBe(problem)
    await wait(30_000)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('says the connection is lost, keeps asking, and clears it once an answer comes', async () => {
    let fail = true
    const read = vi.fn(async () => {
      if (fail) throw new TypeError('Failed to fetch')
      return state('matching')
    })
    const { result } = renderHook(() => useJobPolling('job-1', read))
    await wait(3000)
    expect(result.current.problem).toBe('connection')
    fail = false
    await wait(3000)
    expect(result.current.problem).toBeNull()
    expect(result.current.state?.stage).toBe('matching')
  })

  it('stops asking when the card goes', async () => {
    const read = vi.fn(async () => state('reading'))
    const { unmount } = renderHook(() => useJobPolling('job-1', read))
    await wait(3000)
    unmount()
    await wait(30_000)
    expect(read).toHaveBeenCalledTimes(1)
  })
})
