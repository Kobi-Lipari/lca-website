// @vitest-environment jsdom
//
// The review's move list (src/areas/scanner/components/MoveList.tsx, WS15
// part 3): the sheet's White and Black columns with the move numbers as row
// headers; every move a button whose state is in words beside its colour
// (Check this on --mark-warn, Fixed automatically in a dashed outline, You
// checked on --mark-ok); the filter chips All moves · Needs a look · Fixed
// automatically · You checked, with their counts and their empty words; and
// the arrow keys between moves.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MoveList } from '@/areas/scanner/components/MoveList'
import {
  EMPTY_FILTER_WORDS,
  cellsForMoves,
  filterCounts,
  flagSummary,
  moveState,
  reviewMoves,
  rowsOf,
  stateWords,
  type MoveFilter,
  type ReviewMove,
} from '@/areas/scanner/reviewModel'
import type { DecodedMove } from '@/lib/scanner/types'
import { decoded, smudgedMate } from './helpers/scanReview'

afterEach(cleanup)

/** The smudged mate with 1. e4 confirmed by the member and 2… Nf6 read differently from the sheet. */
function sampleMoves(): ReviewMove[] {
  const { scan, game } = decoded(smudgedMate())
  const moves = game.moves.map((m) => (m.ply === 6 ? { ...m, status: 'corrected' as const } : m))
  const fixed = new Set([1])
  return reviewMoves({ ...game, moves }, fixed, new Set(), cellsForMoves(scan, game))
}

function List({ moves, onSelect = () => {}, onOpen = () => {} }: { moves: ReviewMove[]; onSelect?: (p: number) => void; onOpen?: (p: number) => void }) {
  const [filter, setFilter] = useState<MoveFilter>('all')
  const [selected, setSelected] = useState(5)
  return (
    <MoveList
      moves={moves}
      selectedPly={selected}
      filter={filter}
      onFilterChange={setFilter}
      onSelect={(p) => {
        setSelected(p)
        onSelect(p)
      }}
      onOpen={onOpen}
    />
  )
}

const moveButton = (ply: number) => document.querySelector<HTMLButtonElement>(`[data-slot="move-list"] button[data-ply="${ply}"]`)!

describe('move states', () => {
  const base: DecodedMove = { ply: 1, san: 'e4', sourceRaw: 'e4', confidence: 1, status: 'matched', alternatives: [], fenBefore: '' }
  it('maps the decoder and the member onto the three states in words', () => {
    expect(moveState(base, new Set())).toBe('as-read')
    expect(moveState({ ...base, status: 'corrected' }, new Set())).toBe('fixed-automatically')
    expect(moveState({ ...base, status: 'flagged' }, new Set())).toBe('check-this')
    expect(moveState({ ...base, status: 'guessed' }, new Set())).toBe('check-this')
    expect(moveState({ ...base, status: 'flagged' }, new Set([1]))).toBe('you-checked')
    expect(moveState({ ...base, status: 'user-fixed' }, new Set())).toBe('you-checked')
    expect(stateWords({ state: 'check-this', skipped: true })).toBe('Check this · skipped')
    expect(stateWords({ state: 'as-read', skipped: false })).toBeNull()
  })

  it('counts the flags in words: all clear, moves left and skipped', () => {
    const moves = sampleMoves()
    expect(flagSummary(moves).words).toBe('Check · 2 moves left')
    const one = moves.map((m) => (m.ply === 4 ? { ...m, skipped: true } : m))
    expect(flagSummary(one).words).toBe('Check · 1 move left · 1 skipped')
    const skippedOnly = moves.map((m) => (m.ply === 4 ? { ...m, skipped: true } : m.ply === 5 ? { ...m, state: 'you-checked' as const } : m))
    expect(flagSummary(skippedOnly).words).toBe('Check · 1 skipped')
    const clear = moves.map((m) => (m.state === 'check-this' ? { ...m, state: 'you-checked' as const } : m))
    expect(flagSummary(clear)).toMatchObject({ clear: true, words: 'All clear · every move checked' })
  })

  it('lays the moves out as the sheet does, a row for each move number', () => {
    const rows = rowsOf(sampleMoves())
    expect(rows.map((r) => [r.n, r.white?.san, r.black?.san])).toEqual([
      [1, 'e4', 'e5'],
      [2, 'Bc4', 'Nc6'],
      [3, 'Qh5', 'Nf6'],
      [4, 'Qxf7#', undefined],
    ])
    expect(rowsOf(sampleMoves(), 'needs-look').map((r) => r.n)).toEqual([2, 3])
    expect(filterCounts(sampleMoves())).toEqual({ all: 7, 'needs-look': 2, 'fixed-automatically': 1, 'you-checked': 1 })
  })
})

describe('MoveList', () => {
  it('makes every move a button, with its state in words beside its colour', () => {
    render(<List moves={sampleMoves()} />)
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-slot="move-list"] tbody button')]
    expect(buttons).toHaveLength(7)
    for (const button of buttons) {
      expect(button.className).toContain('min-h-11')
      expect(button.className).toContain('focus-visible:ring-focus')
    }

    const flagged = moveButton(5)
    expect(flagged.getAttribute('data-state')).toBe('check-this')
    const flagWords = within(flagged).getByText('Check this')
    expect(flagWords.className).toContain('bg-mark-warn')
    expect(flagged.textContent).toContain('written “Qh6”')
    expect(flagged.textContent).toContain('Move 3, White:')

    const mine = within(moveButton(1)).getByText('You checked')
    expect(mine.className).toContain('bg-mark-ok')

    const auto = within(moveButton(6)).getByText('Fixed automatically')
    expect(auto.className).toContain('border-dashed')

    // A move read exactly as written carries no mark and no words.
    expect(moveButton(2).querySelector('[data-slot="move-state"]')).toBeNull()
  })

  it('uses the move numbers as row headers', () => {
    render(<List moves={sampleMoves()} />)
    const headers = screen.getAllByRole('rowheader').map((h) => h.textContent)
    expect(headers).toEqual(['1.', '2.', '3.', '4.'])
  })

  it('marks the selected move for a screen reader and opens a move to fix when it is pressed', () => {
    const onOpen = vi.fn()
    render(<List moves={sampleMoves()} onOpen={onOpen} />)
    expect(moveButton(5).getAttribute('aria-current')).toBe('true')
    expect(moveButton(4).hasAttribute('aria-current')).toBe(false)
    fireEvent.click(moveButton(2))
    expect(onOpen).toHaveBeenCalledWith(2)
  })

  it('filters with the four chips, with their counts, and says when a filter finds nothing', () => {
    render(<List moves={sampleMoves()} />)
    const chips = screen.getByRole('group', { name: 'Show moves' })
    const names = within(chips).getAllByRole('button').map((b) => b.textContent)
    expect(names).toEqual(['All moves 7', 'Needs a look 2', 'Fixed automatically 1', 'You checked 1'])

    fireEvent.click(within(chips).getByRole('button', { name: /Needs a look/ }))
    expect(within(chips).getByRole('button', { name: /Needs a look/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['2.', '3.'])

    fireEvent.click(within(chips).getByRole('button', { name: /You checked/ }))
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['1.'])

    // Pressing the chip that is on goes back to every move.
    fireEvent.click(within(chips).getByRole('button', { name: /You checked/ }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(4)
  })

  it('says there is nothing to check when no flag is left', () => {
    const clear = sampleMoves().map((m) => (m.state === 'check-this' ? { ...m, state: 'you-checked' as const } : m))
    render(<List moves={clear} />)
    fireEvent.click(screen.getByRole('button', { name: /Needs a look/ }))
    expect(document.querySelector('[data-slot="move-list-empty"]')!.textContent).toBe(EMPTY_FILTER_WORDS['needs-look'])
    expect(EMPTY_FILTER_WORDS['needs-look']).toBe('Nothing to check. Tap any move to change it.')
  })

  it('moves between moves with the arrow keys, Home and End, selecting each', () => {
    const onSelect = vi.fn()
    render(<List moves={sampleMoves()} onSelect={onSelect} />)
    moveButton(5).focus()
    fireEvent.keyDown(moveButton(5), { key: 'ArrowRight' })
    expect(onSelect).toHaveBeenLastCalledWith(6)
    expect(document.activeElement).toBe(moveButton(6))
    fireEvent.keyDown(moveButton(6), { key: 'ArrowUp' })
    expect(onSelect).toHaveBeenLastCalledWith(4)
    fireEvent.keyDown(moveButton(4), { key: 'ArrowDown' })
    expect(onSelect).toHaveBeenLastCalledWith(6)
    fireEvent.keyDown(moveButton(6), { key: 'Home' })
    expect(onSelect).toHaveBeenLastCalledWith(1)
    fireEvent.keyDown(moveButton(1), { key: 'End' })
    expect(onSelect).toHaveBeenLastCalledWith(7)
    expect(moveButton(7).getAttribute('aria-current')).toBe('true')
  })
})
