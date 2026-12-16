// @vitest-environment jsdom
// The print pages with consoleOutbox on: what they load is kept on the device, and a failed load opens that copy
// with the time it was taken, so a loaded console prints with no connection. The console's warm-up keeps both
// answers (the print kit's live answer and today's page answer) for the signed-in user, at most once a minute,
// and never keeps the viewer's own registration.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ newLive: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, consoleOutbox: true, get newLive() { return flags.newLive } } }
})
const api = vi.hoisted(() => ({ getTournament: vi.fn(), getLive: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), getTournament: api.getTournament }))
vi.mock('@/areas/live/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/live/api')>()), getLive: api.getLive }))
const held = vi.hoisted(() => new Map<string, string>())
vi.mock('@/areas/workspace/deviceStore', async (orig) => {
  const real = await orig<typeof import('@/areas/workspace/deviceStore')>()
  const backend = {
    name: 'fake', persistent: true,
    list: async (prefix: string) => [...held].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })),
    put: async (k: string, v: string) => { held.set(k, v) },
    remove: async (k: string) => { held.delete(k) },
  }
  return { ...real, copyStore: () => real.multiStore([backend]) }
})

const { TournamentPrintPage } = await import('@/pages/TournamentPrintPage')
const { loadPrintCopy, savePrintCopy, warmPrintCopies, resetPrintWarmups } = await import('@/areas/workspace/printCopy')

const TOURNAMENT = { id: 'e1', name: 'Fixture Fall Open', date: '2026-10-24', rounds: 3, status: 'active', is_visible: 1, time_control: 'G/90+30', sections: [{ name: 'Open' }] }
const PAGE = {
  tournament: TOURNAMENT, roster: [], standings: [], prizes: [], myRegistration: { id: 'mine' },
  pairings: [{ id: 'g1', tournament_id: 'e1', round: 1, board: 1, section: 'Open', result: 'pending', white_member_id: 'a', white_name: 'Avery Fixture', black_member_id: 'b', black_name: 'Blake Sample' }],
}

function show() {
  return render(
    <MemoryRouter initialEntries={['/tournaments/e1/print']}>
      <Routes><Route path="/tournaments/:id/print" element={<TournamentPrintPage />} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => { held.clear(); resetPrintWarmups(); Object.values(api).forEach((f) => f.mockReset()); flags.newLive = false })
afterEach(cleanup)

describe('today\'s print page', () => {
  it('keeps what it loads, without the viewer\'s own registration, and opens it again with no connection', async () => {
    api.getTournament.mockResolvedValueOnce(PAGE)
    const first = show()
    await screen.findByText(/Avery Fixture/)
    await waitFor(() => expect(held.size).toBe(1))
    expect(JSON.parse([...held.values()][0]).data.myRegistration).toBeUndefined()
    first.unmount()
    api.getTournament.mockRejectedValue(new TypeError('Failed to fetch'))
    show()
    await screen.findByText(/Avery Fixture/)
    expect(screen.getByRole('status').textContent).toMatch(/^Offline copy from /)
  })

  it('says the load failed when there is no copy', async () => {
    api.getTournament.mockRejectedValue(new TypeError('Failed to fetch'))
    show()
    await screen.findByText(/Failed to fetch/)
  })
})

describe('keeping the print pages\' answers from the console', () => {
  it('fetches and keeps both answers for the user, at most once a minute', async () => {
    api.getLive.mockResolvedValue({ kind: 'changed', data: { tournament: TOURNAMENT, games: [], sections: [] }, etag: 'x' })
    api.getTournament.mockResolvedValue(PAGE)
    await warmPrintCopies('u1', 'e1', 1_000_000)
    await warmPrintCopies('u1', 'e1', 1_030_000)
    expect(api.getLive).toHaveBeenCalledTimes(1)
    expect((await loadPrintCopy('live', 'u1', 'e1'))?.data).toMatchObject({ tournament: { name: 'Fixture Fall Open' } })
    expect(((await loadPrintCopy('public', 'u1', 'e1'))?.data as { myRegistration?: unknown }).myRegistration).toBeUndefined()
    expect(await loadPrintCopy('live', 'u2', 'e1')).toBeNull()
    await warmPrintCopies('u1', 'e1', 1_070_000)
    expect(api.getLive).toHaveBeenCalledTimes(2)
  })

  it('keeps the older copy when a fetch fails', async () => {
    await savePrintCopy('live', 'u1', 'e1', { old: true })
    api.getLive.mockRejectedValue(new TypeError('Failed to fetch'))
    api.getTournament.mockRejectedValue(new TypeError('Failed to fetch'))
    await warmPrintCopies('u1', 'e1')
    expect((await loadPrintCopy('live', 'u1', 'e1'))?.data).toEqual({ old: true })
  })
})

describe('the print kit\'s live answer', () => {
  it('opens the copy kept on the device when the first poll fails, with the time, and not for a missing event', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { useLivePoll } = await import('@/hooks/useLivePoll')
    const { ApiError } = await import('@/lib/http')
    await savePrintCopy('live', 'u1', 'e1', { tournament: TOURNAMENT, games: [], sections: [] }, new Date(Date.UTC(2026, 9, 24, 19, 41)))
    api.getLive.mockRejectedValue(new TypeError('Failed to fetch'))
    const { result } = renderHook(() => useLivePoll('e1', 600_000, { userId: 'u1' }))
    await waitFor(() => expect(result.current.copyAt).toBe('2026-10-24T19:41:00.000Z'))
    expect(result.current.data?.tournament.name).toBe('Fixture Fall Open')
    expect(result.current.error).toBeNull()
    const gone = renderHook(() => useLivePoll('e2', 600_000, { userId: 'u1' }))
    api.getLive.mockRejectedValue(new ApiError('Not found', 404))
    await waitFor(() => expect(gone.result.current.loading).toBe(false))
    expect(gone.result.current.copyAt).toBeNull()
  })
})
