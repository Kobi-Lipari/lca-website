// @vitest-environment jsdom
//
// Fixes to the pairings page found in review (WS07): a bye on the pinned card,
// A to Z with a row for each player, find across every section, the pairings
// kept on screen under the find box on phones and on paper, the countdown read
// in Louisiana time, the poll asking nothing from a hidden tab or after a 404,
// and the status line announcing only a real change.
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { PairingsView } from '@/areas/live/pages/LivePairingsPage'
import { LiveStatus } from '@/areas/live/components/LiveStatus'
import { minutesUntil, playerRows } from '@/areas/live/components/pairingsModel'
import { ApiError } from '@/lib/http'
import { LIVE_FIXTURE } from './fixtures/liveFixture'

const getLive = vi.hoisted(() => vi.fn())
vi.mock('@/areas/live/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/live/api')>()), getLive }))

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); getLive.mockReset() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

function view(memberId: string | null, path = '/tournaments/t1/pairings') {
  const auth = { member: memberId ? { id: memberId } : null, registrations: [] } as unknown as AuthContextValue
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={auth}>
        <PairingsView tournamentId="t1" data={LIVE_FIXTURE} checkedAt={Date.now()} onRefresh={() => {}} night={{ on: true, toggle: () => {} }} />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

describe('a bye on the pinned card', () => {
  it('says the bye in words and shows no colour, opponent or result', () => {
    view('p1')
    const card = screen.getByTestId('my-board-card')
    expect(card.textContent).toContain('B · pairing bye, 1 point')
    expect(card.textContent).not.toMatch(/You have|Opponent|No result yet/)
  })

  it('says a requested bye with its half point', () => {
    view('p4')
    expect(screen.getByTestId('my-board-card').textContent).toContain('H · requested bye, ½ point')
  })
})

describe('A to Z', () => {
  it('lists each player once for each game, the player who has Black among them', () => {
    const rows = playerRows(LIVE_FIXTURE.games.filter((g) => g.round === 2 && g.section === 'Open'))
    expect(rows.map((r) => r.name)).toEqual(['Avery Sample', 'Blair Example', 'Casey Sample', 'Drew Example'])
    expect(rows.find((r) => r.name === 'Casey Sample')?.color).toBe('black')
    expect(rows.find((r) => r.name === 'Avery Sample')?.color).toBeNull()
  })

  it('draws a row for the player who has Black under their own name', () => {
    const { container } = view(null, '/tournaments/t1/pairings?order=name')
    const open = screen.getByRole('region', { name: 'Open pairings' })
    const names = Array.from(open.querySelectorAll('tbody tr')).map((r) => r.querySelector('td')?.textContent ?? '')
    expect(names[0]).toContain('Avery Sample')
    expect(names.some((n) => n.startsWith('Casey Sample'))).toBe(true)
    expect(container.querySelector('caption')?.textContent).toContain('alphabetical')
  })
})

describe('find across every section', () => {
  it('finds a player outside the chosen section', () => {
    const { container } = view(null, '/tournaments/t1/pairings?section=Open')
    fireEvent.change(screen.getByLabelText('Find your board'), { target: { value: 'emery' } })
    expect(container.querySelectorAll('tr[data-match="true"]').length).toBe(1)
    expect(screen.getByRole('region', { name: 'U1200 pairings' })).toBeTruthy()
  })
})

describe('phones and paper', () => {
  it('brings the pairings up under the find box when something is typed, and prints both panes', () => {
    view(null)
    const find = screen.getByTestId('find-your-board')
    const boardPane = find.closest('div.space-y-4') as HTMLElement
    const pairingsPane = screen.getByRole('group', { name: 'Order' }).parentElement as HTMLElement
    expect(pairingsPane.className).toContain('hidden')
    fireEvent.change(screen.getByLabelText('Find your board'), { target: { value: 'dre' } })
    expect(pairingsPane.className).not.toContain('hidden')
    expect(pairingsPane.className).toContain('print:block')
    expect(boardPane.className).toContain('print:block')
  })
})

describe('the countdown', () => {
  it('reads a round time as Louisiana time, whatever the device zone', () => {
    // 1:30 PM Central on 2026-11-07 (daylight time ended 2026-11-01, so UTC-6) is 19:30 UTC.
    const at = Date.UTC(2026, 10, 7, 19, 0, 0)
    expect(minutesUntil('2026-11-07', '13:30', at)).toBe(30)
    expect(minutesUntil('2026-11-07', '13:30', Date.UTC(2026, 10, 7, 20, 0, 0))).toBeNull()
  })
})

describe('the poll', () => {
  const answer = { kind: 'changed', data: LIVE_FIXTURE, etag: '"v1"' }

  async function load() {
    const { useLivePoll } = await import('@/hooks/useLivePoll')
    return useLivePoll
  }

  it('asks for nothing while the tab is hidden, and asks once it is seen', async () => {
    getLive.mockResolvedValue(answer)
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const useLivePoll = await load()
    renderHook(() => useLivePoll('t1'))
    expect(getLive).not.toHaveBeenCalled()
    vis.mockReturnValue('visible')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    await waitFor(() => expect(getLive).toHaveBeenCalledTimes(1))
  })

  it('stops asking after the event is not found', async () => {
    vi.useFakeTimers()
    getLive.mockRejectedValue(new ApiError('Tournament not found', 404))
    const useLivePoll = await load()
    const { result } = renderHook(() => useLivePoll('t1', 1000))
    await act(async () => { await vi.advanceTimersByTimeAsync(50) })
    expect(result.current.error).toBe('missing')
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(getLive).toHaveBeenCalledTimes(1)
  })
})

describe('the status line', () => {
  it('announces nothing on the clock and one note when the version changes', () => {
    const { rerender } = render(<LiveStatus checkedAt={Date.now()} onRefresh={() => {}} version="a" />)
    const note = () => screen.getByRole('status').textContent
    expect(note()).toBe('')
    rerender(<LiveStatus checkedAt={Date.now()} onRefresh={() => {}} version="a" />)
    expect(note()).toBe('')
    rerender(<LiveStatus checkedAt={Date.now()} onRefresh={() => {}} version="b" />)
    expect(note()).toMatch(/^Pairings and results updated at /)
  })
})
