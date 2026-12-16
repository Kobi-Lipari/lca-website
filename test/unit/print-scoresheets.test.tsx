// @vitest-environment jsdom
//
// test/unit/print-scoresheets.test.tsx
//
// The print page's Scoresheets and Blank scoresheets (WS15 part 8,
// criterion 24), behind scanner2:
// - with scanner2 off, What to print lists today's four sheets and nothing
//   else, and ?what=scoresheets draws no scoresheet;
// - with it on, Scoresheets prints, for a round and section, one sheet for
//   each player of each board (a bye has none), the header typed with the
//   round's date and its weekday and the time control, the result boxes,
//   no QR code, and the page's own heading kept off the paper;
// - before a round is paired it reads "Print after Round 2 is published",
//   with the blank sheet still there;
// - Blank scoresheets prints one sheet with the event typed and the rest to
//   write in.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ scanner2: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get scanner2() {
        return flags.scanner2
      },
    },
  }
})
const api = vi.hoisted(() => ({ getTournament: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentPrintPage } = await import('@/pages/TournamentPrintPage')

const TOURNAMENT = {
  id: 'fx-t-sheets',
  name: 'Fixture Fall Open',
  date: '2026-10-24',
  rounds: 3,
  status: 'active',
  is_visible: 1,
  time_control: 'G/90+30',
  sections: [{ name: 'Open' }, { name: 'U1200' }],
  round_schedule: [
    { round: 1, date: '2026-10-24', time: '10:00' },
    { round: 2, date: '2026-10-24', time: '15:00' },
    { round: 3, date: '2026-10-25', time: '09:00' },
  ],
}

const game = (id: string, section: string, board: number, white: [string, string, number | null], black: [string, string, number | null] | null, result = 'pending') => ({
  id, tournament_id: 'fx-t-sheets', round: 1, board, section, result,
  white_member_id: white[0], white_name: white[1], white_rating: white[2],
  black_member_id: black?.[0] ?? null, black_name: black?.[1], black_rating: black?.[2] ?? null,
})

const PAIRINGS = [
  game('g1', 'Open', 1, ['m1', 'Avery Fixture', 1905], ['m2', 'Blair Sample', 1760]),
  game('g2', 'Open', 2, ['m3', 'Casey Example', null], ['m4', 'Drew Placeholder', 1290]),
  game('g3', 'Open', 3, ['m5', 'Emery Fixture', 1100], null, 'bye'),
  game('g4', 'U1200', 1, ['m6', 'Finley Sample', 980], ['m7', 'Gray Example', 1010]),
]

beforeEach(() => {
  api.getTournament.mockResolvedValue({ tournament: TOURNAMENT, pairings: PAIRINGS, standings: [], prizes: [], roster: [] })
})
afterEach(() => {
  cleanup()
  flags.scanner2 = false
})

async function open(query: string, scanner2: boolean) {
  flags.scanner2 = scanner2
  const view = render(
    <MemoryRouter initialEntries={[`/tournaments/fx-t-sheets/print${query}`]}>
      <Routes>
        <Route path="/tournaments/:id/print" element={<TournamentPrintPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { level: 1 })
  return view.container
}

const options = () => [...screen.getByRole('combobox', { name: 'What to print' }).querySelectorAll('option')].map((o) => o.textContent)
const typed = (sheet: Element, name: string) => sheet.querySelector(`[data-field="${name}"] [data-typed]`)?.textContent ?? null

describe('with scanner2 off, the print page is today\'s', () => {
  it('lists today\'s four sheets and nothing else', async () => {
    await open('', false)
    expect(options()).toEqual(['Pairings by board', 'Pairings alphabetical', 'Standings', 'Crosstable'])
  })

  it('draws no scoresheet for ?what=scoresheets or ?what=blank', async () => {
    for (const what of ['scoresheets', 'blank']) {
      const container = await open(`?what=${what}&section=Open&round=1`, false)
      expect(container.querySelector('[data-slot="scoresheet"]')).toBeNull()
      expect(container.querySelector('[data-slot="event-scoresheets"]')).toBeNull()
      expect(screen.getByRole('heading', { level: 1 }).textContent).not.toMatch(/scoresheet/i)
      cleanup()
    }
  })
})

describe('with scanner2 on', () => {
  it('adds Scoresheets and Blank scoresheets to What to print', async () => {
    await open('', true)
    expect(options()).toEqual(['Pairings by board', 'Pairings alphabetical', 'Standings', 'Crosstable', 'Scoresheets', 'Blank scoresheets'])
  })

  it('prints a sheet for each player of each board of the section, the header typed, and none for a bye', async () => {
    const container = await open('?what=scoresheets&section=Open&round=1', true)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Open: Round 1 scoresheets')
    // The page's own heading stays off the paper; the sheets carry their own head.
    expect(screen.getByRole('heading', { level: 1 }).closest('header')!.className).toContain('print:hidden')
    const sheets = [...container.querySelectorAll('[data-slot="scoresheet"]')]
    expect(sheets).toHaveLength(4)
    expect(sheets.map((s) => [typed(s, 'board'), s.querySelector('[data-copy-for]')!.getAttribute('data-copy-for')])).toEqual([
      ['1', 'White'], ['1', 'Black'], ['2', 'White'], ['2', 'Black'],
    ])
    const first = sheets[0]
    expect(typed(first, 'event')).toBe('Fixture Fall Open')
    expect(typed(first, 'section')).toBe('Open')
    expect(typed(first, 'round')).toBe('1')
    expect(typed(first, 'white')).toBe('Avery Fixture (1905)')
    expect(typed(first, 'black')).toBe('Blair Sample (1760)')
    expect(typed(first, 'date')).toBe('Sat, Oct 24, 2026')
    expect(typed(first, 'time-control')).toBe('G/90+30 · 90 min each + 30 sec per move')
    // An unrated player is written with no rating.
    expect(typed(sheets[2], 'white')).toBe('Casey Example')
    expect([...first.querySelectorAll('[data-result]')].map((r) => r.getAttribute('data-result'))).toEqual(['1-0', '½-½', '0-1'])
    expect(container.textContent).not.toContain('Emery Fixture')
    expect(container.textContent).not.toMatch(/\bQR\b/)
    // Each sheet after the first starts a new sheet of paper.
    const fronts = sheets.map((s) => s.querySelector('[data-slot="kit-page"]')!.className)
    expect(fronts[0]).not.toContain('print:break-before-page')
    for (const cls of fronts.slice(1)) expect(cls).toContain('print:break-before-page')
  })

  it('prints every section with All sections, in the page\'s order', async () => {
    const container = await open('?what=scoresheets&section=all&round=1', true)
    const sheets = [...container.querySelectorAll('[data-slot="scoresheet"]')]
    expect(sheets.map((s) => typed(s, 'section'))).toEqual(['Open', 'Open', 'Open', 'Open', 'U1200', 'U1200'])
  })

  it('offers the next round, which says to print once it is published, with the blank sheet still there', async () => {
    await open('?what=scoresheets&section=Open', true)
    const rounds =[...screen.getByRole('combobox', { name: 'Round' }).querySelectorAll('option')].map((o) => o.textContent)
    expect(rounds).toEqual(['Round 1', 'Round 2'])
    cleanup()
    const before = await open('?what=scoresheets&section=Open&round=2', true)
    expect(screen.getByRole('status').textContent).toContain('Print after Round 2 is published.')
    expect(screen.getByRole('status').className).toContain('print:hidden')
    const sheets = [...before.querySelectorAll('[data-slot="scoresheet"]')]
    expect(sheets).toHaveLength(1)
    expect(typed(sheets[0], 'event')).toBe('Fixture Fall Open')
    expect(typed(sheets[0], 'round')).toBeNull()
    expect(sheets[0].textContent).toContain('Write the event, round and board so the scanner can file the game')
  })

  it('says the same before anything is paired', async () => {
    api.getTournament.mockResolvedValue({ tournament: TOURNAMENT, pairings: [], standings: [], prizes: [], roster: [] })
    const container = await open('?what=scoresheets&section=Open', true)
    expect(screen.getByRole('status').textContent).toContain('Print after Round 1 is published.')
    expect(container.querySelectorAll('[data-slot="scoresheet"]')).toHaveLength(1)
  })

  it('prints one blank sheet with the event typed and the rest to write in', async () => {
    const container = await open('?what=blank&section=U1200', true)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Blank scoresheets')
    expect(screen.queryByRole('combobox', { name: 'Round' })).toBeNull()
    const sheets = [...container.querySelectorAll('[data-slot="scoresheet"]')]
    expect(sheets).toHaveLength(1)
    expect(typed(sheets[0], 'event')).toBe('Fixture Fall Open')
    expect(typed(sheets[0], 'section')).toBe('U1200')
    expect(typed(sheets[0], 'white')).toBeNull()
    expect(typed(sheets[0], 'board')).toBeNull()
  })

  it('leaves today\'s sheets as they were', async () => {
    const container = await open('?what=pairings&section=Open&round=1', true)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Open: Round 1 pairings')
    expect(screen.getByRole('heading', { level: 1 }).closest('header')!.className).toBe('mb-4 border-b-2 border-black pb-2')
    expect(container.querySelector('[data-slot="scoresheet"]')).toBeNull()
    expect(container.querySelector('table')).not.toBeNull()
  })
})
