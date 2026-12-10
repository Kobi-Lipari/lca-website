// @vitest-environment jsdom
// useEventConsole with the consoleOutbox switch on: a result entered with no
// connection, or against a failing server, stays on screen and waits on the
// device; it uploads when the connection returns; only a definite refusal
// takes it back, by name; an expired sign-in keeps it; a failed re-read after
// a good save is not a failed save; and a failed load opens the offline copy.
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  adminUpdateGameResult: vi.fn(),
  updateRegistration: vi.fn(),
  adminGetRatingReport: vi.fn(),
  adminCreatePairings: vi.fn(),
  adminGeneratePairings: vi.fn(),
  adminUpdateTournament: vi.fn(),
}))
vi.mock('@/lib/api', async () => {
  const { ApiError } = await import('@/lib/http')
  return { ...api, ApiError }
})
vi.mock('@/lib/features', () => ({ FEATURES: { consoleOutbox: true, tdConsole: true } }))

import { ApiError } from '@/lib/http'
import { resetConsoleOutbox } from '@/areas/workspace/consoleOutbox'
import { resetDeviceStore } from '@/areas/workspace/deviceStore'
import { useEventConsole } from '@/areas/workspace/useEventConsole'

const server = () => ({
  tournament: { id: 'e1', name: 'Fall Open', sections: [], rounds: 3, status: 'active' },
  roster: [{ registration_id: 'r1', member_id: 'm1', full_name: 'Ann', section: 'Open', checked_in_at: null, withdrawn_at: null, bye_rounds: [] }],
  games: [{ id: 'g1', tournament_id: 'e1', round: 1, board: 3, section: 'Open', white_member_id: 'm1', black_member_id: 'm2', result: '*' }],
  directors: [],
})
const net = () => new TypeError('Failed to fetch')

async function open() {
  const hook = renderHook(() => useEventConsole('e1'))
  await waitFor(() => expect(hook.result.current.data).not.toBeNull())
  return hook
}

beforeEach(() => {
  localStorage.clear()
  resetDeviceStore()
  resetConsoleOutbox()
  Object.values(api).forEach((f) => f.mockReset())
  api.adminGetTournamentManage.mockImplementation(async () => server())
  api.adminUpdateGameResult.mockResolvedValue({})
  api.updateRegistration.mockResolvedValue({})
})
afterEach(() => { vi.useRealTimers() })

describe('entering a result with the outbox on', () => {
  it('keeps a result on screen and on the device when the connection drops, and sends it when the connection returns', async () => {
    api.adminUpdateGameResult.mockRejectedValueOnce(net())
    const { result } = await open()
    let done: Promise<void>
    await act(async () => { done = result.current.setResult('g1', '1-0'); await new Promise((r) => setTimeout(r, 20)) })
    expect(result.current.data!.games[0].result).toBe('1-0')
    expect(result.current.error).toBeNull()
    expect(result.current.sync.device).toMatchObject({ pending: 1 })
    expect(JSON.parse(localStorage.getItem('lca.console.outbox')!)).toHaveLength(1)
    // The connection returns.
    await act(async () => { window.dispatchEvent(new Event('online')); await done })
    await waitFor(() => expect(result.current.sync.device).toMatchObject({ pending: 0 }))
    expect(api.adminUpdateGameResult).toHaveBeenLastCalledWith('e1', 'g1', '1-0')
    expect(result.current.error).toBeNull()
  })

  it('does not roll the screen back on a 500', async () => {
    api.adminUpdateGameResult.mockRejectedValue(new ApiError('boom', 500))
    const { result, unmount } = await open()
    void act(() => { void result.current.setResult('g1', '0-1') })
    await waitFor(() => expect(api.adminUpdateGameResult).toHaveBeenCalled())
    expect(result.current.data!.games[0].result).toBe('0-1')
    expect(result.current.error).toBeNull()
    expect(result.current.sync.device?.pending).toBe(1)
    unmount()
  })

  it('takes a refused result back and names it', async () => {
    api.adminUpdateGameResult.mockRejectedValue(new ApiError('That round is closed', 409))
    const { result } = await open()
    await act(async () => { await result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.error).toMatch(/Board 3, round 1's result was not saved: That round is closed/))
    expect(result.current.data!.games[0].result).toBe('*')
    expect(result.current.sync.device?.pending).toBe(0)
  })

  it('keeps everything and says to sign in again on a 401', async () => {
    api.adminUpdateGameResult.mockRejectedValue(new ApiError('Expired', 401))
    const { result } = await open()
    await act(async () => { await result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.sync.device).toMatchObject({ needsSignIn: true, pending: 1 }))
    expect(result.current.data!.games[0].result).toBe('1-0')
  })

  it('does not call a good save a failure when the re-read fails', async () => {
    const { result } = await open()
    api.adminGetTournamentManage.mockRejectedValue(net())
    await act(async () => { await result.current.setResult('g1', '1/2-1/2') })
    expect(api.adminUpdateGameResult).toHaveBeenCalledWith('e1', 'g1', '1/2-1/2')
    expect(result.current.error).toBeNull()
    expect(result.current.data!.games[0].result).toBe('1/2-1/2')
    expect(result.current.sync.device?.pending).toBe(0)
  })

  it('keeps a result across a restart and uploads it on the next open', async () => {
    api.adminUpdateGameResult.mockRejectedValue(net())
    const first = await open()
    void act(() => { void first.result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(api.adminUpdateGameResult).toHaveBeenCalled())
    first.unmount()
    resetConsoleOutbox()
    api.adminUpdateGameResult.mockReset()
    api.adminUpdateGameResult.mockResolvedValue({})
    const second = await open()
    await waitFor(() => expect(api.adminUpdateGameResult).toHaveBeenCalledWith('e1', 'g1', '1-0'))
    await waitFor(() => expect(second.result.current.sync.device?.pending).toBe(0))
  })
})

describe('checking players in with the outbox on', () => {
  it('queues each player on its own, so a drop part way leaves the rest waiting and the first done', async () => {
    api.adminGetTournamentManage.mockImplementation(async () => ({
      ...server(),
      roster: [
        { registration_id: 'r1', member_id: 'm1', full_name: 'Ann', section: 'Open', checked_in_at: null, withdrawn_at: null, bye_rounds: [] },
        { registration_id: 'r2', member_id: 'm2', full_name: 'Bo', section: 'Open', checked_in_at: null, withdrawn_at: null, bye_rounds: [] },
      ],
    }))
    api.updateRegistration.mockResolvedValueOnce({}).mockRejectedValue(net())
    const { result, unmount } = await open()
    void act(() => { void result.current.checkInMany(result.current.data!.roster) })
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledTimes(2))
    // The second is still waiting, so it still shows as here.
    expect(result.current.data!.roster.find((p) => p.registration_id === 'r2')!.checked_in_at).toBeTruthy()
    await waitFor(() => expect(result.current.sync.device?.pending).toBe(1))
    unmount()
  })
})

describe('loading with no connection', () => {
  it('opens the copy kept from the last good load, with its time', async () => {
    const first = await open()
    await waitFor(() => expect(localStorage.getItem('lca.console.copy.e1')).not.toBeNull())
    first.unmount()
    resetConsoleOutbox()
    api.adminGetTournamentManage.mockRejectedValue(net())
    const { result } = renderHook(() => useEventConsole('e1'))
    await waitFor(() => expect(result.current.data).not.toBeNull())
    expect(result.current.offlineCopyAt).toEqual(expect.any(String))
    expect(result.current.error).toBeNull()
  })

  it('says so when there is no copy', async () => {
    api.adminGetTournamentManage.mockRejectedValue(net())
    const { result } = renderHook(() => useEventConsole('e1'))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBeTruthy()
  })
})
