// @vitest-environment jsdom
//
// State champions as a page of its own (championsPage). With the switch on: /champions is the site's page header, the reigning
// champion's feature, the other champions in pictures and an honor board of plaques with a State and Scholastic switch and a name
// search, with no governance side menu and no About tabs; the old addresses and anchors lead to it and the menus point at it. With it
// off the addresses, the tabs and the menus are what they were. Made-up names throughout.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiChampion } from '@/lib/api'
import { plainRows, plaquesOf, portraitsOf } from '@/areas/events/championRows'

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
const photo = (name: string) => `/champions/photos/state-${name}.jpg`
const ROWS: ApiChampion[] = [
  win({ id: 'a', year: 1987, champion: 'Ada Sample', photo_url: photo('ada') }),
  win({ id: 'b', year: 2024, champion: 'Ben Sample', notes: 'FIDE Master', photo_url: photo('ben') }),
  win({ id: 'c', year: 2019, champion: 'Ada Sample', notes: 'Won on tiebreak' }),
  win({ id: 'd', year: 2019, champion: 'Cal Sample', photo_url: photo('cal') }),
  win({ id: 'h', year: 2021, champion: 'Gil Sample' }),
  win({ id: 'e', year: 2024, title: 'High School', champion: 'Dee Sample', kind: 'scholastic', tournament_id: 't1', tournament_name: 'Sample Scholastic' }),
  win({ id: 'f', year: 2024, title: 'Elementary', champion: 'Eli Sample', kind: 'scholastic', photo_url: '/champions/photos/scholastic-eli.jpg' }),
  win({ id: 'g', year: 2019, title: 'High School', champion: 'Fay Sample', kind: 'scholastic' }),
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

const feature = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-slot="champion-feature"]')!
const panel = (c: HTMLElement, side: 'state' | 'scholastic') => c.querySelector<HTMLElement>(`#${side}-champions`)!
const plaques = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('[data-slot="plaque"]')]
const lines = (plaque: HTMLElement) => [...plaque.querySelectorAll('li')].map((li) => li.textContent)
const count = () => screen.getByRole('status').textContent
const search = (value: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Find a name' }), { target: { value } })

describe('the records as the page reads them', () => {
  it('are one row for each title, newest first, with the year, the section and the holder, and nothing made up', () => {
    const rows = plainRows(ROWS, 'state')
    expect(rows.map((r) => [r.year, r.title, r.name])).toEqual([
      [2024, 'Louisiana State Champion', 'Ben Sample'],
      [2021, 'Louisiana State Champion', 'Gil Sample'],
      [2019, 'Louisiana State Champion', 'Ada Sample'],
      [2019, 'Louisiana State Champion', 'Cal Sample'],
      [1987, 'Louisiana State Champion', 'Ada Sample'],
    ])
    expect(rows.map((r) => r.shared)).toEqual([false, false, true, true, false])
    // A chess title is written before the name and is not repeated as a note; any other note is kept as written.
    expect(rows.map((r) => [r.chessTitle, r.note])).toEqual([['FIDE Master', null], [null, null], [null, 'Won on tiebreak'], [null, null], [null, null]])
    // A person's anchor is on their newest row alone.
    expect(rows.map((r) => r.anchor)).toEqual(['state-ben-sample', 'state-gil-sample', 'state-ada-sample', 'state-cal-sample', undefined])
  })

  it('order the scholastic sections of one year by grade, however each is named', () => {
    const sections = (...titles: string[]) => plainRows(titles.map((title, i) => win({ id: String(i), title, kind: 'scholastic', champion: `Player ${i}` })), 'scholastic').map((r) => r.title)
    expect(sections('K-12', 'K-8 U800', 'K-2', 'K-12 U1200', 'K-8', 'K-4')).toEqual(['K-2', 'K-4', 'K-8', 'K-8 U800', 'K-12', 'K-12 U1200'])
    expect(sections('High School', 'Lower Elementary', 'Middle School', 'Upper Elementary')).toEqual(['Lower Elementary', 'Upper Elementary', 'Middle School', 'High School'])
    expect(plainRows(ROWS, 'scholastic').map((r) => [r.year, r.title])).toEqual([[2024, 'Elementary'], [2024, 'High School'], [2019, 'High School']])
  })

  it('gather the state rows by decade and the scholastic rows by year, each decade\'s anchor kept', () => {
    expect(plaquesOf(plainRows(ROWS, 'state'), 'state').map((p) => [p.heading, p.id, p.decadeAnchor, p.rows.length])).toEqual([
      ['2020s', 'state-2020s', undefined, 2], ['2010s', 'state-2010s', undefined, 2], ['1980s', 'state-1980s', undefined, 1],
    ])
    expect(plaquesOf(plainRows(ROWS, 'scholastic'), 'scholastic').map((p) => [p.heading, p.id, p.decadeAnchor, p.rows.length])).toEqual([
      ['2024', 'scholastic-2024', 'scholastic-2020s', 2], ['2019', 'scholastic-2019', 'scholastic-2010s', 1],
    ])
  })

  it('give each photograph once, newest first, with its own year, and leave out those named', () => {
    expect(portraitsOf(ROWS, 'state').map((p) => [p.year, p.name])).toEqual([[2024, 'Ben Sample'], [2019, 'Cal Sample'], [1987, 'Ada Sample']])
    expect(portraitsOf(ROWS, 'state', new Set([portraitsOf(ROWS, 'state')[0].photoUrl])).map((p) => p.name)).toEqual(['Cal Sample', 'Ada Sample'])
  })
})

describe('the page with championsPage on', () => {
  it('has the site\'s page header and its breadcrumb, then the feature, the pictures and the board, with no side menu or About tabs', async () => {
    const c = await page()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('State champions')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Reigning Louisiana State Champion', 'Champions in pictures', 'State champions'])
    const trail = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(trail.textContent).toContain('Home')
    expect(trail.textContent).not.toContain('About')
    expect(screen.queryByRole('navigation', { name: 'About' })).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Governance' })).toBeNull()
    expect(c.querySelector('aside')).toBeNull()
    expect(screen.getAllByRole('tab').map((t) => [t.textContent, t.getAttribute('aria-selected')])).toEqual([['State', 'true'], ['Scholastic', 'false']])
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('features the reigning champion with the photograph filling its side, the name and the year, and counts no first title', async () => {
    const c = await page()
    const f = feature(c)
    expect(within(f).getByRole('heading', { level: 3 }).textContent).toBe('FMFIDE Master Ben Sample')
    const img = within(f).getByRole('img', { name: 'Ben Sample' })
    expect(img.getAttribute('src')).toBe(photo('ben'))
    expect(img.className).toContain('object-cover')
    expect(f.textContent).toContain('2024')
    expect(f.textContent).not.toMatch(/state titles/i)
    expect(c.textContent).not.toMatch(/first title/i)
  })

  it('says how many state titles from the second on', async () => {
    api.getChampions.mockResolvedValue({ champions: [...ROWS, win({ id: 'z', year: 2025, champion: 'Ada Sample' })], upcoming: [] })
    const c = await page()
    expect(within(feature(c)).getByRole('heading', { level: 3 }).textContent).toBe('Ada Sample')
    expect(within(feature(c)).getByText('3 state titles')).toBeTruthy()
  })

  it('stands co-champions together, and draws one with no photograph as a name alone', async () => {
    api.getChampions.mockResolvedValue({ champions: [...ROWS, win({ id: 'y', year: 2024, champion: 'Hal Sample' })], upcoming: [] })
    const c = await page()
    const f = feature(c)
    expect(within(f).getByRole('heading', { level: 2 }).textContent).toBe('Reigning Louisiana State Champions')
    expect(within(f).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['FMFIDE Master Ben Sample', 'Hal Sample'])
    expect(within(f).getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual(['Ben Sample'])
  })

  it('draws no photograph in the feature when the reigning champion has none', async () => {
    api.getChampions.mockResolvedValue({ champions: ROWS.map((r) => (r.id === 'b' ? { ...r, photo_url: null } : r)), upcoming: [] })
    const c = await page()
    expect(within(feature(c)).queryByRole('img')).toBeNull()
    expect(within(feature(c)).getByRole('heading', { level: 3 }).textContent).toContain('Ben Sample')
  })

  it('shows every other state champion with a photograph on the picture wall, newest first, waiting until it nears the screen', async () => {
    const c = await page()
    const wall = c.querySelector<HTMLElement>('[data-slot="picture-wall"]')!
    expect([...wall.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['2019Cal Sample', '1987Ada Sample'])
    const imgs = within(wall).getAllByRole('img')
    expect(imgs.map((i) => i.getAttribute('alt'))).toEqual(['Cal Sample', 'Ada Sample'])
    expect(imgs.map((i) => i.getAttribute('loading'))).toEqual(['lazy', 'lazy'])
    expect(imgs[0].getAttribute('src')).toBe('/champions/photos/state-cal-160x208.webp')
  })

  it('sets the state titles on a plaque for each decade, with the titles and notes the records hold', async () => {
    const c = await page()
    const state = panel(c, 'state')
    expect(plaques(state).map((p) => p.querySelector('h3')!.textContent)).toEqual(['2020s', '2010s', '1980s'])
    expect(plaques(state).map(lines)).toEqual([
      ['2024FMFIDE Master Ben Sample', '2021Gil Sample'],
      ['2019Ada SampleCo-championWon on tiebreak', '2019Cal SampleCo-champion'],
      ['1987Ada Sample'],
    ])
  })

  it('switches to the scholastic plaques, by year with section and name, and their pictures', async () => {
    const c = await page()
    expect(panel(c, 'scholastic').hidden).toBe(true)
    fireEvent.click(screen.getByRole('tab', { name: 'Scholastic' }))
    const scholastic = panel(c, 'scholastic')
    expect(scholastic.hidden).toBe(false)
    expect(panel(c, 'state').hidden).toBe(true)
    expect(plaques(scholastic).map((p) => p.querySelector('h3')!.textContent)).toEqual(['2024', '2019'])
    expect(plaques(scholastic).map(lines)).toEqual([['ElementaryEli Sample', 'High SchoolDee Sample'], ['High SchoolFay Sample']])
    expect(within(scholastic).getByRole('link', { name: 'High School' }).getAttribute('href')).toBe('/tournaments/t1')
    expect(within(scholastic).getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual(['Eli Sample'])
  })

  it('filters the board by name, with a labelled search and a count of the champions found', async () => {
    const c = await page()
    expect(count()).toBe('4 champions')
    search('ada')
    expect(count()).toBe('1 champion')
    expect(plaques(panel(c, 'state')).map(lines)).toEqual([['2019Ada SampleCo-championWon on tiebreak'], ['1987Ada Sample']])
    search('nobody')
    expect(count()).toBe('No names match.')
    expect(plaques(panel(c, 'state'))).toEqual([])
    search('')
    fireEvent.click(screen.getByRole('tab', { name: 'Scholastic' }))
    expect(count()).toBe('3 champions')
    search('eli')
    expect(count()).toBe('1 champion')
    expect(plaques(panel(c, 'scholastic')).map(lines)).toEqual([['ElementaryEli Sample']])
  })

  it.each([
    ['#state-champions', 'state', 'state-champions'],
    ['#scholastic-champions', 'scholastic', 'scholastic-champions'],
    ['#state-1980s', 'state', 'state-1980s'],
    ['#state-ada-sample', 'state', 'state-ada-sample'],
    ['#scholastic-2010s', 'scholastic', 'scholastic-2010s'],
    ['#scholastic-fay-sample', 'scholastic', 'scholastic-fay-sample'],
  ] as const)('keeps the old anchor %s: its side is open and the place takes the focus', async (hash, side, id) => {
    const c = await page(`/champions${hash}`)
    expect(panel(c, side).hidden).toBe(false)
    expect(document.activeElement?.id).toBe(id)
  })

  it('says the records are being put together when there are none', async () => {
    api.getChampions.mockResolvedValue({ champions: [], upcoming: [] })
    const c = await page()
    expect(screen.getByText('The honor roll is being put together.')).toBeTruthy()
    expect(feature(c)).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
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

  it('with it on, the About tabs are the six pages and the menus point at /champions', () => {
    expect(aboutTabs().map((t) => t.href)).toEqual(['/about', '/history', '/about/board', '/about/bylaws', '/about/records', '/meeting'])
    expect(navEntry('stateChampions', FEATURES).href).toBe('/champions')
  })

  it('with it off, the tabs, the menus and the address are as they were: /champions leads to the Champions tab', async () => {
    flags.championsPage = false
    expect(aboutTabs().map((t) => t.href)).toEqual(['/about', '/history', '/about/board', '/about/bylaws', '/about/records', '/meeting', '/about/champions'])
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
