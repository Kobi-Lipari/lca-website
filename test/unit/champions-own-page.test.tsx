// @vitest-environment jsdom
//
// State champions as a page of its own (championsPage). With the switch on: /champions is the site's page header and one row for each
// title with its year, section and holder, newest first, with no governance side menu and no About tabs; the old addresses lead to it
// and the menus point at it. With it off the addresses, the tabs and the menus are what they were. Made-up names throughout.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiChampion } from '@/lib/api'
import { plainRows } from '@/areas/events/championRows'

const flags = vi.hoisted(() => ({ championsPage: true }))
const api = vi.hoisted(() => ({ getChampions: vi.fn() }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, newAbout: true, aboutChampions: true, newNews: true, get championsPage() { return flags.championsPage } } }
})
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } } }))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  const { heritageApi } = await import('./helpers/heritageAnswers')
  return { ...real, ...heritageApi, getAnnouncements: async () => ({ announcements: [] }), getChampions: api.getChampions }
})

const { ChampionsPage } = await import('@/pages/ChampionsPage')
const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')
const { aboutTabs } = await import('@/areas/governance/aboutTabs')
const { navEntry } = await import('@/lib/nav')
const { FEATURES } = await import('@/lib/features')

const win = (over: Partial<ApiChampion>): ApiChampion => ({ id: 'x', year: 2000, title: 'Louisiana State Champion', champion: 'Player One', notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null, ...over })
const ROWS: ApiChampion[] = [
  win({ id: 'a', year: 1987, champion: 'Ada Sample' }),
  win({ id: 'b', year: 2024, champion: 'Ben Sample', notes: 'FIDE Master' }),
  win({ id: 'c', year: 2019, champion: 'Ada Sample', notes: 'Won on tiebreak' }),
  win({ id: 'd', year: 2019, champion: 'Cal Sample' }),
  win({ id: 'e', year: 2024, title: 'High School', champion: 'Dee Sample', kind: 'scholastic', tournament_id: 't1', tournament_name: 'Sample Scholastic' }),
  win({ id: 'f', year: 2024, title: 'Elementary', champion: 'Eli Sample', kind: 'scholastic' }),
  win({ id: 'g', year: 2020, title: 'High School', champion: 'Fay Sample', kind: 'scholastic' }),
]

beforeEach(() => {
  flags.championsPage = true
  api.getChampions.mockReset().mockResolvedValue({ champions: ROWS, upcoming: [] })
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
afterEach(cleanup)

const Where = () => {
  const { pathname, hash } = useLocation()
  return <p data-testid="where">{pathname + hash}</p>
}

async function page(path = '/champions') {
  const view = render(<MemoryRouter initialEntries={[path]}><ChampionsPage /></MemoryRouter>)
  await act(async () => {})
  return view.container
}

async function site(path: string) {
  let view!: ReturnType<typeof render>
  await act(async () => {
    view = render(
      <AuthContext.Provider value={visitor()}>
        <MemoryRouter initialEntries={[path]}><App /><Where /></MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await screen.findByRole('heading', { level: 1 }, { timeout: 10_000 })
  await act(async () => new Promise((r) => setTimeout(r, 50)))
  return view.container
}

const cells = (table: HTMLElement) => [...table.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent))

describe('the rows', () => {
  it('are one for each title, newest first, with the year, the section and the holder, and nothing made up', () => {
    const rows = plainRows(ROWS, 'state')
    expect(rows.map((r) => [r.year, r.title, r.name])).toEqual([
      [2024, 'Louisiana State Champion', 'Ben Sample'],
      [2019, 'Louisiana State Champion', 'Ada Sample'],
      [2019, 'Louisiana State Champion', 'Cal Sample'],
      [1987, 'Louisiana State Champion', 'Ada Sample'],
    ])
    expect(rows.map((r) => r.shared)).toEqual([false, true, true, false])
    // A chess title is written before the name and is not repeated as a note; any other note is kept as written.
    expect(rows.map((r) => [r.chessTitle, r.note])).toEqual([['FIDE Master', null], [null, 'Won on tiebreak'], [null, null], [null, null]])
    // The old anchors: a person's on their newest row alone, a decade's on its first row alone.
    expect(rows.map((r) => r.anchor)).toEqual(['state-ben-sample', 'state-ada-sample', 'state-cal-sample', undefined])
    expect(rows.map((r) => r.decade)).toEqual(['state-2020s', 'state-2010s', undefined, 'state-1980s'])
  })

  it('order the sections of one year by how often each was awarded, then by their words', () => {
    expect(plainRows(ROWS, 'scholastic').map((r) => [r.year, r.title])).toEqual([[2024, 'High School'], [2024, 'Elementary'], [2020, 'High School']])
  })
})

describe('the page with championsPage on', () => {
  it('has the site\'s page header and its breadcrumb, one heading of each list and no governance side menu or About tabs', async () => {
    const c = await page()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('State champions')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['State champions', 'Scholastic champions'])
    const trail = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(trail.textContent).toContain('Home')
    expect(trail.textContent).not.toContain('About')
    expect(screen.queryByRole('navigation', { name: 'About' })).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Governance' })).toBeNull()
    expect(c.querySelector('aside')).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('draws each list as a table with a row for each title, newest first', async () => {
    await page()
    const [state, scholastic] = screen.getAllByRole('table')
    expect(within(state).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Year', 'Title', 'Champion'])
    expect(within(scholastic).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Year', 'Section', 'Champion'])
    expect(cells(state).map((r) => r[0])).toEqual(['2024', '2019', '2019', '1987'])
    expect(cells(state)[0][2]).toContain('Ben Sample')
    expect(cells(state)[1][2]).toBe('Ada SampleCo-championWon on tiebreak')
    expect(cells(scholastic)[0]).toEqual(['2024', 'High School', 'Dee Sample'])
    expect(within(scholastic).getByRole('link', { name: 'High School' }).getAttribute('href')).toBe('/tournaments/t1')
  })

  it('says the records are being put together when there are none', async () => {
    api.getChampions.mockResolvedValue({ champions: [], upcoming: [] })
    await page()
    expect(screen.getByText('The honor roll is being put together.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('the old addresses and the menus', () => {
  it.each([
    ['/about/champions', '/champions'],
    ['/about/champions?title=scholastic', '/champions#scholastic-champions'],
    ['/about/champions?title=state', '/champions'],
    ['/state-champions', '/champions'],
    ['/champions#scholastic-champions', '/champions#scholastic-champions'],
  ])('with it on, %s leads to the page', async (from, to) => {
    await site(from)
    // While the page's own code loads, a placeholder with a heading stands at the old address: the address is what is waited for.
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(to), { timeout: 10_000 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('State champions')
    expect(screen.queryByRole('navigation', { name: 'About' })).toBeNull()
  }, 20_000)

  it('with it on, the About tabs are the four pages and the menus point at /champions', () => {
    expect(aboutTabs().map((t) => t.href)).toEqual(['/about', '/about/board', '/about/bylaws', '/about/minutes'])
    expect(navEntry('stateChampions', FEATURES).href).toBe('/champions')
  })

  it('with it off, the tabs, the menus and the address are as they were: /champions leads to the Champions tab', async () => {
    flags.championsPage = false
    expect(aboutTabs().map((t) => t.href)).toEqual(['/about', '/about/board', '/about/bylaws', '/about/minutes', '/about/champions'])
    expect(navEntry('stateChampions', { ...FEATURES, championsPage: false, newNews: true }).href).toBe('/about/champions')
    // The App's route table is read once, so the address is followed here through the page alone, with the tab's address standing in.
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/champions#scholastic-champions']}>
          <Routes>
            <Route path="/champions" element={<ChampionsPage />} />
            <Route path="/about/champions" element={<Where />} />
          </Routes>
        </MemoryRouter>,
      )
    })
    expect(screen.getByTestId('where').textContent).toBe('/about/champions')
  })
})
