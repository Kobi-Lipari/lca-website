// @vitest-environment jsdom
//
// The tournament picker (WS15 part 7, Scan-Q): every tournament game the
// member or a child they look after played or is playing, newest tournament
// first and, in each, the game being played now, or else the latest, first
// (criterion 14); the reading's match asked as "Is this Round 4, Board 6,
// vs ...?" with Yes and Pick the board; the crosstable tick unticked, with
// "Link this game from both players' Round 4 results (W12 and L3)", closed
// while a move is left to check, for a junior's game without a guardian's
// OK and for a tournament game already linked; and No match in words.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TournamentGameChoice } from '@domain/contracts'
import { TournamentGamePicker } from '@/areas/scanner/components/TournamentGamePicker'
import { choiceWords, groupChoices } from '@/areas/scanner/myGamesModel'

afterEach(cleanup)

function choice(id: string, over: Partial<TournamentGameChoice>): TournamentGameChoice {
  return {
    tournamentGameId: id, tournamentId: 't-new', eventName: 'Fixture Winter Open', date: '2026-12-05', dateLabel: 'Sat, Dec 5',
    section: 'Open', round: 1, board: 1, colour: 'white', memberId: 'm-self', opponentName: 'Sam Thibodeaux', result: '1-0',
    linked: false, current: false, ...over,
  }
}

// In the server's order: newest event first, and in each the latest round first.
const CHOICES: TournamentGameChoice[] = [
  choice('tg-w3', { round: 3, board: 2, result: 'pending', current: true, opponentName: 'Riley Hebert' }),
  choice('tg-w2', { round: 2, board: 6, result: '0-1', colour: 'black', opponentName: 'Drew Savoie' }),
  choice('tg-w1', { round: 1, board: 9, result: '1/2-1/2' }),
  choice('tg-f4', { tournamentId: 't-old', eventName: 'Fixture Fall Open', date: '2026-10-24', dateLabel: 'Sat, Oct 24', round: 4, board: 6, opponentName: 'Jordan Broussard', linked: true }),
  choice('tg-k1', { tournamentId: 't-kid', eventName: 'Fixture Scholastic', date: '2026-09-12', dateLabel: 'Sat, Sep 12', memberId: 'm-child', round: 1, board: 12, opponentName: 'Morgan Guidry', result: '0-1' }),
]

function picker(props: Partial<Parameters<typeof TournamentGamePicker>[0]> = {}) {
  const onTie = vi.fn()
  const onLink = vi.fn()
  render(<TournamentGamePicker choices={CHOICES} tiedId={null} linked={false} flagsOpen={0} onTie={onTie} onLink={onLink} {...props} />)
  return { onTie, onLink }
}

const select = () => screen.getByLabelText('Which tournament game is this?') as HTMLSelectElement

describe('the choices', () => {
  it('lists every tournament newest first, the game being played now first in each', () => {
    picker()
    const groups = [...select().querySelectorAll('optgroup')]
    expect(groups.map((g) => g.label)).toEqual(['Fixture Winter Open', 'Fixture Fall Open', 'Fixture Scholastic'])
    expect([...groups[0]!.querySelectorAll('option')].map((o) => o.value)).toEqual(['tg-w3', 'tg-w2', 'tg-w1'])
    expect(groups[0]!.querySelector('option')!.textContent).toBe('Round 3 · Board 2 · vs Riley Hebert · Sat, Dec 5 · playing now')
    expect(select().options[0]!.textContent).toBe('Not a tournament game')
  })

  it('puts the current game first even where the server left a later round above it', () => {
    const grouped = groupChoices([choice('a', { round: 5 }), choice('b', { round: 4, current: true })])
    expect(grouped[0]!.games.map((g) => g.tournamentGameId)).toEqual(['b', 'a'])
  })

  it('says each game in words, its result from the player’s side and whether it is already linked', () => {
    expect(choiceWords(CHOICES[1]!)).toBe('Round 2 · Board 6 · vs Drew Savoie · Sat, Dec 5 · won')
    expect(choiceWords(CHOICES[2]!)).toBe('Round 1 · Board 9 · vs Sam Thibodeaux · Sat, Dec 5 · drew')
    expect(choiceWords(CHOICES[3]!)).toBe('Round 4 · Board 6 · vs Jordan Broussard · Sat, Oct 24 · won · already on the crosstable')
  })

  it('ties a game, live or past, a child’s included, and unties it', () => {
    const { onTie } = picker()
    fireEvent.change(select(), { target: { value: 'tg-k1' } })
    expect(onTie).toHaveBeenLastCalledWith('tg-k1')
    fireEvent.change(select(), { target: { value: 'tg-w3' } })
    expect(onTie).toHaveBeenLastCalledWith('tg-w3')
    cleanup()
    const again = picker({ tiedId: 'tg-w2' })
    fireEvent.change(select(), { target: { value: '' } })
    expect(again.onTie).toHaveBeenLastCalledWith(null)
  })

  it('asks about the reading’s match, with Yes and Pick the board', () => {
    const { onTie } = picker({ suggestedId: 'tg-w2' })
    const asked = document.querySelector<HTMLElement>('[data-slot="picker-suggestion"]')!
    expect(asked.textContent).toContain('Is this Round 2, Board 6, vs Drew Savoie?')
    fireEvent.click(within(asked).getByRole('button', { name: 'Yes' }))
    expect(onTie).toHaveBeenCalledWith('tg-w2')
    fireEvent.click(within(asked).getByRole('button', { name: 'Pick the board' }))
    expect(document.activeElement).toBe(select())
  })

  it('says there is no cell to add it from when the member has no tournament games', () => {
    picker({ choices: [] })
    expect(screen.getByText("This event isn't on LCA's site, so there is no cell to add it from. It is still saved.")).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('says it is loading, and a failure with Try again', () => {
    picker({ choices: null })
    expect(screen.getByRole('status').textContent).toContain('Loading your tournament games')
    cleanup()
    const onRetry = vi.fn()
    picker({ choices: null, failed: true, onRetry })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })
})

describe('the crosstable tick', () => {
  const tick = () => screen.getByRole('checkbox', { name: /^Link this game from both players' Round/ }) as HTMLInputElement

  it('shows once the game is tied, unticked, with the codes of both cells where known', () => {
    const { onLink } = picker({ tiedId: 'tg-w2', cellCodes: { mine: 'W12', theirs: 'L3' } })
    expect(tick().checked).toBe(false)
    expect(screen.getByRole('checkbox', { name: "Link this game from both players' Round 2 results (W12 and L3)" })).toBeTruthy()
    expect(screen.getByText('Anyone who opens the results page can play it through.')).toBeTruthy()
    fireEvent.click(tick())
    expect(onLink).toHaveBeenCalledWith(true)
  })

  it('is not there before the game is tied', () => {
    picker()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('is closed while a move is left to check', () => {
    picker({ tiedId: 'tg-w2', flagsOpen: 1 })
    expect(tick().disabled).toBe(true)
    expect(screen.getByText('Resolve 1 flagged move first')).toBeTruthy()
  })

  it("is closed for a junior's game without a guardian's OK", () => {
    picker({ tiedId: 'tg-k1', linkBlocked: "Sharing a junior's game needs a guardian's OK" })
    expect(tick().disabled).toBe(true)
    expect(screen.getByText("Sharing a junior's game needs a guardian's OK")).toBeTruthy()
  })

  it('is closed for a tournament game that already has a linked game', () => {
    picker({ tiedId: 'tg-f4' })
    expect(tick().disabled).toBe(true)
    expect(screen.getByText('This game is already on the crosstable')).toBeTruthy()
  })

  it('takes a linked game off when unticked', () => {
    const { onLink } = picker({ tiedId: 'tg-w2', linked: true })
    expect(tick().checked).toBe(true)
    fireEvent.click(tick())
    expect(onLink).toHaveBeenCalledWith(false)
  })
})
