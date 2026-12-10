// @vitest-environment jsdom
//
// The review's game checks (WS15 part 3), each in words with a tick or a
// warning: every move legal in order; no position three times; the result
// written on the sheet against the final position, with a draw as ½-½ and
// "Keep 1-0 as written" where the last move isn't checkmate. Also the words
// for a game the decoder could follow only part of the way (Game cut short).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GameChecks } from '@/areas/scanner/components/GameChecks'
import { cutShort, finalOutcome, formatResult, gameChecks, readResult, thirdRepetition } from '@/areas/scanner/reviewModel'
import type { DecodedGame } from '@/lib/scanner/types'
import { MATE_SANS, cleanGame } from './helpers/scanReview'

afterEach(cleanup)

const byId = (checks: ReturnType<typeof gameChecks>, id: string) => checks.find((c) => c.id === id)!

const STALEMATE = ['e3', 'a5', 'Qh5', 'Ra6', 'Qxa5', 'h5', 'h4', 'Rah6', 'Qxc7', 'f6', 'Qxd7+', 'Kf7', 'Qxb7', 'Qd3', 'Qxb8', 'Qh7', 'Qxc8', 'Kg6', 'Qe6']
const KNIGHTS_DANCE = ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']
const QUIET = ['d4', 'd5', 'c4', 'e6']

describe('gameChecks', () => {
  it('passes a clean game whose last move mates, in the words the board drew', () => {
    const { game } = cleanGame(MATE_SANS, '1-0')
    const checks = gameChecks(game, { writtenResult: '1-0' })
    expect(checks.map((c) => [c.id, c.tone])).toEqual([['legal', 'ok'], ['repetition', 'ok'], ['result', 'ok']])
    expect(byId(checks, 'legal').words).toBe('Every move is legal, in the order written.')
    expect(byId(checks, 'repetition').words).toBe('No position comes up three times.')
    expect(byId(checks, 'result').words).toBe('4. Qxf7# is checkmate, which matches the result written on the sheet, 1-0.')
  })

  it('warns when the result written disagrees with a checkmate (Result mismatch)', () => {
    const { game } = cleanGame(MATE_SANS, '0-1')
    const result = byId(gameChecks(game, { writtenResult: '0-1' }), 'result')
    expect(result.tone).toBe('warn')
    expect(result.words).toBe('4. Qxf7# is checkmate for White, but the sheet says 0-1.')
    expect(result.actions).toEqual(['edit-details'])
  })

  it('offers Keep 1-0 as written when the last move is not checkmate, and passes once kept', () => {
    const { game } = cleanGame(QUIET, '1-0')
    const open = byId(gameChecks(game, { writtenResult: '1-0' }), 'result')
    expect(open.tone).toBe('warn')
    expect(open.words).toBe("The sheet says 1-0, and the last move isn't checkmate. Resignations happen.")
    expect(open.actions).toEqual(['keep-result'])
    const kept = byId(gameChecks(game, { writtenResult: '1-0', resultKept: true }), 'result')
    expect(kept.tone).toBe('ok')
    expect(kept.words).toContain('Keeping 1-0 as written')
  })

  it('writes a draw as ½-½, never 1/2-1/2', () => {
    const { game } = cleanGame(QUIET, '1/2-1/2')
    const result = byId(gameChecks(game, { writtenResult: '1/2-1/2' }), 'result')
    expect(result.tone).toBe('ok')
    expect(result.words).toBe('The sheet says ½-½: a draw agreed or claimed at the board.')
    expect(result.words).not.toContain('1/2')
    expect(formatResult('1/2-1/2')).toBe('½-½')
    expect(readResult('½-½')).toBe('1/2-1/2')
    expect(readResult('Draw')).toBe('1/2-1/2')
    expect(readResult('resigns')).toBeNull()
  })

  it('reads a stalemate as a draw, matching ½-½ and not 1-0', () => {
    const { game } = cleanGame(STALEMATE, '1/2-1/2')
    expect(finalOutcome(game)).toBe('stalemate')
    expect(byId(gameChecks(game, { writtenResult: '½-½' }), 'result').words).toBe(
      'The game ends in stalemate, which matches the result written on the sheet, ½-½.',
    )
    const wrong = byId(gameChecks(game, { writtenResult: '1-0' }), 'result')
    expect(wrong.tone).toBe('warn')
    expect(wrong.words).toBe('The game ends in stalemate, a draw, but the sheet says 1-0.')
  })

  it('finds a position that comes up three times', () => {
    const { game } = cleanGame(KNIGHTS_DANCE, '*')
    expect(thirdRepetition(game)).toBe(8)
    const repetition = byId(gameChecks(game, { writtenResult: null }), 'repetition')
    expect(repetition.tone).toBe('warn')
    expect(repetition.words).toBe('The position after 4… Ng8 comes up three times. Either player could have claimed a draw there.')
    const drawn = byId(gameChecks(game, { writtenResult: '1/2-1/2' }), 'repetition')
    expect(drawn.tone).toBe('ok')
    expect(drawn.words).toContain('which fits the draw written on the sheet, ½-½')
  })

  it('asks for the result when none is written', () => {
    const { game } = cleanGame(QUIET)
    const result = byId(gameChecks(game, { writtenResult: '' }), 'result')
    expect(result.tone).toBe('warn')
    expect(result.words).toBe('No result is written on the sheet. Add it in Edit game details.')
    expect(result.actions).toEqual(['edit-details'])
  })

  it('says how far a game cut short could be followed, with both ways on', () => {
    const { game: full } = cleanGame([...QUIET, 'Nc3', 'Nf6'])
    const game: DecodedGame = { ...full, moves: full.moves.slice(0, 4), truncatedAtPly: 5 }
    const short = cutShort(game)!
    expect(short.words).toBe('We could follow the game to move 2. Keep the first 2 moves, or fix move 3.')
    expect(short.nextPly).toBe(5)
    const legal = byId(gameChecks(game, { writtenResult: '1-0' }), 'legal')
    expect(legal.tone).toBe('warn')
    expect(legal.actions).toEqual(['keep-first', 'fix-next'])
    expect(byId(gameChecks(game, { writtenResult: '1-0' }), 'result').words).toContain("We'll check it against the final position")

    const odd: DecodedGame = { ...full, moves: full.moves.slice(0, 3), truncatedAtPly: 4 }
    expect(cutShort(odd)!.words).toBe("We could follow the game to White's move 2. Keep the moves up to White's 2, or fix Black's move 2.")
    expect(cutShort(full)).toBeNull()
  })

  it('notes a game the member cut', () => {
    const { game } = cleanGame(QUIET, '1-0')
    expect(byId(gameChecks(game, { writtenResult: '1-0', cutAt: 5 }), 'legal').words).toBe(
      'Every move is legal, in the order written, up to where you cut the game.',
    )
  })
})

describe('GameChecks', () => {
  it('shows each check in words with the word for its mark, and the button it asks for', () => {
    const { game } = cleanGame(QUIET, '1-0')
    const onAction = vi.fn()
    render(<GameChecks checks={gameChecks(game, { writtenResult: '1-0' })} writtenResult="1-0" onAction={onAction} />)
    const list = screen.getByRole('region', { name: 'Game checks' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]!.textContent).toContain('Looks right: Every move is legal')
    expect(items[2]!.getAttribute('data-tone')).toBe('warn')
    expect(items[2]!.textContent).toContain('Worth a look: The sheet says 1-0')
    const keep = within(items[2]!).getByRole('button', { name: 'Keep 1-0 as written' })
    expect(keep.className).toContain('min-h-11')
    fireEvent.click(keep)
    expect(onAction).toHaveBeenCalledWith('keep-result')
  })

  it('names the buttons for a game cut short', () => {
    const { game: full } = cleanGame([...QUIET, 'Nc3', 'Nf6'])
    const game: DecodedGame = { ...full, moves: full.moves.slice(0, 4), truncatedAtPly: 5 }
    const onAction = vi.fn()
    render(<GameChecks checks={gameChecks(game, { writtenResult: '1-0' })} short={cutShort(game)} onAction={onAction} />)
    fireEvent.click(screen.getByRole('button', { name: 'Keep the first 2 moves' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fix move 3' }))
    expect(onAction.mock.calls).toEqual([['keep-first'], ['fix-next']])
  })
})
