// @vitest-environment jsdom
// Keyboard-first result entry (the console, consoleOutbox on): one board in the tab order, arrow keys move between
// boards, 1 / 0 / D / Delete set the result, and the next board still waiting is selected after each result. Typing
// in a field, or with Ctrl, Alt or Meta held, never sets a result; a bye board takes none; with the keyboard off
// nothing changes. The shortcuts are written above the boards.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ResultsEntry } from '@/areas/live'
import type { ApiTournamentGame } from '@/lib/api'

afterEach(cleanup)

const g = (n: number, over: Partial<ApiTournamentGame> = {}): ApiTournamentGame => ({
  id: `g${n}`, tournament_id: 'e1', round: 1, board: n, section: 'Open', white_member_id: `w${n}`, black_member_id: `b${n}`,
  white_name: `White ${n}`, black_name: `Black ${n}`, result: 'pending', ...over,
} as ApiTournamentGame)

function draw(games: ApiTournamentGame[], keyboard = true) {
  const onResult = vi.fn()
  render(<MemoryRouter><ResultsEntry games={games} sections={['Open']} onResult={onResult} savedGameId={null} keyboard={keyboard} /></MemoryRouter>)
  const rows = screen.getAllByRole('row').slice(1)
  return { onResult, rows }
}

describe('keyboard result entry', () => {
  it('puts one board in the tab order and writes the shortcuts above the boards', () => {
    const { rows } = draw([g(1), g(2), g(3)])
    expect(rows.map((r) => r.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
    expect(document.getElementById('result-keys')?.textContent).toMatch(/1.*White wins.*0.*Black wins.*D.*draw.*Delete.*N.*next board waiting/s)
    expect(rows[0].getAttribute('aria-describedby')).toBe('result-keys')
  })

  it('sets 1-0, 0-1, a draw and a clear from the keys, and moves to the next board still waiting', () => {
    const { onResult, rows } = draw([g(1), g(2, { result: '1-0' }), g(3), g(4)])
    rows[0].focus()
    fireEvent.keyDown(rows[0], { key: '1' })
    expect(onResult).toHaveBeenLastCalledWith('g1', '1-0')
    expect(document.activeElement).toBe(rows[2]) // board 2 already has a result
    fireEvent.keyDown(rows[2], { key: '0' })
    expect(onResult).toHaveBeenLastCalledWith('g3', '0-1')
    expect(document.activeElement).toBe(rows[3])
    fireEvent.keyDown(rows[3], { key: 'd' })
    expect(onResult).toHaveBeenLastCalledWith('g4', '1/2-1/2')
    fireEvent.keyDown(rows[3], { key: 'Delete' })
    expect(onResult).toHaveBeenLastCalledWith('g4', 'pending')
    // The active board follows focus, so it is the one in the tab order.
    expect(rows.map((r) => r.getAttribute('tabindex'))).toEqual(['-1', '-1', '0', '-1'].map((v, i) => (document.activeElement === rows[i] ? '0' : '-1')))
  })

  it('moves with the arrow keys, Home and End, and N jumps to the next board waiting', () => {
    const { rows } = draw([g(1), g(2, { result: '1-0' }), g(3), g(4, { result: '0-1' })])
    rows[0].focus()
    fireEvent.keyDown(rows[0], { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows[1])
    fireEvent.keyDown(rows[1], { key: 'ArrowUp' })
    expect(document.activeElement).toBe(rows[0])
    fireEvent.keyDown(rows[0], { key: 'End' })
    expect(document.activeElement).toBe(rows[3])
    fireEvent.keyDown(rows[3], { key: 'Home' })
    expect(document.activeElement).toBe(rows[0])
    fireEvent.keyDown(rows[0], { key: 'n' })
    expect(document.activeElement).toBe(rows[2])
    fireEvent.keyDown(rows[2], { key: 'ArrowDown' })
    fireEvent.keyDown(rows[3], { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows[3]) // stops at the last board
  })

  it('ignores keys typed in a field or with a modifier held, and a bye board takes no result', () => {
    const { onResult, rows } = draw([g(1), g(2, { black_member_id: null, result: 'bye' })])
    const menu = screen.getByLabelText('More results for board 1')
    fireEvent.keyDown(menu, { key: '1' })
    fireEvent.keyDown(rows[0], { key: '1', ctrlKey: true })
    fireEvent.keyDown(rows[0], { key: '1', metaKey: true })
    fireEvent.keyDown(rows[0], { key: '1', altKey: true })
    fireEvent.keyDown(rows[1], { key: '1' })
    expect(onResult).not.toHaveBeenCalled()
    expect(rows[1].getAttribute('aria-keyshortcuts')).toBeNull()
  })

  it('does nothing, and draws no help, with the keyboard off', () => {
    const { onResult, rows } = draw([g(1)], false)
    expect(rows[0].getAttribute('tabindex')).toBeNull()
    fireEvent.keyDown(rows[0], { key: '1' })
    expect(onResult).not.toHaveBeenCalled()
    expect(document.getElementById('result-keys')).toBeNull()
  })
})
