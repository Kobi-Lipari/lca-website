// @vitest-environment jsdom
//
// The finish card (WS15 part 5, Scan-L): sharing, export and the crosstable
// link stay closed while a move is left to check, with "Resolve 1 flagged
// move first" (criterion 11); exactly two choices of who can see the game,
// Only me first and chosen, and no Public one (criterion 12); "Keep the
// scoresheet photo with this game" unticked with the deletion day and its
// weekday (Q31); "Keep this game in My games" ticked at first, and unticked,
// Done says to remove the game (criterion 28); the crosstable tick unticked
// (criterion 14); and every change handed to the page through onPatch.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ScannedGameDetail, TournamentGameChoice } from '@domain/contracts'
import { FinishCard } from '@/areas/scanner/components/FinishCard'
import { buildGamePgn } from '@/areas/scanner/gamePgn'

afterEach(cleanup)

const SANS = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']
const FINAL = 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4'

function game(over: Partial<ScannedGameDetail> = {}): ScannedGameDetail {
  return {
    id: 'g-1', memberId: 'm-self', state: 'checked', flagsOpen: 0,
    whiteName: 'Avery Fontenot', blackName: 'Jordan Broussard', whiteRating: 1450, blackRating: 1380,
    eventName: 'Fixture Fall Open', section: 'Open', round: 4, board: 6, playedOn: '2026-10-24', result: '1-0',
    finalFen: FINAL, moveCount: 4, tournamentGameId: 'tg-4', linked: false, shared: false,
    photoKept: false, photoAvailable: true, photoDeletesOn: '2026-10-06', createdAt: '2026-09-06 19:40:00',
    jobId: 'job-1', pages: 1, stage: 'ready', reading: [], notes: [], fixes: [], pgn: null, shareSlug: null,
    linkedAt: null, hiddenByOpponent: false, junior: false, sharingAllowed: true, sheetResult: '1-0',
    suggestedMemberId: null, suggestedGameId: null,
    ...over,
  }
}

const CHOICES: TournamentGameChoice[] = [
  { tournamentGameId: 'tg-4', tournamentId: 't-1', eventName: 'Fixture Fall Open', date: '2026-10-24', dateLabel: 'Sat, Oct 24', section: 'Open', round: 4, board: 6, colour: 'white', memberId: 'm-self', opponentName: 'Jordan Broussard', result: '1-0', linked: false, current: false },
]

function card(over: Partial<ScannedGameDetail> = {}, props: Partial<Parameters<typeof FinishCard>[0]> = {}) {
  const onPatch = vi.fn()
  const onDone = vi.fn()
  const g = game(over)
  render(
    <MemoryRouter>
      <FinishCard
        game={g}
        sans={SANS}
        pgn={buildGamePgn(SANS, { whiteName: g.whiteName, blackName: g.blackName, result: g.result })}
        finalFen={FINAL}
        flagsOpen={g.flagsOpen ?? 0}
        choices={CHOICES}
        onPatch={onPatch}
        onDone={onDone}
        {...props}
      />
    </MemoryRouter>,
  )
  return { onPatch, onDone }
}

const whoCanSee = () => screen.getByRole('group', { name: 'Who can see it' })

describe('the finish card', () => {
  it('says the game is saved, privately, with the final board and the game line', () => {
    card()
    expect(screen.getByRole('heading', { level: 2, name: 'Game saved · In My games · only you' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Final position, Avery Fontenot vs Jordan Broussard' })).toBeTruthy()
    expect(screen.getByText('Fixture Fall Open · Open · Round 4 · Board 6 · Sat, Oct 24')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull()
  })

  it('offers exactly two choices of who can see it, Only me first and chosen, and no Public', () => {
    card()
    const radios = within(whoCanSee()).getAllByRole('radio')
    expect(radios).toHaveLength(2)
    expect(radios.map((r) => r.closest('label')!.textContent)).toEqual([
      'Only meJust you, on any device you log in on',
      'Anyone with the linkNot listed anywhere; whoever has the link can open it',
    ])
    expect((radios[0] as HTMLInputElement).checked).toBe(true)
    expect(document.body.textContent).not.toMatch(/\bPublic\b/)
  })

  it('turns Anyone with the link on through onPatch, and shows the link with Copy link once it is on', () => {
    const { onPatch } = card()
    fireEvent.click(within(whoCanSee()).getByRole('radio', { name: /Anyone with the link/ }))
    expect(onPatch).toHaveBeenCalledWith({ shared: true })
    cleanup()
    card({ shared: true, shareSlug: 'AbCdEfGhIjKlMnOp' })
    expect((screen.getByLabelText("The game's link") as HTMLInputElement).value).toMatch(/\/g\/AbCdEfGhIjKlMnOp$/)
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy()
    expect(screen.getByText('Set it back to Only me at any time and the link stops working.')).toBeTruthy()
  })

  it('closes sharing, export and the crosstable link while a move is left to check (criterion 11)', () => {
    card({ state: 'to_check', flagsOpen: 1 })
    expect(screen.getAllByText(/Resolve 1 flagged move first/).length).toBeGreaterThan(0)
    for (const radio of within(whoCanSee()).getAllByRole('radio')) expect(radio.matches(':disabled')).toBe(true)
    for (const name of ['Download PGN', 'Copy PGN']) expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true)
    for (const name of [/Open in lichess/, /Email/, /Copy & open chess.com/]) {
      expect(screen.getByRole('link', { name }).getAttribute('aria-disabled')).toBe('true')
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBeNull()
    }
    const tick = screen.getByRole('checkbox', { name: /Link this game from both players' Round 4 results/ }) as HTMLInputElement
    expect(tick.disabled).toBe(true)
    expect(screen.getByText('The draft is in My games either way.', { exact: false })).toBeTruthy()
  })

  it('opens every export once nothing is left to check', () => {
    card()
    expect((screen.getByRole('button', { name: 'Download PGN' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByRole('link', { name: /Open in lichess/ }).getAttribute('href')).toBe('https://lichess.org/analysis/pgn/e4_e5_Bc4_Nc6_Qh5_Nf6_Qxf7%23')
    expect(screen.getByRole('link', { name: /Email/ }).getAttribute('href')).toMatch(/^mailto:\?subject=/)
    expect(screen.getByRole('link', { name: /Copy & open chess.com/ }).getAttribute('href')).toBe('https://www.chess.com/analysis')
  })

  it('leaves the photo unticked with the day it is deleted, weekday and all, and keeps the game ticked', () => {
    card()
    const photo = screen.getByRole('checkbox', { name: 'Keep the scoresheet photo with this game' }) as HTMLInputElement
    expect(photo.checked).toBe(false)
    expect(screen.getByText('Otherwise it is deleted on Tue, Oct 6, 30 days after the scan.')).toBeTruthy()
    const keep = screen.getByRole('checkbox', { name: 'Keep this game in My games' }) as HTMLInputElement
    expect(keep.checked).toBe(true)
  })

  it('sends Keep the photo through onPatch, and says Photo not kept once it is gone', () => {
    const { onPatch } = card()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Keep the scoresheet photo with this game' }))
    expect(onPatch).toHaveBeenCalledWith({ keepPhoto: true })
    cleanup()
    card({ photoAvailable: false, photoDeletesOn: null })
    expect(screen.queryByRole('checkbox', { name: 'Keep the scoresheet photo with this game' })).toBeNull()
    expect(screen.getByText('Photo not kept; the moves we read are kept.')).toBeTruthy()
  })

  it('Done keeps the game, and with Keep this game unticked asks the page to remove it (criterion 28)', () => {
    const { onDone } = card()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onDone).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Keep this game in My games' }))
    expect(screen.getByText('Done removes the game and its photo. Export it first if you want a copy.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onDone).toHaveBeenLastCalledWith(false)
  })

  it('starts the crosstable tick unticked, and ticking it asks to link the game', () => {
    const { onPatch } = card({}, { cellCodes: { mine: 'W12', theirs: 'L3' } })
    const tick = screen.getByRole('checkbox', { name: "Link this game from both players' Round 4 results (W12 and L3)" }) as HTMLInputElement
    expect(tick.checked).toBe(false)
    expect(screen.getByText('Anyone who opens the results page can play it through.')).toBeTruthy()
    fireEvent.click(tick)
    expect(onPatch).toHaveBeenCalledWith({ linked: true })
  })

  it("gives a junior's game no share link or crosstable link without a guardian's OK", () => {
    card({ junior: true, sharingAllowed: false })
    expect((within(whoCanSee()).getByRole('radio', { name: /Anyone with the link/ }) as HTMLInputElement).disabled).toBe(true)
    expect(screen.getAllByText("Sharing a junior's game needs a guardian's OK").length).toBe(2)
    expect((screen.getByRole('checkbox', { name: /Link this game/ }) as HTMLInputElement).disabled).toBe(true)
  })

  it("lets a guardian say whose game it is, and points to the child's when the sheet does", () => {
    const { onPatch } = card({ suggestedMemberId: 'm-child' }, {
      profiles: [
        { memberId: 'm-self', name: 'Avery', self: true, junior: false, sharingAllowed: true },
        { memberId: 'm-child', name: 'Lena', self: false, junior: true, sharingAllowed: false },
      ],
    })
    const whose = screen.getByRole('group', { name: 'Whose game is it?' })
    expect(within(whose).getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual(['You', 'Lena'])
    expect(screen.getByText("This looks like Lena's game")).toBeTruthy()
    fireEvent.click(within(whose).getByRole('radio', { name: 'Lena' }))
    expect(onPatch).toHaveBeenCalledWith({ memberId: 'm-child' })
  })

  it('says a change is saving, and a failure in words with Download PGN still live', () => {
    card({}, { saving: true })
    expect(screen.getByText('Saving your change…')).toBeTruthy()
    cleanup()
    card({}, { error: "Couldn't save. Your game is still here; try again" })
    expect(screen.getByRole('alert').textContent).toContain("Couldn't save. Your game is still here; try again")
    expect((screen.getByRole('button', { name: 'Download PGN' }) as HTMLButtonElement).disabled).toBe(false)
  })
})
