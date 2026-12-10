// @vitest-environment jsdom
//
// Fixing a misread (WS15 part 4, Scan-K): any move, flagged or not, opens
// the fix panel; it shows the cell cut from the photo with what was written,
// the board before the move, the candidates ranked by whether the later
// moves still work with their reasons, and "Something else? Type the move";
// Confirm works every later move out again in the browser with the moves
// before it forced (forcedSans); Undo last change puts the game back as it
// was; and the same fixes replayed on another device give the same game
// (criterion 10). Also the panel's states: Updating with role="status",
// Failure with Undo, No candidate fits, Many flags with the stepper, Skipped,
// and the bottom sheet that scrolls inside itself on a phone.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FixPanel, FixPanelIdle } from '@/areas/scanner/components/FixPanel'
import { ReviewPanes } from '@/areas/scanner/components/ReviewPanes'
import { cellsForMoves, flagSummary, rankFixCandidates, reviewMoves, writtenWords, type PlacedCell } from '@/areas/scanner/reviewModel'
import { applyFix, replayFixes, startSnapshot, summarize, type DecodeFn, type ReviewFix } from '@/areas/scanner/reviewSession'
import { decoded, smudgedMate, syncDecode } from './helpers/scanReview'

afterEach(cleanup)

const PHOTOS = [{ page: 1, url: 'blob:fixture/page-1', width: 1200, height: 1600 }]
const sans = () => [...document.querySelectorAll('[data-slot="move-list"] tbody button')].map((b) => b.querySelector('.font-semibold')!.textContent)
const moveButton = (ply: number) => document.querySelector<HTMLButtonElement>(`[data-slot="move-list"] button[data-ply="${ply}"]`)!
const panel = () => document.querySelector<HTMLElement>('[data-slot="fix-panel"]')

function review(props: Partial<Parameters<typeof ReviewPanes>[0]> = {}, scanOptions: Parameters<typeof smudgedMate>[0] = {}) {
  const { scan, initial } = decoded(smudgedMate(scanOptions))
  const onFixesChange = vi.fn()
  const utils = render(
    <ReviewPanes scan={scan} initial={initial} photos={PHOTOS} details={{}} decode={syncDecode} onFixesChange={onFixesChange} {...props} />,
  )
  return { ...utils, scan, initial, onFixesChange }
}

async function confirmTyped(text: string) {
  const box = within(panel()!)
  fireEvent.change(box.getByLabelText('Something else? Type the move'), { target: { value: text } })
  fireEvent.submit(box.getByLabelText('Something else? Type the move').closest('form')!)
  await act(async () => {
    fireEvent.click(box.getByRole('button', { name: /^Confirm/ }))
  })
}

describe('opening the fix panel', () => {
  it('opens for any move, flagged or not, with what was written and the board before it', () => {
    review()
    fireEvent.click(moveButton(2))
    const open = panel()!
    expect(within(open).getByRole('heading', { name: 'Fix move 1 · Black' })).toBeTruthy()
    expect(open.querySelector('[data-slot="fix-written"]')!.textContent).toBe('Written on the sheet: “e5”.')
    expect(within(open).getByRole('img', { name: 'Board before move 1, Black' })).toBeTruthy()
    expect(within(open).getByRole('img', { name: 'The cell for move 1, Black, cut from your photo' })).toBeTruthy()

    fireEvent.click(moveButton(5))
    expect(within(panel()!).getByRole('heading', { name: 'Fix move 3 · White' })).toBeTruthy()
    expect(panel()!.querySelector('[data-slot="fix-written"]')!.textContent).toBe('Smudged on the sheet: “Qh6”.')
  })

  it('crops the cell from the photo at the cell\'s place', () => {
    review()
    fireEvent.click(moveButton(5))
    const crop = panel()!.querySelector<HTMLElement>('[data-slot="fix-crop"]')!
    expect(crop.style.backgroundImage).toContain('blob:fixture/page-1')
    expect(crop.style.backgroundSize).not.toBe('')
  })

  it('works without a photo or a place: the writing in words, no crop', () => {
    review({ photos: null }, { places: false })
    fireEvent.click(moveButton(5))
    expect(panel()!.querySelector('[data-slot="fix-crop"]')).toBeNull()
    expect(panel()!.querySelector('[data-slot="fix-written"]')!.textContent).toBe('Smudged on the sheet: “Qh6”.')
  })

  it('lists the candidates as radio buttons, best first, each with its reason', () => {
    review()
    fireEvent.click(moveButton(5))
    const group = within(panel()!).getByRole('group', { name: 'Which move is it?' })
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[]
    expect(radios[0]!.value).toBe('Qh5')
    expect(radios[0]!.checked).toBe(true)
    const first = radios[0]!.closest('label')!
    expect(first.textContent).toContain('Qh5 · Queen to h5')
    expect(first.textContent).toContain('Our reading')
    expect(first.textContent).toContain('Legal here, and every later move still works')
    expect(first.className).toContain('min-h-11')
    expect(radios[1]!.closest('label')!.textContent).toMatch(/Legal here, but then /)
  })

  it('names what the sheet shows in words for each kind of cell', () => {
    const cell = (c: Partial<PlacedCell>) => ({ raw: 'Qd7', confidence: 'high', ...c }) as PlacedCell
    expect(writtenWords(null)).toBe('Blank on the sheet.')
    expect(writtenWords(cell({ raw: ' ' }))).toBe('Blank on the sheet.')
    expect(writtenWords(cell({ struck: true }))).toBe('Crossed out on the sheet: “Qd7”.')
    expect(writtenWords(cell({ confidence: 'low' }))).toBe('Smudged on the sheet: “Qd7”.')
    expect(writtenWords(cell({}))).toBe('Written on the sheet: “Qd7”.')
  })
})

describe('Confirm and Undo last change', () => {
  it('works every later move out again from a changed move, and Undo puts the game back', async () => {
    const { onFixesChange } = review()
    expect(sans()).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])

    fireEvent.click(moveButton(5))
    await confirmTyped('qf3')

    // Everything before move 3 is kept; 3. Qf3 is the member's; the rest is worked out again.
    expect(sans()).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qf3', 'Nf6', 'Bxf7+'])
    expect(moveButton(5).getAttribute('data-state')).toBe('you-checked')
    expect(panel()).toBeNull()
    const [fixes, summary] = onFixesChange.mock.lastCall!
    expect(fixes).toEqual([{ kind: 'move', ply: 5, san: 'Qf3' }])
    expect(summary.sans).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qf3', 'Nf6', 'Bxf7+'])

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }))
    })
    expect(sans()).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])
    expect(moveButton(5).getAttribute('data-state')).toBe('check-this')
    expect(onFixesChange.mock.lastCall![0]).toEqual([])
  })

  it('confirms the move already there without working the game out again', async () => {
    const decode = vi.fn(syncDecode)
    const { onFixesChange } = review({ decode })
    fireEvent.click(moveButton(5))
    await act(async () => {
      fireEvent.click(within(panel()!).getByRole('button', { name: 'Confirm Qh5' }))
    })
    expect(decode).not.toHaveBeenCalled()
    expect(moveButton(5).getAttribute('data-state')).toBe('you-checked')
    expect(onFixesChange.mock.lastCall![1].flagsOpen).toBe(1)
  })

  it('replays the same fixes to the same game on another device', async () => {
    const { scan, initial } = decoded(smudgedMate())
    const fixes: ReviewFix[] = [{ kind: 'move', ply: 5, san: 'Qf3' }, { kind: 'move', ply: 4, san: 'Nc6' }, { kind: 'keep-result' }]
    let here = initial
    for (const fix of fixes) here = await applyFix(here, scan, fix, syncDecode)
    const there = await replayFixes(scan, fixes, syncDecode)
    expect(there.game.moves.map((m) => m.san)).toEqual(here.game.moves.map((m) => m.san))
    expect([...there.fixed]).toEqual([...here.fixed])
    expect(there.resultKept).toBe(true)
    // Fixing move 2… Nc6 dropped the later fix to move 3, since the rest was worked out again.
    expect([...here.fixed]).toEqual([4])
    expect(summarize(there).sans).toEqual(here.game.moves.map((m) => m.san))
  })

  it('cuts the game at a move, keeping the moves before it', async () => {
    const { onFixesChange } = review()
    fireEvent.click(moveButton(5))
    await act(async () => {
      fireEvent.click(within(panel()!).getByRole('button', { name: 'Cut the game here · keeps moves 1 to 2' }))
    })
    expect(sans()).toEqual(['e4', 'e5', 'Bc4', 'Nc6'])
    expect(onFixesChange.mock.lastCall![0]).toEqual([{ kind: 'cut', ply: 5 }])
    const cut = await applyFix(startSnapshot(decoded(smudgedMate()).game), decoded(smudgedMate()).scan, { kind: 'cut', ply: 5 }, syncDecode)
    expect(cut.cutAt).toBe(5)
    expect(cut.game.truncatedAtPly).toBeUndefined()
  })
})

describe('the panel\'s states', () => {
  it('says it is updating the rest of the game in a status region while the decoder works', async () => {
    let finish!: () => void
    const slow: DecodeFn = (scan, forced) => new Promise((resolve) => {
      finish = () => void syncDecode(scan, forced).then(resolve)
    })
    review({ decode: slow })
    fireEvent.click(moveButton(5))
    await confirmTyped('qf3')
    const status = panel()!.querySelector('[data-slot="fix-status"]')!
    expect(status.getAttribute('role')).toBe('status')
    expect(status.textContent).toContain('Updating the rest of the game…')
    expect(within(panel()!).getByRole('button', { name: /^Confirm/ }).hasAttribute('disabled')).toBe(true)
    await act(async () => finish())
    expect(sans()[4]).toBe('Qf3')
  })

  it('shows a failure in words, keeps the game as it was, and offers Undo', async () => {
    let fail = false
    const flaky: DecodeFn = async (scan, forced) => {
      if (fail) throw new Error('worker stopped')
      return syncDecode(scan, forced)
    }
    review({ decode: flaky })
    fireEvent.click(moveButton(4))
    await confirmTyped('nf6')
    expect(sans()[3]).toBe('Nf6')
    fail = true
    fireEvent.click(moveButton(5))
    await confirmTyped('qf3')
    const alert = within(panel()!).getByRole('alert')
    expect(alert.textContent).toContain("Couldn't update the rest of the game. Nothing changed")
    expect(sans()[4]).not.toBe('Qf3')
    await act(async () => {
      fireEvent.click(within(alert).getByRole('button', { name: 'Undo last change' }))
    })
    expect(sans()[3]).toBe('Nc6')
  })

  it('says when no candidate fits every later move', () => {
    const { scan, game } = decoded(smudgedMate())
    const move = { ...game.moves[4]!, san: 'Ba6', alternatives: [{ san: 'Ba6', score: 0.5 }] }
    const candidates = rankFixCandidates(game, move, null)
    render(<FixPanel move={move} cell={cellsForMoves(scan, game)[4]!.cell} photo={null} candidates={candidates} onConfirm={() => {}} />)
    expect(document.querySelector('[data-slot="fix-none-fits"]')!.textContent).toBe(
      'No candidate fits every later move. Type the move, or cut the game here.',
    )
    render(<FixPanel move={move} cell={null} photo={null} candidates={[]} onConfirm={() => {}} />)
    expect(document.querySelectorAll('[data-slot="fix-none-fits"]')).toHaveLength(2)
  })

  it('offers Skip for now, and the skipped move still reads Check this, counted apart', () => {
    review()
    fireEvent.click(moveButton(5))
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Skip for now' }))
    expect(panel()).toBeNull()
    expect(within(moveButton(5)).getByText('Check this · skipped')).toBeTruthy()
    expect(document.querySelector('[data-slot="review-summary"]')!.textContent).toBe('Check · 1 move left · 1 skipped')
    fireEvent.click(moveButton(5))
    expect(panel()!.textContent).toContain('You skipped this one for now. Sharing stays closed until it is checked.')
  })

  it('with many flags, walks through them one by one, and moves on only when asked', async () => {
    review({}, { threeFlags: true })
    const idle = document.querySelector<HTMLElement>('[data-slot="fix-panel-idle"]')!
    expect(idle.textContent).toContain('Check · 3 moves left')
    fireEvent.click(within(idle).getByRole('button', { name: 'Walk through them one by one' }))
    expect(panel()!.querySelector('[data-slot="fix-walk"]')!.textContent).toBe('Check 1 of 3')
    expect(within(panel()!).getByRole('heading', { name: 'Fix move 1 · White' })).toBeTruthy()

    await act(async () => {
      fireEvent.click(within(panel()!).getByRole('button', { name: 'Confirm e4' }))
    })
    // Confirmed, and still on the same move until Next is pressed.
    expect(panel()!.querySelector('[data-slot="fix-walk"]')!.textContent).toBe('Check 1 of 3')
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Next' }))
    expect(panel()!.querySelector('[data-slot="fix-walk"]')!.textContent).toBe('Check 2 of 3')
    expect(within(panel()!).getByRole('heading', { name: 'Fix move 2 · Black' })).toBeTruthy()
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Previous' }))
    expect(panel()!.querySelector('[data-slot="fix-walk"]')!.textContent).toBe('Check 1 of 3')
  })

  it('says there is nothing to check once every flag is gone', () => {
    const { scan, game } = decoded(smudgedMate())
    const fixed = new Set([4, 5])
    const summary = flagSummary(reviewMoves(game, fixed, new Set(), cellsForMoves(scan, game)))
    render(<FixPanelIdle summary={summary} />)
    expect(screen.getByText('Nothing to check. Tap any move to change it.')).toBeTruthy()
  })

  it('opens as a bottom sheet that scrolls inside itself on a phone, with the board held at the top', () => {
    review({ layout: 'phone' })
    fireEvent.click(moveButton(5))
    const sheet = document.querySelector<HTMLElement>('[data-slot="fix-sheet"]')!
    expect(sheet.className).toContain('fixed')
    expect(sheet.className).toContain('bottom-0')
    const scroller = within(sheet).getByRole('region', { name: 'Fix a move' })
    expect(within(scroller).getByRole('heading', { name: 'Fix move 3 · White' })).toBeTruthy()
    expect(scroller.getAttribute('data-slot')).toBe('scroll-panel')
    expect(scroller.className).toContain('max-h-[60vh]')
    // The board before the move is held at the top, not repeated in the sheet.
    expect(within(sheet).queryByRole('img', { name: /^Board before/ })).toBeNull()
    const held = document.querySelector<HTMLElement>('[data-slot="held-board"]')!
    expect(held.className).toContain('sticky')
    expect(within(held).getByRole('img', { name: 'Board before move 3, White' })).toBeTruthy()
  })
})
