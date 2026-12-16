// @vitest-environment jsdom
//
// The US Chess upload card: per section a Time control box and a Players
// choice, each tied to its label, with the rating system shown in words and
// not chosen; warnings under their own heading that leave the download
// buttons alone; and problems that stop them. Every name and ID here is
// made up.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiRatingReport } from '@/lib/api'

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  adminUpdateTournament: vi.fn(async () => ({})),
}))

const { UsChessUploadPanel } = await import('@/areas/events/components/UsChessUploadPanel')

afterEach(cleanup)

const report = (over: Partial<ApiRatingReport> = {}): ApiRatingReport => ({
  tournament: { name: 'Sample Winter Open', startDate: '2026-10-17', endDate: '2026-10-18', location: 'Kenner, LA', rounds: 2, timeControl: 'G/90;d5' },
  sections: [
    {
      name: 'Open', timeControl: 'G/90;d5', gradeMin: null, gradeMax: null,
      players: [
        { pairingNum: 1, name: 'Player One', uscfId: '12345678', state: null, preRating: 1500, score: 1, rounds: [{ round: 1, code: 'W', opponentPairingNum: 2, color: 'W' }] },
        { pairingNum: 2, name: 'Player Two', uscfId: '23456789', state: null, preRating: 1400, score: 0, rounds: [{ round: 1, code: 'L', opponentPairingNum: 1, color: 'B' }] },
      ],
    },
    {
      name: 'K-5', timeControl: 'G/20;d5', gradeMin: 0, gradeMax: 5,
      players: [
        { pairingNum: 1, name: 'Player Three', uscfId: '34567890', state: null, preRating: null, score: 1, rounds: [{ round: 1, code: 'W', opponentPairingNum: 2, color: 'B' }] },
        { pairingNum: 2, name: 'Player Four', uscfId: '45678901', state: null, preRating: null, score: 0, rounds: [{ round: 1, code: 'L', opponentPairingNum: 1, color: 'W' }] },
      ],
    },
  ],
  validationErrors: [],
  warnings: [],
  upload: {
    settings: { affiliateId: 'A6012345' },
    suggested: { chiefTdId: '87654321', chiefTdName: 'Sample Director', assistantTdId: '', otherTdIds: '', city: 'Kenner', state: 'LA', zip: '70065' },
  },
  ...over,
})

function draw(r: ApiRatingReport = report()) {
  render(<UsChessUploadPanel tournamentId="sample-event" report={r} canEdit />)
  return screen.getByText('Upload files for US Chess').closest<HTMLElement>('[data-slot="us-chess-upload"]')!
}

const sectionCard = (card: HTMLElement, name: string) =>
  [...card.querySelectorAll<HTMLElement>('[data-slot="us-chess-section"]')].find((f) => f.querySelector('legend')?.textContent === name)!

const downloadButtons = (card: HTMLElement) =>
  within(card).getAllByRole('button').filter((b) => /Download all three|\.DBF$/.test(b.textContent ?? ''))

describe('the US Chess upload card', () => {
  it('gives each section a Time control box and a Players choice, tied to their labels', () => {
    const card = draw()
    const open = sectionCard(card, 'Open')
    const tc = within(open).getByLabelText('Time control') as HTMLInputElement
    expect(tc.value).toBe('G/90;d5')
    const players = within(open).getByLabelText('Players') as HTMLSelectElement
    expect([...players.options].map((o) => o.textContent)).toEqual([
      'Non-scholastic', 'Scholastic', 'JTP primary (Pre-K to grade 3)', 'JTP K-12 in school',
    ])
    expect(players.value).toBe('N')
    // A grade-limited section starts as Scholastic.
    expect((within(sectionCard(card, 'K-5')).getByLabelText('Players') as HTMLSelectElement).value).toBe('S')
    expect(within(card).getByLabelText("Other assistant TDs' US Chess IDs (optional)")).toBeTruthy()
    expect(within(card).queryByLabelText(/Scholastic event/)).toBeNull()
    expect(within(card).queryByText(/Crosstable mailed to/)).toBeNull()
  })

  it('shows the rating system in words, read from the time control, and offers no choice of it', () => {
    const card = draw()
    const open = sectionCard(card, 'Open')
    const words = (el: HTMLElement) => el.querySelector('[data-slot="us-chess-rated-as"]')!.textContent
    expect(words(open)).toBe('90 min each + 5 sec delay. Rated as: Regular')
    expect(words(sectionCard(card, 'K-5'))).toBe('20 min each + 5 sec delay. Rated as: Quick')
    expect(within(open).queryByLabelText(/Rated as/)).toBeNull()
    expect(within(open).getAllByRole('combobox')).toHaveLength(1)
    fireEvent.change(within(open).getByLabelText('Time control'), { target: { value: 'G/45;d5' } })
    expect(words(open)).toBe('45 min each + 5 sec delay. Rated as: Dual (regular and quick)')
  })

  it('shows warnings apart, under their own heading, and leaves the download buttons on', () => {
    const card = draw(report({ warnings: ['K-5 has no played game, so it is left out of the report.'] }))
    const box = card.querySelector<HTMLElement>('[data-slot="us-chess-warnings"]')!
    expect(within(box).getByText('Check before you upload')).toBeTruthy()
    expect(within(box).getByText('These do not stop the download.')).toBeTruthy()
    expect(within(box).getByText('K-5 has no played game, so it is left out of the report.')).toBeTruthy()
    expect(card.querySelector('[data-slot="us-chess-problems"]')).toBeNull()
    expect(downloadButtons(card)).toHaveLength(4)
    for (const b of downloadButtons(card)) expect((b as HTMLButtonElement).disabled).toBe(false)
  })

  it('lists problems in words and turns the download buttons off until they are fixed', () => {
    const card = draw()
    const tc = within(sectionCard(card, 'Open')).getByLabelText('Time control')
    fireEvent.change(tc, { target: { value: 'Slow' } })
    const problems = card.querySelector<HTMLElement>('[data-slot="us-chess-problems"]')!
    expect(within(problems).getByText('Fix these to make the files:')).toBeTruthy()
    expect(problems.textContent).toContain('Open: the time control "Slow" cannot be read.')
    for (const b of downloadButtons(card)) expect((b as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(tc, { target: { value: 'G/60+30' } })
    expect(card.querySelector('[data-slot="us-chess-problems"]')).toBeNull()
    for (const b of downloadButtons(card)) expect((b as HTMLButtonElement).disabled).toBe(false)
  })

  it('a problem the server found turns the buttons off as well', () => {
    const card = draw(report({ validationErrors: ['No section has a played game yet, so there is nothing to report to US Chess.'] }))
    for (const b of downloadButtons(card)) expect((b as HTMLButtonElement).disabled).toBe(true)
    expect(within(card).getByText('Fix the problems listed below first.')).toBeTruthy()
  })

  it('says the files follow the published 2C format, in words with no dashes and no "we"', () => {
    const card = draw()
    const text = card.textContent ?? ''
    expect(text).toContain("These files follow US Chess's published 2C upload format. If the upload refuses a file, send the exact message it shows to the site team.")
    expect(text).not.toMatch(/[–—]/)
    expect(text).not.toMatch(/\bwe\b/i)
  })
})
