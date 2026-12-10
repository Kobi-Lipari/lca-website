// @vitest-environment jsdom
//
// /g/:slug (WS15 part 5): a game shared with Anyone with the link opens
// read only, with the board in piece images, the moves, Play through, Open
// in lichess and Download PGN, and never the photo (criterion 12). The page
// asks not to be indexed while it is drawn and carries no structured data;
// a link turned off (404) says so in words, and so does the page with
// scanner2 off. The games API is mocked.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/http'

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

const api = vi.hoisted(() => ({ getSharedGame: vi.fn() }))
vi.mock('@/areas/scanner/gamesApi', () => api)

const { SharedGamePage } = await import('@/pages/SharedGamePage')

const PGN = '[Event "Fixture Fall Open"]\n[White "Avery Fontenot"]\n[Black "Jordan Broussard"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'

const SHARED = {
  whiteName: 'Avery Fontenot',
  blackName: 'Jordan Broussard',
  eventName: 'Fixture Fall Open',
  section: 'Open',
  round: 4,
  board: 6,
  playedOn: '2026-10-24',
  result: '1-0' as const,
  pgn: PGN,
  finalFen: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4',
  moveCount: 4,
}

beforeEach(() => {
  flags.scanner2 = true
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

async function open(slug = 'AbCdEfGhIjKlMnOp') {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[`/g/${slug}`]}>
        <Routes>
          <Route path="/g/:slug" element={<SharedGamePage />} />
        </Routes>
      </MemoryRouter>,
    )
  })
}

describe('a shared game', () => {
  it('opens read only: the board in piece images, the moves, Play through, lichess and the PGN, and no photo', async () => {
    api.getSharedGame.mockResolvedValue(SHARED)
    await open()
    expect(api.getSharedGame).toHaveBeenCalledWith('AbCdEfGhIjKlMnOp')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Avery Fontenot vs Jordan Broussard')
    expect(screen.getByText('Fixture Fall Open · Open · Round 4 · Board 6 · Sat, Oct 24')).toBeTruthy()
    const board = screen.getByRole('img', { name: /^Board after move 4, White: Qxf7#, Queen takes on f7, checkmate$/ })
    expect(board.querySelectorAll('img[data-piece]').length).toBe(31)
    expect(board.textContent).toBe('')
    expect(screen.getByRole('heading', { name: 'Play through' })).toBeTruthy()
    const moves = screen.getByRole('table')
    expect(within(moves).getAllByRole('row')).toHaveLength(5)
    expect(screen.getByRole('link', { name: /Open in lichess/ }).getAttribute('href')).toBe('https://lichess.org/analysis/pgn/e4_e5_Bc4_Nc6_Qh5_Nf6_Qxf7%23')
    expect(screen.getByRole('button', { name: /Download PGN/ })).toBeTruthy()
    // Never the photo: no picture on the page but the pieces.
    expect([...document.querySelectorAll('img')].every((img) => img.hasAttribute('data-piece'))).toBe(true)
    expect(document.body.textContent).not.toMatch(/photo/i)
  })

  it('plays the game through from the start with First and Forward', async () => {
    api.getSharedGame.mockResolvedValue(SHARED)
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'First' }))
    expect(screen.getByRole('img', { name: 'Starting position, Avery Fontenot vs Jordan Broussard' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Forward' }))
    expect(screen.getByRole('img', { name: 'Board after move 1, White: e4, Pawn to e4' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^3… Nf6/ }))
    expect(screen.getByRole('button', { name: /^3… Nf6/ }).getAttribute('aria-current')).toBe('step')
  })

  it('asks not to be indexed while drawn, carries no structured data, and takes the tag away when it goes', async () => {
    api.getSharedGame.mockResolvedValue(SHARED)
    await open()
    expect(document.head.querySelector('meta[name="robots"]')!.getAttribute('content')).toBe('noindex, nofollow')
    expect(document.querySelector('script[type="application/ld+json"]')).toBeNull()
    cleanup()
    expect(document.head.querySelector('meta[name="robots"][data-shared-game]')).toBeNull()
  })

  it('says in words when the link is off (404)', async () => {
    api.getSharedGame.mockRejectedValue(new ApiError('Not found', 404))
    await open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This game isn’t shared any more')
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('offers Try again when the game could not be loaded', async () => {
    api.getSharedGame.mockRejectedValueOnce(new ApiError('Request failed (500)', 500)).mockResolvedValueOnce(SHARED)
    await open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe("Couldn't load this game")
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Avery Fontenot vs Jordan Broussard')
  })

  it('with scanner2 off, asks for nothing and says the link does not open', async () => {
    flags.scanner2 = false
    await open()
    expect(api.getSharedGame).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This game isn’t shared any more')
  })
})
