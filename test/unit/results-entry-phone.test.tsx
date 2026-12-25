// @vitest-environment jsdom
// Result entry on a phone (the manage page's Rounds tab and the console): under 640 pixels each board is a block
// with the result buttons across its width, so no board's result is off the side of the screen. The table and its
// rows are kept, so a screen reader and the keyboard read it as before, and from 640 pixels up it is the table it was.
// A chosen round or result is marked for dark mode, where the card is the same navy as the light look's chosen fill.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { ResultsEntry } from '@/areas/live'
import type { ApiTournamentGame } from '@/lib/api'

afterEach(cleanup)

const g = (n: number, over: Partial<ApiTournamentGame> = {}): ApiTournamentGame => ({
  id: `g${n}`, tournament_id: 'e1', round: 1, board: n, section: 'Open', white_member_id: `w${n}`, black_member_id: `b${n}`,
  white_name: `White ${n}`, black_name: `Black ${n}`, result: 'pending', ...over,
} as ApiTournamentGame)

const classes = (el: Element | null) => (el?.getAttribute('class') ?? '').split(/\s+/)

function draw(games: ApiTournamentGame[]) {
  render(<MemoryRouter><ResultsEntry games={games} sections={['Open']} onResult={() => {}} onSwap={() => {}} savedGameId={null} /></MemoryRouter>)
  return screen.getByRole('table')
}

describe('result entry on a phone', () => {
  it('has no fixed width under 640 pixels, and stacks each board', () => {
    const table = draw([g(1), g(2, { result: '1-0' }), g(3, { black_member_id: null, black_name: null, result: 'bye' })])
    expect(classes(table)).toContain('sm:min-w-[560px]')
    expect(classes(table).filter((c) => c.startsWith('min-w-'))).toEqual([])
    expect(classes(table.querySelector('thead'))).toContain('max-sm:sr-only')
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    for (const row of rows) {
      expect(classes(row)).toContain('max-sm:grid')
      // The result cell takes the block's full width.
      expect(classes(row.lastElementChild)).toContain('max-sm:col-span-2')
    }
    // The column heads are still there for a screen reader and for wider screens.
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Bd', 'White', 'Black', 'Result'])
  })

  it('marks each name with its colour where the heads are not drawn, in a letter a screen reader skips', () => {
    const table = draw([g(1)])
    const [, white, black] = [...within(table).getAllByRole('row')[1].children]
    const marks = [white, black].map((cell) => cell.querySelector('span[aria-hidden="true"]') as HTMLElement)
    expect(marks.map((m) => m.textContent)).toEqual(['W', 'B'])
    for (const mark of marks) expect(classes(mark)).toContain('sm:hidden')
    // The names themselves are as they were.
    expect(white.textContent).toBe('WWhite 1')
    expect(black.textContent).toBe('BBlack 1')
  })

  it('draws the chosen round and result so they show in dark mode, and says which is chosen', () => {
    draw([g(1, { result: '1/2-1/2' }), g(2, { round: 2 })])
    const round1 = screen.getByRole('button', { name: 'Rd 1' })
    const round2 = screen.getByRole('button', { name: 'Rd 2' })
    expect(round2.getAttribute('aria-pressed')).toBe('true')
    expect(round1.getAttribute('aria-pressed')).toBe('false')
    expect(classes(round2)).toEqual(expect.arrayContaining(['dark:bg-ink', 'dark:text-ground', 'dark:border-ink']))
    expect(classes(round1)).not.toContain('dark:bg-ink')
    cleanup()
    draw([g(1, { result: '1/2-1/2' })])
    const draw_ = screen.getByRole('button', { name: '½-½' })
    expect(draw_.getAttribute('aria-pressed')).toBe('true')
    expect(classes(draw_)).toEqual(expect.arrayContaining(['dark:bg-ink', 'dark:text-ground', 'max-sm:flex-1']))
    expect(classes(screen.getByRole('button', { name: '1-0' }))).not.toContain('dark:bg-ink')
  })
})
