// @vitest-environment jsdom
//
// Fixes to the standings page, the print kit and the Download menu (WS07):
// blank rounds not played yet, one rule for who manages the event, the Print
// Round N set button printing the set, Find a player opening the section of
// the match, and the controls kept off paper.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIVE_FIXTURE } from './fixtures/liveFixture'
import type { LiveResponse, LiveStanding } from '@/areas/live/api'

const poll = vi.hoisted(() => ({ data: null as unknown }))
const auth = vi.hoisted(() => ({ role: 'member', directedTournamentIds: [] as string[], member: { id: 'm1' } as { id: string } | null }))
const manages = vi.hoisted(() => ({ answer: false, asked: [] as string[] }))
vi.mock('@/hooks/useLivePoll', () => ({
  useLivePoll: () => ({ data: poll.data, checkedAt: Date.now(), loading: false, error: null, refresh: () => {} }),
}))
vi.mock('@/lib/scopeStylesheets', () => ({ loadScopeStylesheet: () => Promise.resolve(), scopeStylesheetPending: () => null }))
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => auth }))
vi.mock('@/areas/clubs/useManagesEvent', () => ({
  useManagesEvent: (ask: boolean, id?: string) => {
    if (ask && id) manages.asked.push(id)
    return ask ? { asking: false, manages: manages.answer } : { asking: false, manages: false }
  },
}))

beforeEach(() => {
  auth.role = 'member'
  auth.directedTournamentIds = []
  auth.member = { id: 'm1' }
  manages.answer = false
  manages.asked = []
})
afterEach(cleanup)

const standing = (id: string, name: string, section: string, place: number, score: number): LiveStanding => ({
  member_id: id, full_name: name, section, rating: 1500, score, wins: 0, draws: 0, losses: 0, place, placeLabel: String(place),
  tiebreaks: { modifiedMedian: 0, solkoff: 0, cumulative: 0, oppCumulative: 0, blacks: 0 },
})

describe('the model: rounds not played yet are blank', () => {
  it('leaves a round after the section\'s last game blank, and keeps U for a played round with no game', async () => {
    const { lastGameRound, tableCell, crosstableCsv } = await import('@/areas/live/standingsModel')
    const games = LIVE_FIXTURE.games
    expect(lastGameRound(games, 'Open')).toBe(2)
    expect(lastGameRound(games, 'Nowhere')).toBe(0)
    const numbers = new Map([['p1', 1]])
    expect(tableCell(undefined, 'p1', numbers, 3, 2)).toBeNull()
    expect(tableCell(undefined, 'p1', numbers, 2, 2)?.code).toBe('U')
    const rows = [standing('p1', 'Avery Sample', 'Open', 1, 1.5), standing('p9', 'Late Entry', 'Open', 2, 0)]
    const lines = crosstableCsv(rows, games, 'Open', 3).split('\n')
    expect(lines[0]).toContain('Round 3')
    // Round 3 is blank for both players; a player with no game in round 1 or 2 reads U.
    expect(lines[1].split(',').slice(5, 8)).toEqual(['W', 'B', ''])
    expect(lines[2].split(',').slice(5, 8)).toEqual(['U', 'U', ''])
  })
})

describe('who manages the event', () => {
  it('lets an admin and an assigned director through at once, asks for a club rep, and refuses anyone else', async () => {
    const { managesWithoutAsking } = await import('@/hooks/useManagesLiveEvent')
    expect(managesWithoutAsking('lca_admin', 't1', [])).toBe(true)
    expect(managesWithoutAsking('member', 't1', ['t1'])).toBe(true)
    expect(managesWithoutAsking('member', 't1', ['t2'])).toBeNull()
    expect(managesWithoutAsking('guest', 't1', [])).toBe(false)
    expect(managesWithoutAsking(null as never, 't1', [])).toBe(false)
    expect(managesWithoutAsking('club_rep', 't1', [])).toBeNull()
  })
})

async function printKit(search: string, features = true) {
  const { FEATURES } = await import('@/lib/features')
  const { TournamentPrintPage } = await import('@/pages/TournamentPrintPage')
  const before = FEATURES.newLive
  FEATURES.newLive = features
  const view = render(
    <MemoryRouter initialEntries={[`/tournaments/t1/print${search}`]}>
      <Routes><Route path="/tournaments/:id/print" element={<TournamentPrintPage />} /></Routes>
    </MemoryRouter>,
  )
  return { view, restore: () => { FEATURES.newLive = before } }
}

describe('the print kit', () => {
  it('prints the set: ?what=set draws the poster and both pairings sheets', async () => {
    poll.data = LIVE_FIXTURE
    const { view, restore } = await printKit('?what=set&round=2')
    try {
      await screen.findByText('Scan to find your board')
      const sheets = [...view.container.querySelectorAll('[data-sheet]')].map((n) => n.getAttribute('data-sheet'))
      expect(sheets[0]).toBe('Pairings and results on your phone')
      expect(sheets.filter((s) => s?.startsWith('Pairings · Round 2')).length).toBeGreaterThanOrEqual(3)
    } finally { restore() }
  })

  it('prints once the set is on the page after Print Round N set, not before', async () => {
    poll.data = LIVE_FIXTURE
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const { restore } = await printKit('?what=board&round=2')
    try {
      fireEvent.click(await screen.findByRole('button', { name: /Print Round 2 set/ }))
      await screen.findByText('Scan to find your board')
      await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
      // On the set already, the button prints at once.
      fireEvent.click(screen.getByRole('button', { name: /Print Round 2 set/ }))
      expect(print).toHaveBeenCalledTimes(2)
    } finally { restore(); print.mockRestore() }
  })

  it('keeps the final report and the checklist from anyone who does not manage the event', async () => {
    poll.data = LIVE_FIXTURE
    const asPlayer = await printKit('?what=final')
    try {
      await screen.findByRole('button', { name: 'Download' })
      expect(asPlayer.view.container.querySelector('[data-sheet^="Final report"]')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Download' }))
      expect(screen.queryByRole('button', { name: 'Final report' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Rating report checklist' })).toBeNull()
    } finally { asPlayer.restore() }
  })

  it('shows them to an admin, and to a club rep only when the server says the event is theirs', async () => {
    poll.data = LIVE_FIXTURE
    auth.role = 'lca_admin'
    const admin = await printKit('?what=final')
    try {
      await waitFor(() => expect(admin.view.container.querySelector('[data-sheet^="Final report"]')).not.toBeNull())
    } finally { admin.restore(); cleanup() }

    auth.role = 'club_rep'
    manages.answer = false
    const other = await printKit('?what=final')
    try {
      await screen.findByRole('button', { name: 'Download' })
      expect(manages.asked).toContain('t1')
      expect(other.view.container.querySelector('[data-sheet^="Final report"]')).toBeNull()
    } finally { other.restore(); cleanup() }

    manages.answer = true
    const own = await printKit('?what=final')
    try {
      await waitFor(() => expect(own.view.container.querySelector('[data-sheet^="Final report"]')).not.toBeNull())
    } finally { own.restore() }
  })

  it('writes a bye on the alphabetical sheet in the standings\' words', async () => {
    poll.data = LIVE_FIXTURE
    const { view, restore } = await printKit('?what=alpha&round=2')
    try {
      await screen.findByText('B · pairing bye, 1 point')
      expect(screen.getByText('H · requested bye, ½ point')).toBeTruthy()
      expect(view.container.textContent).not.toMatch(/\bBye\b/)
    } finally { restore() }
  })

  it('leaves later rounds of the wall chart blank rather than U', async () => {
    poll.data = { ...LIVE_FIXTURE, standings: [standing('p1', 'Avery Sample', 'Open', 1, 1.5)] }
    const { view, restore } = await printKit('?what=wall&section=Open')
    try {
      await screen.findByText('Round 3')
      const row = [...view.container.querySelectorAll('tbody tr')].find((r) => r.textContent?.includes('Avery Sample'))!
      const cells = [...row.querySelectorAll('td')].map((c) => c.textContent)
      expect(cells[cells.length - 2]).toBe('')
    } finally { restore() }
  })
})

describe('the standings page', () => {
  const data = (): LiveResponse => ({
    ...LIVE_FIXTURE,
    standings: [
      standing('p1', 'Avery Sample', 'Open', 1, 1.5),
      standing('p3', 'Casey Sample', 'Open', 2, 0.5),
      standing('p5', 'Emery Sample', 'U1200', 1, 0),
    ],
  })

  async function standings() {
    const { TournamentStandingsPage } = await import('@/pages/TournamentStandingsPage')
    return render(
      <MemoryRouter initialEntries={['/tournaments/t1/standings']}>
        <Routes><Route path="/tournaments/:id/standings" element={<TournamentStandingsPage />} /></Routes>
      </MemoryRouter>,
    )
  }

  it('opens the section of a player found in another section', async () => {
    poll.data = data()
    await standings()
    const open = await screen.findByRole('button', { name: /^Open/ })
    expect(open.getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(screen.getByLabelText('Find a player'), { target: { value: 'Emery' } })
    await waitFor(() => expect(screen.getByRole('button', { name: /^U1200/ }).getAttribute('aria-pressed')).toBe('true'))
    expect(screen.getByTestId('found-player').textContent).toContain('Emery Sample')
    expect(document.querySelector('[data-highlight="true"]')).not.toBeNull()
  })

  it('keeps the find box and the column chooser off paper, and the chooser to the widths the table narrows at', async () => {
    poll.data = data()
    const { container } = await standings()
    const find = (await screen.findByLabelText('Find a player')).closest('label')!
    expect(find.className).toContain('print:hidden')
    const chooser = container.querySelector('[aria-label="Columns to show"]')!
    expect(chooser.className).toContain('lg:hidden')
    expect(chooser.className).not.toContain('sm:hidden')
    expect(chooser.className).toContain('print:hidden')
  })
})
