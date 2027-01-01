// @vitest-environment jsdom
//
// WS14: the Champions tab at /about/champions with aboutChampions and
// newAbout on: the fifth tab, the honor roll's two lists as tabs, the title,
// decade and name filters, ?title= in the address, "Show all N years",
// co-champions in one row, the detail under a name, the missing years in
// words, "Last updated", and one main. With the switch off nothing of it
// shows.
import './holdChampionsPageOff'
import './holdRecordsPageOff'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiChampion, ApiChampionshipEvent } from '@/lib/api'

const flags = vi.hoisted(() => ({ aboutChampions: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, newAbout: true, themeHeritage: false, get aboutChampions() { return flags.aboutChampions } } }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const answer = vi.hoisted(() => ({ champions: [] as ApiChampion[], upcoming: [] as ApiChampionshipEvent[] }))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, getChampions: async () => ({ champions: answer.champions, upcoming: answer.upcoming }) }
})

const submitted = vi.hoisted(() => ({ calls: [] as unknown[], fail: null as string | null }))
vi.mock('@/areas/admin/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/areas/admin/api')>()
  return { ...real, submitContact: async (d: unknown) => { submitted.calls.push(d); if (submitted.fail !== null) throw new Error(submitted.fail); return { ticketId: 't', routedTo: null } } }
})

const { AboutChampionsPage } = await import('@/pages/AboutChampionsPage')
const { ChampionsPage } = await import('@/pages/ChampionsPage')
const { aboutTabs, tabOf } = await import('@/areas/governance/aboutTabs')

afterEach(cleanup)

const row = (year: number, champion: string, title = 'State Champion', extra: Partial<ApiChampion> = {}): ApiChampion => ({
  id: `${title}-${year}-${champion}`, year, title, champion, notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null, created_at: '2026-09-07 12:00:00', ...extra,
})

const ROWS: ApiChampion[] = [
  ...Array.from({ length: 12 }, (_, i) => row(2020 - i - (i > 4 ? 3 : 0), `Player ${i + 1}`)),
  row(2020, 'Player 13'),
  row(2019, 'Blitz One', 'Blitz Champion'),
  row(2022, 'Kid One', 'K-5', { kind: 'scholastic' }),
  row(2021, 'Kid Two', 'Lower Elementary', { kind: 'scholastic', notes: 'Tiebreak' }),
]

async function page(path = '/about/champions') {
  answer.champions = ROWS
  await act(async () => {
    render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/about/champions" element={<AboutChampionsPage />} /></Routes></MemoryRouter>)
  })
  await screen.findByRole('tablist', { name: 'Champions' })
}

// The next championship is the first one not yet over, and a day carries its year only outside that year in Louisiana, so the
// clock is held in December 2026, before the fixture's event of March 2027.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T18:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('the tab row', () => {
  it('holds seven tabs with the switch on and six with it off', () => {
    expect(aboutTabs().map((t) => t.label)).toEqual(['About', 'Our history', 'Board and regions', 'Bylaws and rules', 'Minutes', 'Annual meeting', 'State champions'])
    expect(tabOf('/about/champions')?.id).toBe('champions')
    flags.aboutChampions = false
    expect(aboutTabs()).toHaveLength(6)
    expect(tabOf('/about/champions')?.id).toBe('about')
    flags.aboutChampions = true
  })
  it('marks the Champions tab with aria-current and says Last updated', async () => {
    await page()
    const row = screen.getByRole('navigation', { name: 'About' })
    expect(row.querySelectorAll('a')).toHaveLength(7)
    expect(row.querySelector('[aria-current="page"]')!.textContent).toBe('State champions')
    expect(document.querySelector('[data-slot="last-updated"]')!.textContent).toBe('Last updated Mon, Sep 7, 2026')
  })
})

describe('the honor roll', () => {
  it('opens on the state list, grouped by title with a count of years', async () => {
    await page()
    expect(screen.getByRole('tab', { name: 'State champions' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('heading', { level: 3, name: /State Champion/ }).textContent).toMatch(/· 12 years/)
    expect(screen.getByRole('heading', { level: 3, name: /Blitz Champion/ })).toBeTruthy()
    expect(screen.queryByText('Kid One')).toBeNull()
  })

  it('shows ten years and then all of them, and says the years with no champion', async () => {
    await page()
    const list = () => within(screen.getByRole('heading', { level: 3, name: /State Champion · / }).closest('section')!)
    expect(list().getAllByRole('listitem').filter((li) => li.tagName === 'LI' && li.parentElement!.tagName === 'OL')).toHaveLength(10)
    fireEvent.click(list().getByRole('button', { name: 'Show all 12 years' }))
    expect(list().getAllByRole('listitem').filter((li) => li.parentElement!.tagName === 'OL')).toHaveLength(12)
    expect(list().getByRole('button', { name: 'Show fewer years' }).getAttribute('aria-expanded')).toBe('true')
    expect(list().getByText(/No champion is on record for 2013 to 2015/)).toBeTruthy()
  })

  it('puts co-champions in one row with a mark', async () => {
    await page()
    const marks = screen.getAllByText('Co-champion')
    expect(marks).toHaveLength(2)
    expect(marks[0].closest('ol > li')!.textContent).toContain('2020')
  })

  it('filters by title, decade and name, and says how many', async () => {
    await page()
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'blitz-champion' } })
    expect(screen.getByRole('status').textContent).toBe('1 champion in 1 title.')
    expect(screen.queryByRole('heading', { level: 3, name: /State Champion · / })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    fireEvent.change(screen.getByLabelText('Find a name'), { target: { value: 'player 13' } })
    expect(screen.getByRole('status').textContent).toBe('1 champion in 1 title.')
    fireEvent.change(screen.getByLabelText('Find a name'), { target: { value: 'nobody' } })
    expect(screen.getByRole('status').textContent).toBe('No champions match.')
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    fireEvent.change(screen.getByLabelText('Decade'), { target: { value: '2010' } })
    expect(screen.queryByText(/^No champion is on record/)).toBeNull()
  })

  it('opens the list ?title= names, and reads the title filter from the address', async () => {
    await page('/about/champions?title=lower-elementary')
    expect(screen.getByRole('tab', { name: 'Scholastic champions' }).getAttribute('aria-selected')).toBe('true')
    expect((screen.getByLabelText('Section') as HTMLSelectElement).value).toBe('lower-elementary')
    expect(screen.getByText('Kid Two')).toBeTruthy()
    expect(screen.queryByText('Kid One')).toBeNull()
  })

  it('moves between the two lists by tab and by arrow key', async () => {
    await page()
    const state = screen.getByRole('tab', { name: 'State champions' })
    fireEvent.keyDown(state, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Scholastic champions' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Kid One')).toBeTruthy()
    expect(screen.getByLabelText('Section')).toBeTruthy()
  })

  it('opens the detail under a name, with every title, and closes it again', async () => {
    await page()
    const name = screen.getByRole('button', { name: /Blitz One/ })
    expect(name.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(name)
    expect(name.getAttribute('aria-expanded')).toBe('true')
    const detail = screen.getByRole('group', { name: 'Blitz One, every title' })
    expect(detail.textContent).toContain('One title')
    expect(detail.id).toBe(name.getAttribute('aria-controls'))
    fireEvent.click(name)
    expect(screen.queryByRole('group', { name: /every title/ })).toBeNull()
  })
})

describe('the archive links, the missing years card and the old addresses', () => {
  it('links a year to its results page when the event is in the archive', async () => {
    answer.champions = [row(2020, 'Player A', 'State Champion', { results_id: 'fx-t-done' }), row(2019, 'Player B')]
    await act(async () => { render(<MemoryRouter initialEntries={['/about/champions']}><Routes><Route path="/about/champions" element={<AboutChampionsPage />} /></Routes></MemoryRouter>) })
    await screen.findByRole('tablist', { name: 'Champions' })
    expect(screen.getByRole('link', { name: '2020 results' }).getAttribute('href')).toBe('/tournaments/fx-t-done')
    expect(screen.queryByRole('link', { name: '2019 results' })).toBeNull()
  })

  it('opens the list ?title=scholastic names', async () => {
    await page('/about/champions?title=scholastic')
    expect(screen.getByRole('tab', { name: 'Scholastic champions' }).getAttribute('aria-selected')).toBe('true')
  })

  it('writes to the board about missing years as a general message', async () => {
    submitted.calls = []
    await page()
    expect(screen.getByText(/No champion is on record for 2013 to 2015/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tell the board' }))
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'A Reader' } })
    fireEvent.change(screen.getByLabelText('Your email'), { target: { value: 'reader@example.com' } })
    fireEvent.change(screen.getByLabelText('The year, the title and the champion'), { target: { value: '2014, State Champion, Someone' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send to the board' })) })
    expect(submitted.calls).toEqual([{ name: 'A Reader', email: 'reader@example.com', subject: 'Missing champion years', body: '2014, State Champion, Someone', source: 'missing-years' }])
    expect(screen.getByText('Thank you. The board has your message.')).toBeTruthy()
  })

  it('keeps the form and says so when the message does not go through', async () => {
    submitted.fail = ''
    await page()
    fireEvent.click(screen.getByRole('button', { name: 'Tell the board' }))
    for (const [label, value] of [['Your name', 'A'], ['Your email', 'a@example.com'], ['The year, the title and the champion', 'x']]) fireEvent.change(screen.getByLabelText(label), { target: { value } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send to the board' })) })
    expect(screen.getByRole('alert').textContent).toContain('did not go through')
    submitted.fail = 'Too many messages from here. Try again in an hour.'
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send to the board' })) })
    expect(screen.getByRole('alert').textContent).toBe('Too many messages from here. Try again in an hour.')
    submitted.fail = null
  })

  function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p> }
  async function oldAddress(path: string) {
    await act(async () => { render(<MemoryRouter initialEntries={[path]}><Where /><Routes><Route path="/champions" element={<ChampionsPage />} /><Route path="/about/champions" element={<p>tab</p>} /></Routes></MemoryRouter>) })
  }
  it('sends /champions to the tab with the switch on, and keeps the scholastic list', async () => {
    await oldAddress('/champions')
    expect(screen.getByTestId('where').textContent).toBe('/about/champions')
    cleanup()
    await oldAddress('/champions#scholastic-champions')
    expect(screen.getByTestId('where').textContent).toBe('/about/champions?title=scholastic')
  })
  it('leaves /champions as it is with the switch off', async () => {
    flags.aboutChampions = false
    answer.champions = ROWS
    await oldAddress('/champions')
    expect(screen.getByTestId('where').textContent).toBe('/champions')
    flags.aboutChampions = true
  })
})

describe('the reigning champions and the upcoming championships on the tab', () => {
  it('draw today\'s two blocks above the honor roll', async () => {
    answer.upcoming = [{ id: 'fx-t-next', name: 'Fixture State championship', date: '2027-03-06', end_date: '2027-03-07', location: 'Baton Rouge, LA', status: 'upcoming' }]
    await page()
    expect(screen.getByRole('heading', { name: 'Upcoming state championships' })).toBeTruthy()
    // The upcoming block's card, and the reigning card's "Next championship" row, which names the same event.
    expect(screen.getAllByRole('link', { name: /Fixture State championship/ }).map((a) => a.getAttribute('href'))).toEqual(['/tournaments/fx-t-next', '/tournaments/fx-t-next'])
    expect(screen.getByRole('heading', { name: /Reigning champions?/ })).toBeTruthy()
    expect(document.querySelector('[data-slot="next-championship"]')!.textContent).toContain('Next championship')
    answer.upcoming = []
  })

  it('"Every title" opens the state list with the name searched', async () => {
    answer.champions = [row(2026, 'Player A'), row(2020, 'Player A'), row(2019, 'Player B'), row(2022, 'Kid One', 'K-5', { kind: 'scholastic' })]
    await act(async () => { render(<MemoryRouter initialEntries={['/about/champions']}><Routes><Route path="/about/champions" element={<AboutChampionsPage />} /></Routes></MemoryRouter>) })
    await screen.findByRole('tablist', { name: 'Champions' })
    fireEvent.click(screen.getByRole('tab', { name: 'Scholastic champions' }))
    fireEvent.click(screen.getByRole('link', { name: 'Every title' }))
    expect(screen.getByRole('tab', { name: 'State champions' }).getAttribute('aria-selected')).toBe('true')
    expect((screen.getByLabelText('Find a name') as HTMLInputElement).value).toBe('Player A')
    expect(screen.getByRole('status').textContent).toBe('2 champions in 1 title.')
  })

  it('leave nothing of today\'s page out: no upcoming block when there are none', async () => {
    answer.upcoming = []
    await page()
    expect(screen.queryByRole('heading', { name: 'Upcoming state championships' })).toBeNull()
  })
})
