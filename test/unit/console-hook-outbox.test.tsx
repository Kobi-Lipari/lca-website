// @vitest-environment jsdom
// useEventConsole with the consoleOutbox switch on: a result entered with no
// connection, or against a failing server, stays on screen, marked waiting, and
// waits on the device; it uploads when the connection returns; a refusal or a
// conflict stays in the attention list and is never overwritten; an expired
// sign-in or changed access keeps everything; a failed re-read after a good
// save is said and is not a failed save; a failed load opens the signed-in
// user's own offline copy.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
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
const warm = vi.hoisted(() => vi.fn())
vi.mock('@/areas/workspace/printCopy', () => ({ warmPrintCopies: warm }))
vi.mock('@/lib/features', () => ({ FEATURES: { consoleOutbox: true, tdConsole: true } }))
// jsdom has no IndexedDB: the device's lasting places are stood in for by two maps, one per store.
const stores = vi.hoisted(() => ({ outbox: new Map<string, string>(), copy: new Map<string, string>() }))
vi.mock('@/areas/workspace/deviceStore', async (orig) => {
  const real = await orig<typeof import('@/areas/workspace/deviceStore')>()
  const backend = (data: Map<string, string>) => ({
    name: 'fake', persistent: true,
    list: async (prefix: string) => [...data].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })),
    put: async (k: string, v: string) => { data.set(k, v) },
    remove: async (k: string) => { data.delete(k) },
  })
  return { ...real, outboxStore: () => real.multiStore([backend(stores.outbox)]), copyStore: () => real.multiStore([backend(stores.copy)]) }
})

import { ApiError } from '@/lib/http'
import { resetConsoleOutbox } from '@/areas/workspace/consoleOutbox'
import { useEventConsole } from '@/areas/workspace/useEventConsole'

const server = () => ({
  tournament: { id: 'e1', name: 'Fall Open', sections: [], rounds: 3, status: 'active' },
  roster: [{ registration_id: 'r1', member_id: 'm1', full_name: 'Ann', section: 'Open', checked_in_at: null, withdrawn_at: null, bye_rounds: [] }],
  games: [{ id: 'g1', tournament_id: 'e1', round: 1, board: 3, section: 'Open', white_member_id: 'm1', black_member_id: 'm2', result: 'pending' }],
  directors: [],
})
const net = () => new TypeError('Failed to fetch')
const fromApi = (message: string, status: number, body?: unknown) => new ApiError(message, status, { fromApi: true, body })

async function open(user = 'u1') {
  const hook = renderHook(() => useEventConsole('e1', { userId: user, userName: 'Dana Helper' }))
  await waitFor(() => expect(hook.result.current.data).not.toBeNull())
  return hook
}

beforeEach(() => {
  stores.outbox.clear()
  stores.copy.clear()
  resetConsoleOutbox()
  Object.values(api).forEach((f) => f.mockReset())
  api.adminGetTournamentManage.mockImplementation(async () => server())
  api.adminUpdateGameResult.mockResolvedValue({})
  api.updateRegistration.mockResolvedValue({})
})

afterEach(cleanup)

describe('keeping what the print pages draw from', () => {
  it('asks for it after a good load, for the signed-in user', async () => {
    await open()
    expect(warm).toHaveBeenCalledWith('u1', 'e1')
  })
})

describe('entering a result with the outbox on', () => {
  it('keeps a result on screen, marked waiting, when the connection drops, and sends it with what the screen saw when it returns', async () => {
    api.adminUpdateGameResult.mockRejectedValueOnce(net())
    const { result } = await open()
    void act(() => { void result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.sync.device).toMatchObject({ pending: 1, phase: 'waiting' }))
    expect(result.current.data!.games[0].result).toBe('1-0')
    expect(result.current.waitingGames).toEqual(['g1'])
    expect(result.current.waitingNotes.g1).toMatch(/^entered by Dana Helper at \d{1,2}:\d{2} [AP]M, waiting to upload$/)
    expect(result.current.error).toBeNull()
    expect(result.current.sync.device?.retrySeconds).toBe(2)
    expect(result.current.sync.device?.unsaved).toBe(0)
    expect([...stores.outbox.keys()]).toEqual(['outbox:u1:e1:result:g1'])
    // The connection returns.
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(result.current.sync.device).toMatchObject({ pending: 0, phase: 'idle' }))
    expect(api.adminUpdateGameResult).toHaveBeenLastCalledWith('e1', 'g1', '1-0', expect.objectContaining({ expectedResult: 'pending', enteredAt: expect.any(String) }))
    expect(result.current.waitingGames).toEqual([])
    expect(result.current.savedGameId).toBe('g1')
    expect(result.current.error).toBeNull()
  })

  it('does not roll the screen back on a 500 and does not say Uploading while it waits to retry', async () => {
    api.adminUpdateGameResult.mockRejectedValue(fromApi('boom', 500))
    const { result, unmount } = await open()
    void act(() => { void result.current.setResult('g1', '0-1') })
    await waitFor(() => expect(result.current.sync.device?.phase).toBe('waiting'))
    expect(result.current.data!.games[0].result).toBe('0-1')
    expect(result.current.error).toBeNull()
    expect(result.current.savedGameId).toBeNull()
    unmount()
  })

  it('keeps a refusal in the attention list, takes the screen back to the server\'s copy, and lets the next save leave it there', async () => {
    api.adminUpdateGameResult.mockRejectedValue(fromApi('That round is closed', 422, { error: 'That round is closed' }))
    const { result } = await open()
    await act(async () => { await result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.attention).toHaveLength(1))
    expect(result.current.attention[0]).toMatchObject({ state: 'refused', message: 'That round is closed', label: "Board 3, round 1's result" })
    expect(result.current.data!.games[0].result).toBe('pending')
    expect(result.current.sync.device).toMatchObject({ pending: 0, attention: 1 })
    api.adminUpdateGameResult.mockResolvedValue({})
    await act(async () => { await result.current.setResult('g1', '0-1') })
    await waitFor(() => expect(result.current.sync.device?.pending).toBe(0))
    expect(result.current.attention).toEqual([])
  })

  it('keeps everything on a login page that answers 403 in its own shape', async () => {
    api.adminUpdateGameResult.mockRejectedValue(new ApiError('Request failed (403)', 403, { fromApi: false }))
    const { result, unmount } = await open()
    void act(() => { void result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.sync.device?.phase).toBe('waiting'))
    expect(result.current.attention).toEqual([])
    expect(result.current.sync.device?.pending).toBe(1)
    unmount()
  })

  it('keeps everything and says to sign in again on a 401, and that access may have changed on a 403', async () => {
    api.adminUpdateGameResult.mockRejectedValue(fromApi('Expired', 401))
    const { result } = await open()
    await act(async () => { await result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.sync.device).toMatchObject({ signIn: 'signin', pending: 1 }))
    expect(result.current.data!.games[0].result).toBe('1-0')
    api.adminUpdateGameResult.mockRejectedValue(fromApi('Not yours', 403))
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(result.current.sync.device).toMatchObject({ signIn: 'access', pending: 1 }))
  })

  it('holds a conflict for the director: nothing is overwritten, and Keep server is told to the server and settles it', async () => {
    api.adminUpdateGameResult.mockRejectedValueOnce(fromApi('different', 409, { error: 'different', current: { result: '1/2-1/2' } }))
    const { result } = await open()
    await act(async () => { await result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.attention).toHaveLength(1))
    expect(result.current.attention[0]).toMatchObject({ state: 'conflict', result: '1-0', serverResult: '1/2-1/2' })
    api.adminUpdateGameResult.mockClear()
    await act(async () => { await result.current.resolveConflict(result.current.attention[0].key, 'kept_server') })
    expect(api.adminUpdateGameResult).toHaveBeenCalledWith('e1', 'g1', '1/2-1/2', { expectedResult: '1/2-1/2', resolved: { choice: 'kept_server', mine: '1-0', theirs: '1/2-1/2' } })
    await waitFor(() => expect(result.current.attention).toEqual([]))
  })

  it('sends mine over a conflict, expecting what the server holds and carrying the choice', async () => {
    api.adminUpdateGameResult.mockRejectedValueOnce(fromApi('different', 409, { error: 'different', current: { result: '1/2-1/2' } }))
    const { result } = await open()
    await act(async () => { await result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.attention).toHaveLength(1))
    await act(async () => { await result.current.resolveConflict(result.current.attention[0].key, 'used_mine') })
    expect(api.adminUpdateGameResult).toHaveBeenLastCalledWith('e1', 'g1', '1-0', expect.objectContaining({ expectedResult: '1/2-1/2', resolved: { choice: 'used_mine', mine: '1-0', theirs: '1/2-1/2' } }))
    await waitFor(() => expect(result.current.attention).toEqual([]))
  })

  it('does not call a good save a failure when the re-read fails, and says the screen could not refresh', async () => {
    const { result } = await open()
    api.adminGetTournamentManage.mockRejectedValue(net())
    await act(async () => { await result.current.setResult('g1', '1/2-1/2') })
    expect(api.adminUpdateGameResult).toHaveBeenCalledWith('e1', 'g1', '1/2-1/2', expect.anything())
    expect(result.current.error).toBeNull()
    expect(result.current.data!.games[0].result).toBe('1/2-1/2')
    expect(result.current.sync.device?.pending).toBe(0)
    expect(result.current.refreshFailedAt).toEqual(expect.any(String))
  })

  it('keeps a result across a restart and uploads it on the next open', async () => {
    api.adminUpdateGameResult.mockRejectedValue(net())
    const first = await open()
    void act(() => { void first.result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(first.result.current.sync.device?.phase).toBe('waiting'))
    first.unmount()
    resetConsoleOutbox()
    api.adminUpdateGameResult.mockReset()
    api.adminUpdateGameResult.mockResolvedValue({})
    const second = await open()
    await waitFor(() => expect(api.adminUpdateGameResult).toHaveBeenCalledWith('e1', 'g1', '1-0', expect.anything()))
    await waitFor(() => expect(second.result.current.sync.device?.pending).toBe(0))
  })

  it('never uploads another user\'s changes, and shows none of them', async () => {
    api.adminUpdateGameResult.mockRejectedValue(net())
    const first = await open('u1')
    void act(() => { void first.result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(first.result.current.sync.device?.pending).toBe(1))
    first.unmount()
    resetConsoleOutbox()
    api.adminUpdateGameResult.mockReset()
    api.adminUpdateGameResult.mockResolvedValue({})
    const other = await open('u2')
    expect(other.result.current.sync.device?.pending).toBe(0)
    expect(other.result.current.data!.games[0].result).toBe('pending')
    expect(api.adminUpdateGameResult).not.toHaveBeenCalled()
    expect([...stores.outbox.keys()]).toEqual(['outbox:u1:e1:result:g1'])
  })

  it('warns on leaving while anything of this user\'s waits, for any event', async () => {
    api.adminUpdateGameResult.mockRejectedValue(net())
    const { result, unmount } = await open()
    const quiet = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(quiet)
    expect(quiet.defaultPrevented).toBe(false)
    void act(() => { void result.current.setResult('g1', '1-0') })
    await waitFor(() => expect(result.current.sync.device?.pending).toBe(1))
    const loud = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(loud)
    expect(loud.defaultPrevented).toBe(true)
    unmount()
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
    expect(result.current.data!.roster.find((p) => p.registration_id === 'r2')!.checked_in_at).toBeTruthy()
    await waitFor(() => expect(result.current.sync.device?.pending).toBe(1))
    unmount()
  })
})

describe('loading with no connection', () => {
  it('opens the copy kept from the last good load, with its time, and keeps what waits', async () => {
    const first = await open()
    await waitFor(() => expect(stores.copy.size).toBe(1))
    first.unmount()
    resetConsoleOutbox()
    api.adminGetTournamentManage.mockRejectedValue(net())
    const { result } = renderHook(() => useEventConsole('e1', { userId: 'u1' }))
    await waitFor(() => expect(result.current.data).not.toBeNull())
    expect(result.current.offlineCopyAt).toEqual(expect.any(String))
    expect(result.current.error).toBeNull()
  })

  it('opens the copy, and says to sign in again, when the load meets an expired sign-in', async () => {
    const first = await open()
    await waitFor(() => expect(stores.copy.size).toBe(1))
    first.unmount()
    resetConsoleOutbox()
    api.adminGetTournamentManage.mockRejectedValue(fromApi('Expired', 401))
    const { result } = renderHook(() => useEventConsole('e1', { userId: 'u1' }))
    await waitFor(() => expect(result.current.data).not.toBeNull())
    expect(result.current.offlineCopyAt).toEqual(expect.any(String))
    expect(result.current.sync.device?.signIn).toBe('signin')
  })

  it('does not open another user\'s copy', async () => {
    const first = await open('u1')
    await waitFor(() => expect(stores.copy.size).toBe(1))
    first.unmount()
    resetConsoleOutbox()
    api.adminGetTournamentManage.mockRejectedValue(net())
    const { result } = renderHook(() => useEventConsole('e1', { userId: 'u2' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBeTruthy()
  })

  it('does not open a copy for an event that is gone', async () => {
    const first = await open()
    await waitFor(() => expect(stores.copy.size).toBe(1))
    first.unmount()
    resetConsoleOutbox()
    api.adminGetTournamentManage.mockRejectedValue(fromApi('Not found', 404))
    const { result } = renderHook(() => useEventConsole('e1', { userId: 'u1' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toBeNull()
  })

  it('says so when there is no copy', async () => {
    api.adminGetTournamentManage.mockRejectedValue(net())
    const { result } = renderHook(() => useEventConsole('e1', { userId: 'u1' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBeTruthy()
  })
})

describe('the event file', () => {
  const closed = () => ({ ...server(), games: [{ ...server().games[0], result: '1-0' }] })
  let clicks: string[]
  beforeEach(() => {
    clicks = []
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicks.push(this.download) })
  })

  it('is made, kept on the device and downloaded once when a round closes, and not again on the next visit', async () => {
    api.adminGetTournamentManage.mockImplementation(async () => closed())
    const first = await open()
    await waitFor(() => expect(first.result.current.keptFile).toMatchObject({ round: 1 }))
    expect(clicks).toHaveLength(1)
    expect(clicks[0]).toMatch(/^fall-open-\d{12}-event-file\.json$/)
    expect([...stores.copy.keys()].some((k) => k.startsWith('eventfile|u1|e1'))).toBe(true)
    first.unmount()
    resetConsoleOutbox()
    const second = await open()
    await waitFor(() => expect(second.result.current.keptFile).toMatchObject({ round: 1 }))
    expect(clicks).toHaveLength(1)
  })

  it('is not made while a result is missing', async () => {
    const { result } = await open()
    expect(result.current.keptFile).toBeNull()
    expect(clicks).toEqual([])
  })

  it('downloads on a press of the button, with what waits inside, and the standings alone', async () => {
    api.adminUpdateGameResult.mockRejectedValue(net())
    const { result, unmount } = await open()
    void act(() => { void result.current.setResult('g1', '0-1') })
    await waitFor(() => expect(result.current.sync.device?.pending).toBe(1))
    act(() => { result.current.downloadEventFile(); result.current.downloadStandings() })
    expect(clicks[0]).toMatch(/event-file\.json$/)
    expect(clicks[1]).toBe('fall-open-standings.csv')
    unmount()
  })
})
