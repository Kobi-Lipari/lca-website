// @vitest-environment jsdom
//
// Find your board and Your game (WS07 criterion 2): three typed letters
// highlight the matching row with nothing written beside the box; a signed-in
// player paired in the current round gets "Your game" pinned; a viewer signed
// out, not entered or not paired gets Find your board first on phones.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { PairingsView } from '@/areas/live/pages/LivePairingsPage'
import { LIVE_FIXTURE } from './fixtures/liveFixture'

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn() })
afterEach(cleanup)

function view(memberId: string | null, registrations: unknown[] = []) {
  const auth = { member: memberId ? { id: memberId } : null, registrations } as unknown as AuthContextValue
  return render(
    <MemoryRouter initialEntries={['/tournaments/t1/pairings']}>
      <AuthContext.Provider value={auth}>
        <PairingsView tournamentId="t1" data={LIVE_FIXTURE} checkedAt={Date.now()} onRefresh={() => {}} night={{ on: true, toggle: () => {} }} />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

describe('when the round starts', () => {
  afterEach(() => { vi.useRealTimers() })
  const row = LIVE_FIXTURE.schedule.find((r) => r.round === LIVE_FIXTURE.tournament.currentRound)!
  const words = () => screen.getAllByRole('status').map((el) => el.textContent).join(' ')

  it('gives only the time on the day itself, and names the day when it is another one', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${row.date}T18:00:00Z`))
    view(null)
    expect(words()).toMatch(/First move at \d/)
    cleanup()
    vi.setSystemTime(new Date(Date.parse(`${row.date}T18:00:00Z`) - 86_400_000))
    view(null)
    expect(words()).toMatch(/First move on \w{3}, \w{3} \d+ at \d/)
  })
})

describe('type to find', () => {
  it('highlights the matching row after three letters, scrolls to it, and writes nothing beside the box', () => {
    const { container } = view(null)
    const box = screen.getByLabelText('Find your board')
    fireEvent.change(box, { target: { value: 'dre' } })
    const hits = container.querySelectorAll('tr[data-match="true"]')
    expect(hits.length).toBe(1)
    expect(hits[0].textContent).toContain('Drew Example')
    expect(hits[0].querySelector('mark')?.textContent).toBe('Dre')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
    const wrap = screen.getByTestId('find-your-board')
    expect(wrap.textContent).not.toMatch(/match|found|result/i)
    expect(wrap.querySelector('[role="status"]')).toBeNull()
  })

  it('opens a collapsed section that holds the match', () => {
    view(null)
    fireEvent.click(screen.getByRole('button', { name: /^U1200 \d+ games?$/ }))
    expect(screen.getByRole('button', { name: /^U1200 \d+ games?$/ }).getAttribute('aria-expanded')).toBe('false')
    fireEvent.change(screen.getByLabelText('Find your board'), { target: { value: 'emery' } })
    expect(screen.getByRole('button', { name: /^U1200 \d+ games?$/ }).getAttribute('aria-expanded')).toBe('true')
  })

  it('moves to the next match on Enter', () => {
    const { container } = view(null)
    const box = screen.getByLabelText('Find your board')
    fireEvent.change(box, { target: { value: 'sample' } })
    expect(container.querySelectorAll('tr[data-match="true"]').length).toBeGreaterThan(1)
    const spy = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>
    const before = spy.mock.calls.length
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(spy.mock.calls.length).toBeGreaterThan(before)
  })
})

describe('who sees what first', () => {
  it('pins "Your game" for a signed-in player paired in the current round, and the tab reads My board', () => {
    view('p2')
    const card = screen.getByTestId('my-board-card')
    expect(within(card).getByText('Your game')).toBeTruthy()
    expect(card.textContent).toContain('You have White')
    expect(card.textContent).toContain('Casey Sample (1600)')
    expect(card.textContent).toContain('Boards 1 to 20, main hall')
    expect(card.textContent).toContain('1:30 PM')
    expect(screen.getByRole('button', { name: 'My board' })).toBeTruthy()
    expect(screen.queryByText(/Playing today\?/)).toBeNull()
  })

  it('gives a signed-out viewer Find your board first, with the log in line', () => {
    view(null)
    expect(screen.queryByTestId('my-board-card')).toBeNull()
    expect(screen.getByRole('button', { name: 'Find your board' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(/Playing today\?/).textContent).toContain('your own board is pinned here')
  })

  it('gives a signed-in player who is not paired this round Find your board', () => {
    view('p-unpaired')
    expect(screen.queryByTestId('my-board-card')).toBeNull()
    expect(screen.getByLabelText('Find your board')).toBeTruthy()
  })

  it('shows a guardian My players for the children entered here', () => {
    view('parent', [{ tournament_id: 't1', member_id: 'p5', is_child_entry: 1, player_name: 'Emery Sample', withdrawn_at: null }])
    const strip = screen.getByTestId('my-players')
    expect(strip.textContent).toContain('Emery Sample')
    expect(strip.textContent).toContain('Board 1')
  })
})
