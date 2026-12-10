// @vitest-environment jsdom
//
// /dashboard/games/:id (WS15 parts 3 to 5) with the games API mocked and the
// decoder run at once on the main thread: the draft is worked out in the
// browser from its saved reading, and the saved fixes replayed onto it, so
// a fix made on one device shows on another (criterion 10); each fix goes
// to the draft as it is made, with the moves left to check; once none is
// left the game record (a PGN that replays as legal moves) goes too and the
// finish card opens; offline, the fixes wait in this browser; Done with
// Keep this game unticked removes it (criterion 28); and the states in
// words: reading (with Check again), couldn't read, not found and couldn't
// load.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScannedGameDetail } from '@domain/contracts'
import { replayPgn } from '@domain/scanner/pgn'
import { PENDING_FIXES_KEY } from '@/areas/scanner/offlineQueue'
import { ApiError } from '@/lib/http'
import { smudgedMate, syncDecode } from './helpers/scanReview'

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

vi.mock('@/lib/scanner/decodeInBackground', () => ({ decodeInBackground: (...args: Parameters<typeof syncDecode>) => syncDecode(...args) }))

const api = vi.hoisted(() => ({
  getGame: vi.fn(),
  patchGame: vi.fn(),
  getGamePhotoUrl: vi.fn(),
  getMyGames: vi.fn(),
  getMyTournamentGames: vi.fn(),
  deleteGame: vi.fn(),
}))
vi.mock('@/areas/scanner/gamesApi', () => api)

const { GameReviewPage } = await import('@/pages/GameReviewPage')

function draft(over: Partial<ScannedGameDetail> = {}): ScannedGameDetail {
  return {
    id: 'g-1', memberId: 'm-self', state: 'to_check', flagsOpen: null,
    whiteName: 'Avery Fontenot', blackName: 'Jordan Broussard', whiteRating: null, blackRating: null,
    eventName: 'Fixture Fall Open', section: 'Open', round: 4, board: 6, playedOn: '2026-10-24', result: '1-0',
    finalFen: null, moveCount: null, tournamentGameId: null, linked: false, shared: false,
    photoKept: false, photoAvailable: true, photoDeletesOn: '2026-11-23', createdAt: '2026-10-24 19:40:00',
    jobId: 'job-1', pages: 1, stage: 'ready', reading: [smudgedMate()], notes: [], fixes: null, pgn: null, shareSlug: null,
    linkedAt: null, hiddenByOpponent: false, junior: false, sharingAllowed: true, sheetResult: '1-0',
    suggestedMemberId: null, suggestedGameId: null,
    ...over,
  }
}

let server: ScannedGameDetail

beforeEach(() => {
  flags.scanner2 = true
  server = draft()
  api.getGame.mockImplementation(async () => server)
  api.patchGame.mockImplementation(async (_id: string, body: Record<string, unknown>) => {
    if (body.keepInMyGames === false) return { removed: true, id: 'g-1' }
    server = { ...server, flagsOpen: (body.flagsOpen as number) ?? server.flagsOpen, fixes: (body.fixes as unknown[]) ?? server.fixes, pgn: (body.pgn as string) ?? server.pgn, state: body.pgn ? 'checked' : server.state }
    return { game: server }
  })
  api.getGamePhotoUrl.mockResolvedValue('blob:fixture/page-1')
  api.getMyGames.mockResolvedValue({ scansPerDay: 20, scansLeftToday: 20, profiles: [{ memberId: 'm-self', name: 'Avery', self: true, junior: false, sharingAllowed: true }], tournaments: [], otherGames: [] })
  api.getMyTournamentGames.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  try {
    window.localStorage.clear()
  } catch {
    // nothing kept
  }
})

async function open(path = '/dashboard/games/g-1') {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/dashboard/games/:id" element={<GameReviewPage />} />
          <Route path="/dashboard/games" element={<p>My games list</p>} />
        </Routes>
      </MemoryRouter>,
    )
  })
  await waitFor(() => expect(document.querySelector('[data-slot="review-panes"][data-layout]:not([data-state="loading"])')).toBeTruthy())
}

const moveButton = (ply: number) => document.querySelector<HTMLButtonElement>(`[data-slot="move-list"] button[data-ply="${ply}"]`)!
const panel = () => document.querySelector<HTMLElement>('[data-slot="fix-panel"]')

async function confirm(ply: number, san: string) {
  fireEvent.click(moveButton(ply))
  await act(async () => {
    fireEvent.click(within(panel()!).getByRole('button', { name: `Confirm ${san}` }))
  })
}

describe('the review', () => {
  it('works the draft out from its reading, with the photo, and tells the draft how many moves are left to check', async () => {
    await open()
    expect(api.getGame).toHaveBeenCalledWith('g-1')
    expect(moveButton(4).getAttribute('data-state')).toBe('check-this')
    expect(moveButton(5).getAttribute('data-state')).toBe('check-this')
    expect(api.getGamePhotoUrl).toHaveBeenCalledWith('g-1', 1)
    await waitFor(() => expect(api.patchGame).toHaveBeenCalledWith('g-1', { fixes: [], flagsOpen: 2 }))
    expect(screen.queryByRole('heading', { name: /^Game saved/ })).toBeNull()
  })

  it('sends each fix as it is made, then the game record, and opens the finish card when none is left', async () => {
    await open()
    await confirm(4, 'Nc6')
    await waitFor(() => expect(api.patchGame).toHaveBeenLastCalledWith('g-1', { fixes: [{ kind: 'move', ply: 4, san: 'Nc6' }], flagsOpen: 1 }))
    expect(screen.queryByRole('heading', { name: /^Game saved/ })).toBeNull()

    await confirm(5, 'Qh5')
    await waitFor(() => expect(api.patchGame.mock.lastCall![1].flagsOpen).toBe(0))
    const body = api.patchGame.mock.lastCall![1] as { fixes: unknown[]; pgn: string }
    expect(body.fixes).toHaveLength(2)
    expect(replayPgn(body.pgn)).toMatchObject({ ok: true, moveCount: 4 })
    expect(body.pgn).toContain('[White "Avery Fontenot"]')
    const heading = await screen.findByRole('heading', { name: 'Game saved · In My games · only you' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
    expect(api.getMyTournamentGames).toHaveBeenCalled()
  })

  it('replays the fixes saved from another device, so the draft opens as it was left', async () => {
    server = draft({ fixes: [{ kind: 'move', ply: 5, san: 'Qh5' }], flagsOpen: 1 })
    await open()
    expect(moveButton(5).getAttribute('data-state')).toBe('you-checked')
    expect(moveButton(4).getAttribute('data-state')).toBe('check-this')
    // The draft already knows: nothing to send.
    expect(api.patchGame).not.toHaveBeenCalled()
  })

  it('keeps the fixes in this browser while offline, says so, and sends them when the connection returns', async () => {
    await open()
    await waitFor(() => expect(api.patchGame).toHaveBeenCalledTimes(1))
    const online = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    await act(async () => {
      window.dispatchEvent(new Event('offline'))
    })
    await confirm(5, 'Qh5')
    expect(api.patchGame).toHaveBeenCalledTimes(1)
    expect(screen.getByText("You're offline. Your fixes are kept in this browser and sent when you're back online.")).toBeTruthy()
    expect(JSON.parse(window.localStorage.getItem(PENDING_FIXES_KEY)!)[0]).toMatchObject({ gameId: 'g-1', fixes: [{ kind: 'move', ply: 5, san: 'Qh5' }] })
    online.mockReturnValue(true)
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(api.patchGame).toHaveBeenLastCalledWith('g-1', { fixes: [{ kind: 'move', ply: 5, san: 'Qh5' }], flagsOpen: 1 }))
    await waitFor(() => expect(window.localStorage.getItem(PENDING_FIXES_KEY)).toBeNull())
    online.mockRestore()
  })

  it('opens a game with nothing left to check at its finish card, and Done with Keep unticked removes it', async () => {
    server = draft({ fixes: [{ kind: 'move', ply: 4, san: 'Nc6' }, { kind: 'move', ply: 5, san: 'Qh5' }], flagsOpen: 0, state: 'checked', pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0' })
    await open('/dashboard/games/g-1#finish')
    expect(await screen.findByRole('heading', { name: 'Game saved · In My games · only you' })).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Keep this game in My games' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    })
    expect(api.patchGame).toHaveBeenLastCalledWith('g-1', { keepInMyGames: false })
    expect(await screen.findByText('My games list')).toBeTruthy()
  })

  it('sends a change from the finish card, and says when it could not be saved', async () => {
    server = draft({ fixes: [{ kind: 'move', ply: 4, san: 'Nc6' }, { kind: 'move', ply: 5, san: 'Qh5' }], flagsOpen: 0, state: 'checked', pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0' })
    await open()
    api.patchGame.mockRejectedValueOnce(new ApiError('Request failed (500)', 500))
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: /Anyone with the link/ }))
    })
    expect(api.patchGame).toHaveBeenLastCalledWith('g-1', { shared: true })
    expect(screen.getByRole('alert').textContent).toContain("Couldn't save. Your game is still here; try again")
  })
})

describe('the other states', () => {
  it('says a draft is still being read', async () => {
    server = draft({ state: 'reading', stage: 'reading', reading: null })
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/dashboard/games/g-1']}>
          <Routes>
            <Route path="/dashboard/games/:id" element={<GameReviewPage />} />
          </Routes>
        </MemoryRouter>,
      )
    })
    const card = document.querySelector<HTMLElement>('[data-slot="review-reading"]')!
    expect(card.textContent).toMatch(/Reading · started \d{1,2}:\d{2} (AM|PM)/)
    expect(card.textContent).toContain('Reading the handwriting')
    expect(card.textContent).toContain('You can leave this screen. The draft waits in My games.')
    // Nothing asks again by itself on this page; Check again does, and the review opens once the reading is in.
    expect(api.getGame).toHaveBeenCalledTimes(1)
    server = draft()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    })
    await waitFor(() => expect(moveButton(4)).toBeTruthy())
  })

  it("says a sheet couldn't be read, with its notes and Try another photo", async () => {
    server = draft({ state: 'unreadable', stage: 'unreadable', reading: null, notes: ['The photo is too dark to read.'] })
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/dashboard/games/g-1']}>
          <Routes>
            <Route path="/dashboard/games/:id" element={<GameReviewPage />} />
          </Routes>
        </MemoryRouter>,
      )
    })
    expect(screen.getByText("We couldn't read this sheet.")).toBeTruthy()
    expect(screen.getByText('The photo is too dark to read.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Try another photo' }).getAttribute('href')).toBe('/scanner')
  })

  it('says the game is not found, the same for one that is someone else’s', async () => {
    api.getGame.mockRejectedValue(new ApiError('Not found', 404))
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/dashboard/games/g-x']}>
          <Routes>
            <Route path="/dashboard/games/:id" element={<GameReviewPage />} />
          </Routes>
        </MemoryRouter>,
      )
    })
    expect(screen.getByText("We couldn't find this game")).toBeTruthy()
  })

  it("says it couldn't load, and tries again", async () => {
    api.getGame.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/dashboard/games/g-1']}>
          <Routes>
            <Route path="/dashboard/games/:id" element={<GameReviewPage />} />
          </Routes>
        </MemoryRouter>,
      )
    })
    expect(screen.getByText("Couldn't load this game")).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    })
    await waitFor(() => expect(moveButton(4)).toBeTruthy())
  })
})
