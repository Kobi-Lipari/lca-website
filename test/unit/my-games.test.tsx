// @vitest-environment jsdom
//
// My games (WS15 part 6, Scan-O): a card for each tournament with a slot
// for each round of the player's section, dashed with Scan it where no
// sheet was scanned; the games outside tournaments in a group of their own
// below the cards, with the board, opponent, result in words, weekday date
// and state; a List view grouped by month; the filter chips with counts and
// the search; and for a guardian the Everyone and per-child chips with
// "Sharing Lena's games: not allowed yet · Allow" (criterion 19). Also the
// page's states (Loading, Failure, Empty, the Limit and Offline) with the
// games API mocked, and the More menu's Delete dialog in the spec's words.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MyGamesResponse, ScannedGameSummary } from '@domain/contracts'
import { MyGamesView } from '@/areas/scanner/components/MyGamesView'

const flags = { scanner2: true }
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})

const api = vi.hoisted(() => ({
  getMyGames: vi.fn(),
  setChildGameSharing: vi.fn(),
  deleteGame: vi.fn(),
  getGame: vi.fn(),
  patchGame: vi.fn(),
}))
vi.mock('@/areas/scanner/gamesApi', () => api)

const { MyGamesPage } = await import('@/pages/MyGamesPage')

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  try {
    window.localStorage.clear()
  } catch {
    // nothing kept
  }
})

const FEN = 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4'

function game(id: string, over: Partial<ScannedGameSummary> = {}): ScannedGameSummary {
  return {
    id, memberId: 'm-self', state: 'checked', flagsOpen: 0, whiteName: 'Avery Fontenot', blackName: 'Jordan Broussard',
    whiteRating: null, blackRating: null, eventName: 'Fixture Fall Open', section: 'Open', round: 2, board: 4,
    playedOn: '2026-10-24', result: '1-0', finalFen: FEN, moveCount: 4, tournamentGameId: null, linked: false, shared: false,
    photoKept: false, photoAvailable: true, photoDeletesOn: '2026-11-23', createdAt: '2026-10-24 19:40:00',
    ...over,
  }
}

function answer(over: Partial<MyGamesResponse> = {}): MyGamesResponse {
  return {
    scansPerDay: 20,
    scansLeftToday: 17,
    profiles: [
      { memberId: 'm-self', name: 'Avery', self: true, junior: false, sharingAllowed: true },
      { memberId: 'm-child', name: 'Lena', self: false, junior: true, sharingAllowed: false },
    ],
    tournaments: [
      {
        tournamentId: 't-open', name: 'Fixture Fall Open', startDate: '2026-10-24', endDate: '2026-10-25', memberId: 'm-self', section: 'Open',
        rounds: 4, roundsScanned: 2,
        slots: [
          { round: 1, tournamentGameId: 'tg-1', board: 7, colour: 'black', opponentName: 'Sam Thibodeaux', result: '1/2-1/2', gameId: 'g-1' },
          { round: 2, tournamentGameId: 'tg-2', board: 4, colour: 'white', opponentName: 'Jordan Broussard', result: '1-0', gameId: 'g-2' },
          { round: 3, tournamentGameId: 'tg-3', board: 5, colour: 'black', opponentName: 'Riley Hebert', result: '0-1', gameId: null },
          { round: 4, tournamentGameId: null, board: null, colour: null, opponentName: null, result: null, gameId: null },
        ],
        games: [
          game('g-1', { round: 1, board: 7, tournamentGameId: 'tg-1', linked: true, shared: true, whiteName: 'Sam Thibodeaux', blackName: 'Avery Fontenot', result: '1/2-1/2' }),
          game('g-2', { tournamentGameId: 'tg-2', state: 'to_check', flagsOpen: 1, finalFen: null }),
        ],
      },
    ],
    otherGames: [
      game('g-club', { eventName: 'Fixture Chess Club night', round: null, board: null, playedOn: '2026-10-08', blackName: 'Casey Landreneau' }),
      game('g-kid', { memberId: 'm-child', eventName: null, round: null, board: null, playedOn: '2026-09-20', whiteName: 'Morgan Guidry', blackName: 'Lena Fontenot', result: '0-1', state: 'reading', flagsOpen: null, finalFen: null }),
    ],
    ...over,
  }
}

function view(data = answer(), props: Partial<Parameters<typeof MyGamesView>[0]> = {}) {
  return render(
    <MemoryRouter>
      <MyGamesView data={data} {...props} />
    </MemoryRouter>,
  )
}

const slots = () => [...document.querySelectorAll<HTMLElement>('[data-slot="event-card"] li[data-round]')]

describe('the cards', () => {
  it('draws a card for each tournament with its dates, its count and a slot for each round', () => {
    view()
    const card = document.querySelector<HTMLElement>('[data-slot="event-card"]')!
    expect(within(card).getByRole('heading', { level: 3 }).textContent).toBe('Fixture Fall Open · Open')
    expect(card.textContent).toContain('Sat, Oct 24 to Sun, Oct 25 · 2 of 4 rounds scanned')
    expect(slots().map((s) => s.dataset.round)).toEqual(['1', '2', '3', '4'])
    expect(slots()[0]!.textContent).toContain('Round 1 · Board 7 · vs Sam Thibodeaux · drew')
    expect(slots()[0]!.textContent).toContain('On the crosstable · anyone with the link')
    expect(slots()[1]!.textContent).toContain('Draft · 1 to check')
    expect(within(slots()[0]!).getByRole('img', { name: /Final position/ })).toBeTruthy()
  })

  it('draws a round with no sheet as a dashed slot with Scan it, filed under its tournament game', () => {
    view()
    const empty = slots()[2]!.querySelector<HTMLElement>('[data-slot="empty-slot"]')!
    expect(empty.textContent).toContain('Round 3 · no sheet scanned')
    expect(empty.className).toContain('border-dashed')
    expect(within(empty).getByRole('link', { name: 'Scan it: Round 3' }).getAttribute('href')).toBe('/scanner?gameId=tg-3')
    expect(slots()[3]!.textContent).toContain('Round 4 · not paired')
    expect(within(slots()[3]!).queryByRole('link')).toBeNull()
  })

  it('closes Scan a sheet and every Scan it at the day’s limit, in words', () => {
    view(answer({ scansLeftToday: 0 }))
    expect((screen.getByRole('button', { name: 'Scan a sheet' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText("You've used all 20 scans for today. Reviewing and saving games already read still works.")).toBeTruthy()
    expect(slots()[2]!.querySelector('a')).toBeNull()
    expect(slots()[2]!.querySelector('[aria-disabled="true"]')!.textContent).toContain('Scan it')
  })

  it('puts the games outside tournaments in their own group below the cards, by the event named on them', () => {
    view()
    const others = document.querySelector<HTMLElement>('[data-slot="other-games"]')!
    const card = document.querySelector('[data-slot="event-card"]')!
    expect(card.compareDocumentPosition(others) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(others).getByRole('heading', { level: 2, name: 'Games outside tournaments' })).toBeTruthy()
    expect([...others.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Fixture Chess Club night', 'No event named'])
    const club = others.querySelector<HTMLElement>('[data-game="g-club"]')!
    expect(club.textContent).toContain('vs Casey Landreneau · won')
    expect(club.textContent).toContain('Thu, Oct 8')
    expect(club.textContent).toContain('Checked')
    expect(within(club).getByRole('img', { name: /Final position/ })).toBeTruthy()
    const kid = others.querySelector<HTMLElement>('[data-game="g-kid"]')!
    expect(kid.textContent).toContain('vs Morgan Guidry · won')
    expect(kid.textContent).toContain("Lena's game · Sun, Sep 20")
    expect(kid.textContent).toMatch(/Reading · started \d{1,2}:\d{2} (AM|PM)/)
  })

  it('shows the head: the day’s count, Print the notation kit and the empty state', () => {
    view()
    expect(screen.getByText('17 of 20 scans left today · resets at midnight')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Scan a sheet' }).getAttribute('href')).toBe('/scanner')
    expect(screen.getByRole('link', { name: 'Print the notation kit' }).getAttribute('href')).toBe('/scanner/kit')
    cleanup()
    view(answer({ tournaments: [], otherGames: [] }))
    expect(screen.getByText('No games yet. Scan a scoresheet after your next game')).toBeTruthy()
  })
})

describe('filters, search and the list', () => {
  it('counts each filter, and a filter shows only the games it matches', () => {
    view()
    const chip = (name: RegExp) => screen.getByRole('button', { name })
    expect(chip(/^All/).textContent).toContain('4')
    expect(chip(/^Needs a check/).textContent).toContain('1')
    expect(chip(/^Checked/).textContent).toContain('2')
    expect(chip(/^Shared/).textContent).toContain('1')
    expect(chip(/^On the crosstable/).textContent).toContain('1')
    fireEvent.click(chip(/^Needs a check/))
    expect(slots().map((s) => s.dataset.round)).toEqual(['2'])
    expect(document.querySelector('[data-slot="other-games"]')).toBeNull()
  })

  it('searches by opponent or event', () => {
    view()
    fireEvent.change(screen.getByLabelText('Search your games'), { target: { value: 'landre' } })
    expect(document.querySelector('[data-slot="event-card"]')).toBeNull()
    expect(document.querySelectorAll('[data-slot="other-games"] [data-game]')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Search your games'), { target: { value: 'zzz' } })
    expect(screen.getByText('No games match. Clear the search, or choose All.')).toBeTruthy()
  })

  it('List draws dated rows grouped by month, newest first', () => {
    view()
    fireEvent.click(screen.getByRole('button', { name: 'List' }))
    const list = document.querySelector<HTMLElement>('[data-slot="list-view"]')!
    expect([...list.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['October 2026', 'September 2026'])
    const rows = [...list.querySelectorAll<HTMLElement>('tbody tr')].map((r) => r.dataset.game)
    expect(rows).toEqual(['g-1', 'g-2', 'g-club', 'g-kid'])
    expect(list.querySelector('tbody tr th')!.textContent).toBe('Sat, Oct 24')
  })
})

describe("a guardian's view", () => {
  it('gives the Everyone and per-child chips, and each child’s sharing line with Allow', () => {
    const onSetSharing = vi.fn()
    view(answer(), { onSetSharing })
    const whose = screen.getByRole('group', { name: 'Whose games' })
    expect(within(whose).getAllByRole('button').map((b) => b.textContent)).toEqual(['Everyone', 'You', 'Lena'])
    expect(screen.getByText("Sharing Lena's games: not allowed yet")).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: "Allow sharing Lena's games" }))
    expect(onSetSharing).toHaveBeenCalledWith('m-child', true)
    fireEvent.click(within(whose).getByRole('button', { name: 'Lena' }))
    expect(document.querySelector('[data-slot="event-card"]')).toBeNull()
    expect([...document.querySelectorAll<HTMLElement>('[data-slot="other-games"] [data-game]')].map((g) => g.dataset.game)).toEqual(['g-kid'])
  })

  it('gives a person with no children no chips', () => {
    view(answer({ profiles: [{ memberId: 'm-self', name: 'Avery', self: true, junior: false, sharingAllowed: true }] }))
    expect(screen.queryByRole('group', { name: 'Whose games' })).toBeNull()
  })
})

describe('the More menu', () => {
  it('opens with its actions and asks before deleting, in the spec’s words', async () => {
    const onDeleted = vi.fn()
    api.deleteGame.mockResolvedValue({ removed: true, id: 'g-club' })
    view(answer(), { onDeleted })
    const club = document.querySelector<HTMLElement>('[data-game="g-club"]')!
    const more = within(club).getByRole('button', { name: /^More/ })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(more)
    expect(more.getAttribute('aria-expanded')).toBe('true')
    const menu = club.querySelector<HTMLElement>('[data-slot="game-actions-menu"]')!
    expect([...menu.querySelectorAll('a, button')].map((c) => c.textContent)).toEqual([
      'Review', 'Share', 'Download PGN', 'Who can see it', 'Link it from the crosstable', 'Delete',
    ])
    expect(within(menu).getByRole('link', { name: 'Review' }).getAttribute('href')).toBe('/dashboard/games/g-club')
    fireEvent.click(within(menu).getByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Delete this game?' })).toBeTruthy()
    expect(dialog.textContent).toContain('The moves and the photo are removed at once. A game on a crosstable is taken off it first.')
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Delete the game' }))
    })
    expect(api.deleteGame).toHaveBeenCalledWith('g-club')
    expect(onDeleted).toHaveBeenCalledWith('g-club')
  })

  it('closes sharing and export on a draft, and offers Take it off the crosstable on a linked game', () => {
    view()
    const draft = slots()[1]!
    fireEvent.click(within(draft).getByRole('button', { name: /^More/ }))
    const menu = draft.querySelector<HTMLElement>('[data-slot="game-actions-menu"]')!
    expect(menu.textContent).toContain('Resolve 1 flagged move first')
    expect((within(menu).getByRole('button', { name: 'Share' }) as HTMLButtonElement).disabled).toBe(true)
    expect((within(menu).getByRole('button', { name: 'Download PGN' }) as HTMLButtonElement).disabled).toBe(true)
    const linked = slots()[0]!
    fireEvent.click(within(linked).getByRole('button', { name: /^More/ }))
    expect(within(linked).getByRole('button', { name: 'Take it off the crosstable' })).toBeTruthy()
  })
})

describe('the page', () => {
  beforeEach(() => {
    flags.scanner2 = true
  })

  function page() {
    return render(
      <MemoryRouter initialEntries={['/dashboard/games']}>
        <MyGamesPage />
      </MemoryRouter>,
    )
  }

  it('says it is loading, then draws the answer with its privacy line', async () => {
    api.getMyGames.mockResolvedValue(answer())
    page()
    expect(screen.getByText('Loading your games…')).toBeTruthy()
    expect(await screen.findByText('17 of 20 scans left today · resets at midnight')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'My games' })).toBeTruthy()
    expect(screen.getByText('The games you’ve scanned. Only you can see this list.')).toBeTruthy()
  })

  it('says it failed, with Try again', async () => {
    api.getMyGames.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(answer())
    page()
    expect(await screen.findByText("Couldn't load your games")).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText('17 of 20 scans left today · resets at midnight')).toBeTruthy())
  })

  it('shows the games it kept, with their time, while offline', async () => {
    api.getMyGames.mockResolvedValueOnce(answer())
    page()
    await screen.findByText('17 of 20 scans left today · resets at midnight')
    cleanup()
    const online = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    api.getMyGames.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    page()
    expect(await screen.findByText(/You're offline\. Showing your games as of \d{1,2}:\d{2} (AM|PM)\./)).toBeTruthy()
    online.mockRestore()
  })

  it('a junior’s own list says only they and their parents can see it', async () => {
    api.getMyGames.mockResolvedValue(answer({ profiles: [{ memberId: 'm-self', name: 'Lena', self: true, junior: true, sharingAllowed: false }] }))
    page()
    expect(await screen.findByText('The games you’ve scanned. Only you and your parents can see this list.')).toBeTruthy()
  })

  it('a guardian’s Allow sends the OK and loads the games again', async () => {
    api.getMyGames.mockResolvedValue(answer())
    api.setChildGameSharing.mockResolvedValue({ memberId: 'm-child', allowed: true, allowedAt: '2026-10-24 20:00:00', sharesStopped: 0, linksRemoved: 0 })
    page()
    fireEvent.click(await screen.findByRole('button', { name: "Allow sharing Lena's games" }))
    await waitFor(() => expect(api.setChildGameSharing).toHaveBeenCalledWith('m-child', true))
    await waitFor(() => expect(api.getMyGames).toHaveBeenCalledTimes(2))
  })
})
