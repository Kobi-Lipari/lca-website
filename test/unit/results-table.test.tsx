// @vitest-environment jsdom
//
// test/unit/results-table.test.tsx
//
// The combined standings and crosstable of the live pages (WS07): scores
// written with ½, the result codes, the colour marks as shapes, the US Chess
// tiebreak names, the key that spells out Rd, Pts and W-D-L, and the full
// words those header cells carry as their names.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { LiveGame, LiveStanding } from '@/areas/live/api'
import { ResultsTable } from '@/areas/live/components/ResultsTable'
import { ALL_COLUMNS, PHONE_COLUMNS, crosstableCsv, nameMatches, roundCell } from '@/areas/live/standingsModel'

afterEach(cleanup)

const tb = { modifiedMedian: 1.5, solkoff: 3.5, cumulative: 4, oppCumulative: 7.5, blacks: 1 }
const rows: LiveStanding[] = [
  { member_id: 'a', full_name: 'Ada Sample', section: 'Open', rating: 1800, score: 2.5, wins: 2, draws: 1, losses: 0, place: 1, placeLabel: '1', tiebreaks: tb },
  { member_id: 'b', full_name: 'Ben Sample', section: 'Open', rating: null, score: 1, wins: 1, draws: 0, losses: 2, place: 2, placeLabel: '2', tiebreaks: { ...tb, solkoff: 2 } },
  { member_id: 'c', full_name: 'Cy Sample', section: 'Open', rating: 1500, score: 0.5, wins: 0, draws: 1, losses: 2, place: 3, placeLabel: '3', tiebreaks: tb },
]
const game = (round: number, white: string | null, black: string | null, result: string): LiveGame => ({
  id: `g${round}${white}${black}`, round, board: 1, section: 'Open', sectionId: 's1', whiteId: white, blackId: black,
  whiteName: null, blackName: null, whiteRating: null, blackRating: null, result,
})
const games: LiveGame[] = [
  game(1, 'a', 'b', '1-0'),
  game(2, 'c', 'a', '1/2-1/2'),
  game(2, 'b', null, 'bye'),
  game(3, 'a', 'b', 'pending'),
]

function draw(columns = ALL_COLUMNS, extra: Partial<Parameters<typeof ResultsTable>[0]> = {}) {
  return render(<ResultsTable sectionName="Open" rows={rows} games={games} rounds={3} columns={columns} {...extra} />)
}

describe('ResultsTable', () => {
  it('writes scores and tiebreaks with a half, never a point', () => {
    const { container } = draw()
    expect(container.textContent).toContain('2½')
    expect(container.textContent).toContain('3½')
    expect(container.textContent).not.toMatch(/\d\.5/)
  })

  it('reads each round cell as a result code with a colour shape and the opponent number', () => {
    draw()
    const first = screen.getByRole('row', { name: /Ada Sample/ })
    const cells = first.querySelectorAll('[data-slot="result-cell"]')
    expect(cells[0].getAttribute('data-result')).toBe('W')
    expect(cells[0].querySelector('[data-color="white"]')).not.toBeNull()
    expect(cells[1].getAttribute('data-result')).toBe('D')
    expect(cells[1].querySelector('[data-color="black"]')).not.toBeNull()
    expect(cells[2].getAttribute('data-result')).toBe('pending')
    expect(within(first).getByText('Won with White against 2')).toBeTruthy()
  })

  it('maps the codes: bye, half-point bye, forfeits and not played', () => {
    const num = new Map([['a', 1], ['b', 2]])
    expect(roundCell(game(1, 'b', null, 'bye'), 'b', num).code).toBe('B')
    expect(roundCell(game(1, 'b', null, 'bye-half'), 'b', num).code).toBe('H')
    expect(roundCell(game(1, 'a', 'b', '1-0 F'), 'a', num).code).toBe('X')
    expect(roundCell(game(1, 'a', 'b', '1-0 F'), 'b', num).code).toBe('F')
    expect(roundCell(undefined, 'a', num).code).toBe('U')
    expect(roundCell(game(1, 'a', 'b', '0-1'), 'a', num).code).toBe('L')
  })

  it('names the tiebreaks as US Chess does', () => {
    draw()
    for (const name of ['Modified median', 'Solkoff', 'Cumulative', "Opponents' cumulative"]) {
      expect(screen.getByRole('columnheader', { name })).toBeTruthy()
    }
    expect(screen.getByText('How ties are broken')).toBeTruthy()
  })

  it('spells out Rd, Pts and W-D-L in the key and in the header names', () => {
    draw()
    expect(screen.getByText('Rd: round · Pts: points · W-D-L: wins, draws and losses')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Points' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Wins, draws and losses' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Round 2' })).toBeTruthy()
  })

  it('makes the player the row header and leaves optional columns off on phones', () => {
    draw(PHONE_COLUMNS)
    expect(screen.getByRole('rowheader', { name: 'Ada Sample' })).toBeTruthy()
    expect(screen.queryByRole('columnheader', { name: 'Solkoff' })).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'Points' })).toBeTruthy()
  })

  it('shows the Prize column only when a player has a prize', () => {
    draw(ALL_COLUMNS, { prizes: new Map([['a', 'First, $100']]) })
    expect(screen.getByRole('columnheader', { name: 'Prize' })).toBeTruthy()
    cleanup()
    draw()
    expect(screen.queryByRole('columnheader', { name: 'Prize' })).toBeNull()
  })

  it('moves to the opponent when a round cell is pressed', () => {
    draw()
    const first = screen.getByRole('row', { name: /Ada Sample/ })
    fireEvent.click(within(first).getAllByRole('button')[0])
    expect(document.activeElement?.id).toContain('-b')
  })

  it('sets Large text at 17px and marks the highlighted row', () => {
    const { container } = draw(ALL_COLUMNS, { textSize: 'large', highlightId: 'b' })
    expect(container.querySelector('table')?.className).toContain('text-[17px]')
    expect(container.querySelector('[data-highlight="true"]')?.textContent).toContain('Ben Sample')
  })

  it('writes no em or en dash', () => {
    const { container } = draw()
    expect(container.textContent).not.toMatch(/[–—]/)
  })
})

describe('standings helpers', () => {
  it('builds the crosstable CSV with ½', () => {
    const csv = crosstableCsv(rows, games, 'Open', 3)
    expect(csv.split('\n')[0]).toContain('Round 3')
    expect(csv).toContain('2½')
  })
  it('matches typed names by word start', () => {
    expect(nameMatches('Ada Sample', 'sam')).toBe(true)
    expect(nameMatches('Ada Sample', 'zzz')).toBe(false)
  })
})
