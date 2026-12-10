// @vitest-environment jsdom
//
// The review (src/areas/scanner/components/ReviewPanes.tsx, WS15 part 3,
// Scan-H): three panes on a laptop (Your photo, Moves, Board) and three tabs
// on a phone (Photo · Moves · Board) sharing one selected move. Selecting a
// move in any pane, or in any tab, moves the other two to it (criterion 8):
// the move list marks it, the board shows its position and says "Move 3 ·
// White", and the photo outlines its cell when the reading gave the cell's
// place; a reading with no places reviews with the outline off. Also the
// review's states in words: Loading with the board's space kept, Failure
// with Try again, All clear, flags open, Photo not kept, Offline, a junior's
// game, No header read, and the game line with its weekday date.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReviewPanes } from '@/areas/scanner/components/ReviewPanes'
import { startSnapshot } from '@/areas/scanner/reviewSession'
import { MATE_SANS, cleanGame, decoded, smudgedMate, syncDecode } from './helpers/scanReview'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const PHOTOS = [{ page: 1, url: 'blob:fixture/page-1' }]

function review(props: Partial<Parameters<typeof ReviewPanes>[0]> = {}, scanOptions: Parameters<typeof smudgedMate>[0] = {}) {
  const { scan, initial } = decoded(smudgedMate(scanOptions))
  return render(<ReviewPanes scan={scan} initial={initial} photos={PHOTOS} details={{}} decode={syncDecode} {...props} />)
}

const moveButton = (ply: number) => document.querySelector<HTMLButtonElement>(`[data-slot="move-list"] button[data-ply="${ply}"]`)
const selectedInList = () => document.querySelector('[data-slot="move-list"] button[aria-current="true"]')?.getAttribute('data-ply')
const boardWords = () => document.querySelector('[data-slot="board-position"]')?.textContent
const outlinedPly = () => document.querySelector('[data-slot="cell-outline"]')?.getAttribute('data-ply') ?? null
const boardName = () => document.querySelector('[data-slot="board-at-move"]')?.getAttribute('aria-label')

describe('on a laptop: three panes', () => {
  it('draws Your photo, Moves and Board side by side', () => {
    review()
    expect(document.querySelector('[data-slot="review-panes"]')!.getAttribute('data-layout')).toBe('laptop')
    expect(screen.getByRole('region', { name: 'Your photo' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Moves' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Board' })).toBeTruthy()
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('starts on the first move to check, in all three panes', () => {
    review()
    expect(selectedInList()).toBe('4')
    expect(boardWords()).toBe('Move 2 · Black')
    expect(outlinedPly()).toBe('4')
  })

  it('moves the board and the photo when a move is chosen in the list', () => {
    review()
    fireEvent.click(moveButton(5)!)
    expect(selectedInList()).toBe('5')
    expect(boardWords()).toBe('Move 3 · White')
    expect(boardName()).toBe('Board after move 3, White: Qh5, Queen to h5')
    expect(outlinedPly()).toBe('5')
    expect(document.querySelector('[data-slot="photo-caption"]')!.textContent).toBe('Outlined on page 1: move 3, White, written “Qh6”.')
    const outline = document.querySelector<HTMLElement>('[data-slot="cell-outline"]')!
    expect(outline.style.left).toBe('19.6%')
    expect(outline.style.top).toBe('13.6%')
  })

  it('moves the list and the photo when the board steps', () => {
    review()
    const board = screen.getByRole('region', { name: 'Board' })
    fireEvent.click(within(board).getByRole('button', { name: 'Forward' }))
    expect(boardWords()).toBe('Move 3 · White')
    expect(selectedInList()).toBe('5')
    expect(outlinedPly()).toBe('5')
    fireEvent.click(within(board).getByRole('button', { name: 'Last' }))
    expect(selectedInList()).toBe('7')
    expect(outlinedPly()).toBe('7')
    fireEvent.click(within(board).getByRole('button', { name: 'First' }))
    expect(boardWords()).toBe('Start · before move 1')
    expect(selectedInList()).toBeUndefined()
    expect(outlinedPly()).toBeNull()
  })

  it('moves the list and the board when a cell is chosen on the photo, and opens it to fix', () => {
    review()
    const cell = document.querySelector<HTMLButtonElement>('[data-slot="photo-cell"][data-ply="6"]')!
    expect(cell.getAttribute('aria-label')).toBe('Move 3, Black: written “Nf6”')
    fireEvent.click(cell)
    expect(selectedInList()).toBe('6')
    expect(boardWords()).toBe('Move 3 · Black')
    expect(outlinedPly()).toBe('6')
    expect(screen.getByRole('heading', { name: 'Fix move 3 · Black' })).toBeTruthy()
  })

  it('moves with the arrow keys in the list, as the board and photo follow', () => {
    review()
    fireEvent.keyDown(moveButton(4)!, { key: 'ArrowRight' })
    expect(boardWords()).toBe('Move 3 · White')
    expect(outlinedPly()).toBe('5')
  })

  it('reviews with the outline off when the reading gave no places', () => {
    review({}, { places: false })
    fireEvent.click(moveButton(5)!)
    expect(outlinedPly()).toBeNull()
    expect(document.querySelector('[data-slot="photo-caption"]')!.textContent).toBe(
      "This reading doesn't say where each move sits on the photo, so nothing is outlined. The moves and the board still work.",
    )
    expect(boardWords()).toBe('Move 3 · White')
    // What we read is then a list.
    fireEvent.click(screen.getByRole('button', { name: 'Show what we read' }))
    const list = document.querySelector('[data-slot="reading-list"]')!
    expect(list.textContent).toContain('What we read, as written')
    expect(list.textContent).toContain('Qh6')
  })

  it('writes what we read over each cell, and zooms by button', () => {
    review()
    const show = screen.getByRole('button', { name: 'Show what we read' })
    expect(show.getAttribute('aria-pressed')).toBe('false')
    const cell = document.querySelector<HTMLButtonElement>('[data-slot="photo-cell"][data-ply="5"]')!
    expect(cell.tabIndex).toBe(-1)
    fireEvent.click(show)
    expect(show.getAttribute('aria-pressed')).toBe('true')
    expect(cell.textContent).toBe('Qh6')
    expect(cell.tabIndex).toBe(0)

    expect(screen.getByText('Zoom 100%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(screen.getByText('Zoom 150%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
    expect(screen.getByText('Zoom 100%')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Zoom out' }).getAttribute('aria-disabled')).toBe('true')
    // The photo scrolls in a box the keyboard can reach.
    expect(screen.getByRole('region', { name: 'Scoresheet photo' }).getAttribute('tabindex')).toBe('0')
  })
})

describe('on a phone: three tabs sharing one selected move', () => {
  it('draws Photo, Moves and Board as tabs, Moves first', () => {
    review({ layout: 'phone' })
    const tabs = within(screen.getByRole('tablist', { name: 'Review' })).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Photo', 'Moves', 'Board'])
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
    for (const tab of tabs) expect(tab.className).toContain('min-h-11')
    expect(screen.getByRole('tabpanel', { name: 'Moves' })).toBeTruthy()
  })

  it('keeps the move chosen in one tab when another is opened', () => {
    review({ layout: 'phone' })
    fireEvent.keyDown(moveButton(4)!, { key: 'ArrowRight' })
    fireEvent.keyDown(moveButton(5)!, { key: 'ArrowRight' })
    fireEvent.click(screen.getByRole('tab', { name: 'Board' }))
    expect(boardWords()).toBe('Move 3 · Black')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(boardWords()).toBe('Move 3 · White')
    fireEvent.click(screen.getByRole('tab', { name: 'Photo' }))
    expect(outlinedPly()).toBe('5')
    fireEvent.click(document.querySelector('[data-slot="photo-cell"][data-ply="7"]')!)
    fireEvent.click(screen.getByRole('tab', { name: 'Moves' }))
    expect(selectedInList()).toBe('7')
  })

  it('moves between tabs with the arrow keys', () => {
    review({ layout: 'phone' })
    const moves = screen.getByRole('tab', { name: 'Moves' })
    fireEvent.keyDown(moves, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Board' }).getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Board' }))
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Board' }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Photo' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Photo' }), { key: 'End' })
    expect(screen.getByRole('tab', { name: 'Board' }).getAttribute('aria-selected')).toBe('true')
  })

  it('holds the board at the top on every tab while a move is open to fix', () => {
    review({ layout: 'phone' })
    fireEvent.click(moveButton(5)!)
    for (const name of ['Photo', 'Moves', 'Board']) {
      fireEvent.click(screen.getByRole('tab', { name }))
      const held = document.querySelector('[data-slot="held-board"]')!
      expect(within(held as HTMLElement).getByRole('img', { name: 'Board before move 3, White' })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(document.querySelector('[data-slot="held-board"]')).toBeNull()
  })

  it('reads the window to choose the layout', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    review({ layout: undefined })
    expect(document.querySelector('[data-slot="review-panes"]')!.getAttribute('data-layout')).toBe('phone')
  })
})

describe('the review\'s states, in words', () => {
  it('Loading: keeps the board\'s space with words', () => {
    render(<ReviewPanes scan={null} initial={null} photos={null} details={{}} />)
    const panes = document.querySelector('[data-slot="review-panes"]')!
    expect(panes.getAttribute('data-state')).toBe('loading')
    expect(screen.getAllByRole('status').map((s) => s.textContent?.trim())).toContain('Loading your game…')
    expect(document.querySelector('[data-slot="board-at-move"]')!.className).toContain('aspect-square')
  })

  it('Failure: says so, with Try again', () => {
    const onRetry = vi.fn()
    render(<ReviewPanes scan={null} initial={null} photos={null} details={{}} failed onRetry={onRetry} />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain("Couldn't load this game")
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('Flags open, then All clear once every Check this is confirmed', async () => {
    review()
    const summary = () => document.querySelector('[data-slot="review-summary"]')!
    expect(summary().textContent).toBe('Check · 2 moves left')
    expect(summary().className).toContain('bg-mark-warn')
    for (const ply of [4, 5]) {
      fireEvent.click(moveButton(ply)!)
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /^Confirm/ }))
      })
    }
    expect(summary().textContent).toBe('All clear · every move checked')
    expect(summary().className).toContain('bg-mark-ok')
    expect(screen.getByText('Nothing to check. Tap any move to change it.')).toBeTruthy()
  })

  it('Result mismatch shows in the game checks', () => {
    review({}, { result: '0-1' })
    const result = document.querySelector('[data-check="result"]')!
    expect(result.getAttribute('data-tone')).toBe('warn')
    expect(result.textContent).toContain('4. Qxf7# is checkmate for White, but the sheet says 0-1.')
  })

  it('Keep 1-0 as written settles the result check', async () => {
    const { scan, initial } = cleanGame(['d4', 'd5', 'c4', 'e6'], '1-0')
    const onFixesChange = vi.fn()
    render(<ReviewPanes scan={scan} initial={initial} photos={PHOTOS} details={{}} decode={syncDecode} onFixesChange={onFixesChange} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Keep 1-0 as written' }))
    })
    expect(document.querySelector('[data-check="result"]')!.getAttribute('data-tone')).toBe('ok')
    expect(onFixesChange.mock.lastCall![0]).toEqual([{ kind: 'keep-result' }])
  })

  it('Game cut short: keeps the moves so far, or opens the next move to fix', async () => {
    const { scan, game } = decoded(smudgedMate())
    const short = { ...game, moves: game.moves.slice(0, 4), truncatedAtPly: 5 }
    render(<ReviewPanes scan={scan} initial={startSnapshot(short)} photos={PHOTOS} details={{}} decode={syncDecode} />)
    const legal = document.querySelector('[data-check="legal"]')!
    expect(legal.textContent).toContain('We could follow the game to move 2. Keep the first 2 moves, or fix move 3.')
    fireEvent.click(within(legal as HTMLElement).getByRole('button', { name: 'Fix move 3' }))
    expect(screen.getByRole('heading', { name: 'Fix move 3 · White' })).toBeTruthy()
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    expect(radios.map((r) => r.value)).toContain('Qh5')
    fireEvent.click(radios.find((r) => r.value === 'Qh5')!)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Confirm Qh5' }))
    })
    expect(document.querySelectorAll('[data-slot="move-list"] tbody button')).toHaveLength(7)
    expect(document.querySelector('[data-check="legal"]')!.getAttribute('data-tone')).toBe('ok')
  })

  it('No photo: says the photo was not kept, and the moves and board still work', () => {
    review({ photos: null })
    expect(screen.getByText('Photo not kept')).toBeTruthy()
    fireEvent.click(moveButton(6)!)
    expect(boardWords()).toBe('Move 3 · Black')
  })

  it('Offline: says checking and fixing still work', () => {
    review({ offline: true })
    expect(document.querySelector('[data-slot="review-offline"]')!.textContent).toBe(
      "You're offline. Checking and fixing still work; your changes are sent when you're back online.",
    )
  })

  it("a junior's game: says who can see it", () => {
    review({ details: { juniorFirstName: 'Wren' } })
    expect(document.querySelector('[data-slot="review-junior"]')!.textContent).toBe("Wren's game · only you and your family can see it")
  })

  it('the game line: names, event, round, board and the date with its weekday, matched from the pairings', () => {
    const onEditDetails = vi.fn()
    review({
      details: { white: 'Avery Pike', black: 'Jules Marlow', event: 'Sample Open', round: 4, board: 6, playedOn: '2026-10-24', matchedFromPairings: true },
      onEditDetails,
    })
    const line = document.querySelector('[data-slot="game-line"]')!
    expect(line.textContent).toContain('Avery Pike vs Jules Marlow')
    expect(line.textContent).toContain('Sample Open · Round 4 · Board 6 · Sat, Oct 24')
    expect(line.textContent).toContain('Names and colours matched from the pairings')
    fireEvent.click(within(line as HTMLElement).getByRole('button', { name: 'Edit game details' }))
    expect(onEditDetails).toHaveBeenCalled()
  })

  it('No header read: asks for the details', () => {
    review({ onEditDetails: () => {} })
    expect(document.querySelector('[data-slot="game-line"]')!.textContent).toContain(
      "We couldn't read the names or the event on the sheet. Add them in Edit game details.",
    )
  })

  it('a clean game opens on its last move with nothing to check', () => {
    const { scan, initial } = cleanGame(MATE_SANS, '1-0')
    render(<ReviewPanes scan={scan} initial={initial} photos={PHOTOS} details={{}} decode={syncDecode} />)
    expect(boardWords()).toBe('Move 4 · White')
    expect(document.querySelector('[data-slot="review-summary"]')!.textContent).toBe('All clear · every move checked')
  })
})
