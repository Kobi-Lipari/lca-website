// @vitest-environment jsdom
//
// Pairings and standings as a scoreboard (switch scoreboard, look and feel
// review change 13): the reader's own board or place first, a typed name
// finding anyone, the tables with their rows lit, the views in the address,
// the names drawn as the server sent them, the live pages in the site's own
// look, and the page as it was with the switch off.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiStanding, ApiTournamentDetail, ApiTournamentPairing } from '@/lib/api'
import { allIn, findPeople, outcomeFor, peopleOf, roundBegan, toGame, viewOf } from '@/areas/live/scoreboardModel'
import { LIVE_FIXTURE } from './fixtures/liveFixture'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get scoreboard() { return flags.on } } }
})
const api = vi.hoisted(() => ({ getTournament: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/lib/scopeStylesheets', () => ({ loadScopeStylesheet: () => Promise.resolve(), scopeStylesheetPending: () => null, scopeFacesPending: () => null }))

const { TournamentPairingsPage } = await import('@/pages/TournamentPairingsPage')
const { LivePageFrame, NightToggle } = await import('@/areas/live/components/LivePageFrame')
const { PairingsView } = await import('@/areas/live/pages/LivePairingsPage')

beforeEach(() => {
  flags.on = true
  Element.prototype.scrollIntoView = vi.fn()
  vi.useFakeTimers({ toFake: ['Date'] })
  // Saturday, November 7, 2026, 2:00 PM Central: round 2 began at 1:30 PM.
  vi.setSystemTime(new Date('2026-11-07T20:00:00Z'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const game = (round: number, board: number, section: string, white: string | null, black: string | null, result = 'pending'): ApiTournamentPairing => ({
  id: `g${round}-${section}-${board}`, tournament_id: 't1', round, board, section, result,
  white_member_id: white, black_member_id: black, white_name: white ? NAMES[white] : undefined, black_name: black ? NAMES[black] : undefined,
  white_rating: white ? 1500 : null, black_rating: black ? 1400 : null,
})
// Entrants under 18 come from the server as a first name and a last initial; the page draws what it is given.
const NAMES: Record<string, string> = { a: 'Avery Sample', b: 'Blair Example', c: 'Casey S.', d: 'Drew Example', e: 'Emery Sample', f: 'Finley E.' }
const GAMES = [
  game(1, 1, 'Open', 'a', 'b', '1-0'), game(1, 2, 'Open', 'c', 'd', '1/2-1/2'),
  game(1, 1, 'Reserve', 'e', 'f', '0-1 F'),
  game(2, 1, 'Open', 'c', 'a'), game(2, 2, 'Open', 'b', 'd', '0-1'),
  game(2, 1, 'Reserve', 'f', null, 'bye'), game(2, 2, 'Reserve', 'e', null, 'bye-half'),
]
const standing = (id: string, section: string, place: number, placeLabel: string, score: number): ApiStanding => ({
  member_id: id, full_name: NAMES[id], section, rating: 1500, score, wins: 1, draws: 1, losses: 0, place, placeLabel,
  tiebreaks: { modifiedMedian: 1.5, solkoff: 2, cumulative: 2.5, oppCumulative: 3, blacks: 1 },
})
const STANDINGS = [
  standing('a', 'Open', 1, '1', 1), standing('d', 'Open', 1, '1-2', 1.5), standing('c', 'Open', 3, '3', 0.5), standing('b', 'Open', 4, '4', 0),
  standing('f', 'Reserve', 1, '1', 2), standing('e', 'Reserve', 2, '2', 0.5),
]
const event = (over: Record<string, unknown> = {}) => ({
  id: 't1', name: 'Sample Winter Open', location: 'Kenner, LA', date: '2026-11-07', end_date: null, rounds: 3, status: 'active', is_visible: 1,
  sections: [{ name: 'Open' }, { name: 'Reserve' }],
  round_schedule: [{ round: 1, date: '2026-11-07', time: '09:00' }, { round: 2, date: '2026-11-07', time: '13:30' }], ...over,
}) as unknown as ApiTournamentDetail

function Address() {
  const { pathname, search } = useLocation()
  return <output data-testid="address">{pathname}{search}</output>
}

async function draw({ path = '/tournaments/t1/pairings', memberId = null as string | null, children = [] as string[], over = {} } = {}) {
  api.getTournament.mockResolvedValue({ tournament: event(over), roster: [], pairings: GAMES, standings: STANDINGS, prizes: [] })
  const registrations = children.map((id) => ({ id: `r-${id}`, tournament_id: 't1', member_id: id, player_name: NAMES[id], is_child_entry: 1, withdrawn_at: null }))
  const value = { user: memberId ? { id: memberId } : null, member: memberId ? { id: memberId } : null, registrations, role: 'member' } as unknown as AuthContextValue
  const view = render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/tournaments/:id/pairings" element={<><TournamentPairingsPage /><Address /></>} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 1, name: /Round|tandings|Crosstable|results/ })
  return view
}
const cards = () => [...document.querySelectorAll('[data-slot="board-card"], [data-slot="place-card"]')].map((c) => c.textContent)
const litRows = () => [...document.querySelectorAll('tr[data-own="true"]')]

describe('the model', () => {
  it('opens on the standings once an event is over, on the pairings until then, and on what the address asks', () => {
    expect([viewOf(null, false), viewOf(null, true), viewOf('crosstable', true), viewOf('nonsense', false)]).toEqual(['pairings', 'standings', 'crosstable', 'pairings'])
  })

  it('finds people by any word of the name, from two letters', () => {
    const people = peopleOf(STANDINGS, GAMES.map(toGame))
    expect(people).toHaveLength(6)
    expect(findPeople(people, 'e')).toEqual([])
    expect(findPeople(people, 'sam').map((p) => p.name)).toEqual(['Avery Sample', 'Emery Sample'])
    expect(findPeople(people, 'zzz')).toEqual([])
  })

  it('says how a game went for each side', () => {
    const g = GAMES.map(toGame)
    expect([outcomeFor(g[0], 'a'), outcomeFor(g[0], 'b'), outcomeFor(g[1], 'c'), outcomeFor(g[2], 'f'), outcomeFor(g[3], 'a'), outcomeFor(g[6], 'e')])
      .toEqual(['Won', 'Lost', 'Drew', 'Won by forfeit', '', 'Half-point bye'])
  })

  it('reads a round\'s start as Louisiana time, and a round as all in only with every result', () => {
    const slot = { date: '2026-11-07', time: '13:30' }
    expect(roundBegan(slot, Date.UTC(2026, 10, 7, 19, 29))).toBe(false)
    expect(roundBegan(slot, Date.UTC(2026, 10, 7, 19, 30))).toBe(true)
    expect(roundBegan(undefined, Date.now())).toBe(false)
    const g = GAMES.map(toGame)
    expect(allIn(g.filter((x) => x.round === 1))).toBe(true)
    expect(allIn(g.filter((x) => x.round === 2))).toBe(false)
  })
})

describe('where do I sit', () => {
  it('shows a signed-in player their board without typing, and lights their row', async () => {
    await draw({ memberId: 'a' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Round 2 pairings')
    expect(cards()).toEqual(['Board1 You have BlackAgainst Casey S. (1500)Playing now · Open'])
    expect(litRows()).toHaveLength(1)
    expect(litRows()[0].textContent).toContain('Avery Sample')
  })

  it('shows a parent each child\'s board by name', async () => {
    await draw({ memberId: 'parent', children: ['d', 'e'] })
    expect(cards()[0]).toBe('Board2 Drew Example has BlackAgainst Blair Example (1500)Won · Open')
    expect(cards()[1]).toBe('Points½Emery Sample has a bye this roundHalf-point bye · Reserve')
  })

  it('shows no card to a visitor until a name is typed, then the player it finds, in any section', async () => {
    await draw()
    expect(cards()).toEqual([])
    fireEvent.change(screen.getByLabelText('Find your name'), { target: { value: 'finley' } })
    expect(cards()).toEqual(['Points1Finley E. has a bye this roundFull-point bye · Reserve'])
    expect(screen.getAllByRole('status').map((s) => s.textContent)).toContain('1 player found')
    expect(litRows()).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Find your name'), { target: { value: 'nobody' } })
    expect(cards()).toEqual([])
    expect(screen.getAllByRole('status').map((s) => s.textContent).join()).toContain('No player here by that name')
  })
})

describe('the tables', () => {
  it('draws Bd, White, Result, Black, a chip for each result and Playing for a game under way', async () => {
    await draw()
    const table = screen.getByRole('table', { name: 'Open pairings, by board' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Bd', 'White', 'Result', 'Black'])
    expect([...table.querySelectorAll('[data-slot="result-chip"]')].map((c) => c.textContent)).toEqual(['Playing', '0-1'])
    for (const head of within(table).getAllByRole('columnheader')) expect(head.className).toContain('sticky')
  })

  it('leaves a game with no result blank before the round begins', async () => {
    vi.setSystemTime(new Date('2026-11-07T18:00:00Z'))
    await draw()
    const table = screen.getByRole('table', { name: 'Open pairings, by board' })
    expect([...table.querySelectorAll('[data-slot="result-chip"]')].map((c) => c.textContent)).toEqual(['0-1'])
    expect(within(table).getByText('No result yet').className).toContain('sr-only')
  })

  it('goes to an earlier round and one section through the address', async () => {
    await draw()
    fireEvent.click(screen.getByRole('button', { name: 'Round 1' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Round 1 results')
    fireEvent.click(screen.getByRole('button', { name: /^Reserve/ }))
    expect(screen.getByTestId('address').textContent).toBe('/tournaments/t1/pairings?round=1&section=Reserve')
    expect(screen.getAllByRole('table')).toHaveLength(1)
  })

  it('keeps the server\'s order and places in the standings, scores with ½, and the reader\'s place first', async () => {
    await draw({ path: '/tournaments/t1/pairings?view=standings', memberId: 'd' })
    expect(cards()).toEqual(['Place1-2You have 1½ points4 players in Open1 won, 1 drawn, 0 lost'])
    const rows = within(screen.getByRole('table', { name: 'Open standings' })).getAllByRole('rowheader')
    expect(rows.map((r) => r.firstChild?.textContent)).toEqual(['Avery Sample', 'Drew Example', 'Casey S.', 'Blair Example'])
    expect(document.body.textContent).not.toMatch(/\d\.5/)
    // On a phone the tiebreaks come under the name when asked for.
    expect(rows[0].textContent).not.toContain('Solk')
    fireEvent.click(screen.getByRole('button', { name: 'Show tiebreaks' }))
    expect(rows[0].textContent).toContain('MM 1½ · Solk 2 · Cum 2½ · OppC 3')
  })

  it('opens a finished event on its final standings, and the crosstable is one press away', async () => {
    await draw({ over: { status: 'completed' } })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Final standings')
    fireEvent.click(screen.getByRole('button', { name: 'Crosstable' }))
    expect(screen.getByTestId('address').textContent).toContain('view=crosstable')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Crosstable')
  })

  it('draws every name as the server sent it', async () => {
    await draw()
    expect(document.body.textContent).toContain('Casey S.')
    expect(document.body.textContent).toContain('Finley E.')
  })
})

describe('the live pages', () => {
  const frame = (forceLive = false) => render(
    <LivePageFrame forceLive={forceLive}>{(night) => <NightToggle on={night.on} onToggle={night.toggle} />}</LivePageFrame>,
  )

  it('take the site\'s own look with no Night button, and the hall screen keeps its dark one', () => {
    frame()
    expect(screen.getByTestId('live-frame').getAttribute('data-theme')).toBe('')
    expect(screen.queryByRole('button', { name: 'Night' })).toBeNull()
    cleanup()
    frame(true)
    expect(screen.getByTestId('live-frame').getAttribute('data-theme')).toBe('live')
  })

  it('keep their Night look and button with the switch off', () => {
    flags.on = false
    frame()
    expect(screen.getByTestId('live-frame').getAttribute('data-theme')).toBe('live')
    expect(screen.getByRole('button', { name: 'Night' })).toBeTruthy()
  })

  it('draw the same table on the live pairings page, the reader\'s row lit', () => {
    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ member: { id: 'p2' }, registrations: [] } as unknown as AuthContextValue}>
          <PairingsView tournamentId="t1" data={LIVE_FIXTURE} checkedAt={Date.now()} onRefresh={() => {}} night={{ on: false, toggle: () => {} }} />
        </AuthContext.Provider>
      </MemoryRouter>,
    )
    expect(within(screen.getByRole('table', { name: 'Open pairings, by board' })).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Bd', 'White', 'Result', 'Black'])
    expect(litRows().map((r) => r.getAttribute('data-game-id'))).toEqual(['g3'])
  })
})

describe('the switch off', () => {
  it('draws the page as it was', async () => {
    flags.on = false
    api.getTournament.mockResolvedValue({ tournament: event(), roster: [], pairings: GAMES, standings: STANDINGS, prizes: [] })
    render(
      <MemoryRouter initialEntries={['/tournaments/t1/pairings']}>
        <Routes><Route path="/tournaments/:id/pairings" element={<TournamentPairingsPage />} /></Routes>
      </MemoryRouter>,
    )
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Pairings & results')
    expect(screen.queryByLabelText('Find your name')).toBeNull()
  })
})

describe('the sources', () => {
  it('hold no em or en dash', () => {
    for (const f of ['components/Scoreboard.tsx', 'components/BoardTable.tsx', 'components/PlaceTable.tsx', 'components/WhereYouSit.tsx', 'scoreboardModel.ts']) {
      expect(readFileSync(join(__dirname, '../../src/areas/live', f), 'utf8'), f).not.toMatch(/[–—]/)
    }
  })
})

describe('points from a bye', () => {
  it('are named on the place card, since a bye is no win or draw', async () => {
    const { PlaceCard } = await import('@/areas/live/components/WhereYouSit')
    render(<ul><PlaceCard standing={{ ...standing('z', 'Open', 1, '1', 2), wins: 1, draws: 0, losses: 0 }} who={null} of={4} /></ul>)
    expect(screen.getByText('1 won, 0 drawn, 0 lost. Byes: 1 point')).toBeTruthy()
  })
})
