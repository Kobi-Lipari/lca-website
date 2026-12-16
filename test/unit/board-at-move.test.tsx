// @vitest-environment jsdom
//
// The scanner's board (src/areas/scanner/components/BoardAtMove.tsx, WS15
// parts 3 and 4): the position in the cburnett piece images, never letters,
// with a text alternative naming the move the position follows; the board's
// space kept while the game is worked out; and First, Back, Forward and Last
// with where the board is in words ("Move 13 · Black"), by button and by the
// arrow keys, so nothing needs dragging.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BoardAtMove, BoardNav } from '@/areas/scanner/components/BoardAtMove'
import { PIECE_SRC, PieceImage, pieceName } from '@/areas/scanner/pieces'
import { START_FEN, boardLabel, changedSquares, describeSan, fenAfter, positionLabel } from '@/areas/scanner/reviewModel'
import { MATE_SANS, cleanGame } from './helpers/scanReview'

afterEach(cleanup)

describe('BoardAtMove', () => {
  it('draws the position in piece images, one per piece, from the cburnett set', () => {
    render(<BoardAtMove fen={START_FEN} label="Board at the start of the game, before move 1" />)
    const board = screen.getByRole('img', { name: 'Board at the start of the game, before move 1' })
    expect(board.querySelectorAll('[data-square]')).toHaveLength(64)
    const pieces = [...board.querySelectorAll('img')]
    expect(pieces).toHaveLength(32)
    const sources = new Set(Object.values(PIECE_SRC))
    for (const piece of pieces) {
      expect(sources.has(piece.getAttribute('src')!)).toBe(true)
      // Each square is decoration; the board names the position as a whole.
      expect(piece.getAttribute('alt')).toBe('')
    }
    expect(board.querySelector('[data-square="e1"] img')?.getAttribute('data-piece')).toBe('K')
    expect(board.querySelector('[data-square="d8"] img')?.getAttribute('data-piece')).toBe('q')
  })

  it('draws no letters: not one character of text is on the board', () => {
    const { game } = cleanGame(MATE_SANS, '1-0')
    render(<BoardAtMove fen={fenAfter(game, 7)} label={boardLabel(game, 7)} />)
    const board = screen.getByRole('img')
    expect(board.textContent).toBe('')
    expect(board.querySelectorAll('img').length).toBeGreaterThan(0)
  })

  it('names the move the position follows, in shorthand and in words', () => {
    const { game } = cleanGame(MATE_SANS, '1-0')
    expect(boardLabel(game, 7)).toBe('Board after move 4, White: Qxf7#, Queen takes on f7, checkmate')
    expect(boardLabel(game, 6)).toBe('Board after move 3, Black: Nf6, Knight to f6')
    expect(boardLabel(game, 0)).toBe('Board at the start of the game, before move 1')
    render(<BoardAtMove fen={fenAfter(game, 6)} label={boardLabel(game, 6)} />)
    expect(screen.getByRole('img', { name: 'Board after move 3, Black: Nf6, Knight to f6' })).toBeTruthy()
  })

  it('outlines the squares the last move went from and to', () => {
    const { game } = cleanGame(MATE_SANS, '1-0')
    const moved = changedSquares(game.moves[6]!.fenBefore, fenAfter(game, 7))
    expect([...moved].sort()).toEqual(['f7', 'h5'])
    render(<BoardAtMove fen={fenAfter(game, 7)} label={boardLabel(game, 7)} highlight={moved} />)
    const marked = [...document.querySelectorAll('[data-moved="true"]')].map((el) => el.getAttribute('data-square')).sort()
    expect(marked).toEqual(['f7', 'h5'])
  })

  it('keeps the board space with its words while the game is worked out', () => {
    render(<BoardAtMove fen={null} label="" />)
    const box = document.querySelector('[data-slot="board-at-move"]')!
    expect(box.getAttribute('data-state')).toBe('loading')
    expect(box.className).toContain('aspect-square')
    expect(screen.getByRole('status').textContent).toBe('Working out the moves…')
  })

  it('puts Black at the bottom when flipped', () => {
    render(<BoardAtMove fen={START_FEN} label="Start" flipped />)
    const squares = [...document.querySelectorAll('[data-square]')].map((el) => el.getAttribute('data-square'))
    expect(squares[0]).toBe('h1')
    expect(squares[63]).toBe('a8')
  })
})

describe('PieceImage', () => {
  it('names a piece in words unless told the board names it', () => {
    render(<PieceImage piece="N" />)
    expect(screen.getByRole('img', { name: 'White knight' }).getAttribute('src')).toBe(PIECE_SRC.N)
    expect(pieceName('p')).toBe('Black pawn')
  })
})

describe('BoardNav', () => {
  it('says where the board is in words', () => {
    expect(positionLabel(26)).toBe('Move 13 · Black')
    expect(positionLabel(25)).toBe('Move 13 · White')
    expect(positionLabel(0)).toBe('Start · before move 1')
    render(<BoardNav ply={26} lastPly={40} onGo={() => {}} />)
    expect(screen.getByText('Move 13 · Black')).toBeTruthy()
  })

  it('steps with First, Back, Forward and Last, each a 44 pixel target', () => {
    const onGo = vi.fn()
    render(<BoardNav ply={10} lastPly={40} onGo={onGo} />)
    const group = screen.getByRole('group', { name: 'Step through the game' })
    for (const [name, to] of [['First', 0], ['Back', 9], ['Forward', 11], ['Last', 40]] as const) {
      const button = within(group).getByRole('button', { name })
      expect(button.className).toContain('min-h-11')
      expect(button.className).toContain('min-w-11')
      expect(button.className).toContain('focus-visible:ring-focus')
      fireEvent.click(button)
      expect(onGo).toHaveBeenLastCalledWith(to)
    }
  })

  it('steps with the arrow keys, Home and End', () => {
    const onGo = vi.fn()
    render(<BoardNav ply={10} lastPly={40} onGo={onGo} />)
    const forward = screen.getByRole('button', { name: 'Forward' })
    fireEvent.keyDown(forward, { key: 'ArrowRight' })
    expect(onGo).toHaveBeenLastCalledWith(11)
    fireEvent.keyDown(forward, { key: 'ArrowLeft' })
    expect(onGo).toHaveBeenLastCalledWith(9)
    fireEvent.keyDown(forward, { key: 'Home' })
    expect(onGo).toHaveBeenLastCalledWith(0)
    fireEvent.keyDown(forward, { key: 'End' })
    expect(onGo).toHaveBeenLastCalledWith(40)
  })

  it('turns First and Back off at the start, keeping them in place for the focus', () => {
    const onGo = vi.fn()
    render(<BoardNav ply={0} lastPly={4} onGo={onGo} />)
    const first = screen.getByRole('button', { name: 'First' })
    expect(first.getAttribute('aria-disabled')).toBe('true')
    expect(first.hasAttribute('disabled')).toBe(false)
    fireEvent.click(first)
    expect(onGo).not.toHaveBeenCalled()
  })
})

describe('describeSan', () => {
  it('gives each kind of move a plain companion', () => {
    expect(describeSan('e4')).toBe('Pawn to e4')
    expect(describeSan('exd5')).toBe('Pawn takes on d5')
    expect(describeSan('Nbd2')).toBe('Knight to d2')
    expect(describeSan('Rxe8+')).toBe('Rook takes on e8, check')
    expect(describeSan('O-O')).toBe('Castles kingside')
    expect(describeSan('O-O-O+')).toBe('Castles queenside, check')
    expect(describeSan('e8=Q#')).toBe('Pawn to e8, becomes a queen, checkmate')
  })
})
