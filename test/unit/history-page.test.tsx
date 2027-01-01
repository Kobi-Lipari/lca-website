// @vitest-environment jsdom
//
// The two history pages' dates: src/areas/governance/historyEntries.ts and
// src/areas/governance/components/HistoryTimeline.tsx, with the presidents
// and the founding notice's clipping the homepage links to.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getChampions = vi.fn()
vi.mock('@/areas/events/api', async (original) => ({ ...(await original<object>()), getChampions: () => getChampions() }))

const { HistoryTimeline, LongerHistoryTimeline } = await import('@/areas/governance/components/HistoryTimeline')
const { HISTORY_PARTS, LONGER_PARTS, PRESIDENTS, withChampionDates } = await import('@/areas/governance/historyEntries')
const { SHORT_LINES, shortLine } = await import('@/areas/governance/historyShortLines')
const { historyItems } = await import('@/areas/governance/aboutHistory')
const { AboutPage } = await import('@/pages/AboutPage')
const { FOUNDING_CLIPPING_PATH, FOUNDING_NOTICE_HREF } = await import('@/lib/foundingNotice')
const { navEntry, aboutMenu, footerColumns, searchPages, sectionFor } = await import('@/lib/nav')
const { aboutTabs, tabOf } = await import('@/areas/governance/aboutTabs')

const ROOT = resolve(__dirname, '../..')
const SHORT = HISTORY_PARTS.flatMap((part) => part.entries)
const ENTRIES = LONGER_PARTS.flatMap((part) => part.entries)
const EVERY = [...SHORT, ...ENTRIES]
const draw = (path = '/history') => render(<MemoryRouter initialEntries={[path]}><HistoryTimeline /></MemoryRouter>)
const drawLonger = () => render(<MemoryRouter initialEntries={['/history/longer']}><LongerHistoryTimeline /></MemoryRouter>)

/** The hosts a source may be on, besides this site. */
const HOSTS = [
  'archive.org', 'www.loc.gov', 'uscf1-nyc1.aodhosting.com', 'cdn.shopify.com', 'new.uschess.org', 'www.uschess.org',
  'www.chess.com', 'en.chessbase.com', 'groups.google.com', 'tulanehullabaloo.com',
]

/** The width and height a lossy WebP file says it has. */
function webpSize(file: string): [number, number] {
  const b = readFileSync(file)
  expect(b.toString('latin1', 12, 16), file).toBe('VP8 ')
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
}

beforeEach(() => { getChampions.mockReset().mockRejectedValue(new Error('no rows')) })
afterEach(() => {
  cleanup()
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
})

describe('the dates', () => {
  it('run from before 1909 to the present day, each year once and in order, with one in every decade from 1947', () => {
    const years = ENTRIES.map((e) => e.year)
    expect(years).toEqual([...new Set(years)].sort((a, b) => a - b))
    expect(years[0]).toBeLessThan(1909)
    for (const year of [1909, 1915, 1946, 1947]) expect(years).toContain(year)
    for (const decade of [1950, 1960, 1970, 1980, 1990]) expect(years.some((y) => y >= decade && y < decade + 10), `${decade}s`).toBe(true)
  })

  it('are the most important ones on Our history, from 1909, each once, in order and on the longer history too', () => {
    const years = SHORT.map((e) => e.year)
    expect(years).toEqual([1909, 1915, 1917, 1943, 1947, 1954, 1956, 1958, 1964, 1977, 1998, 2016, 2025])
    for (const year of years) expect(ENTRIES.map((e) => e.year)).toContain(year)
  })

  it('keep on the longer history every date the one page had', () => {
    const had = [1838, 1857, 1865, 1874, 1880, 1886, 1888, 1897, 1901, 1909, 1913, 1915, 1916, 1917, 1921, 1928, 1932, 1934, 1937, 1943, 1946, 1947, 1950, 1951, 1953, 1954, 1956, 1959, 1961, 1967, 1970, 1974, 1977, 1986, 1998]
    for (const year of had) expect(ENTRIES.map((e) => e.year), String(year)).toContain(year)
  })

  it('each name a source, on a known site or on this one', () => {
    const links = [...EVERY.flatMap((e) => {
      const own = [...(e.clipping ? [e.clipping.href] : []), ...(e.sources ?? []).map((s) => s.href)]
      expect(own.length, String(e.year)).toBeGreaterThan(0)
      return own
    }), ...PRESIDENTS.map((p) => p.source.href)]
    for (const href of links) {
      if (href === '/champions' || /^\/about\/records\/[0-9a-f]{16}$/.test(href)) continue
      expect(href).toMatch(/^https:\/\//)
      expect(HOSTS, href).toContain(new URL(href).host)
    }
  })

  it('send each minutes source among the presidents to that one record', () => {
    const minutes = PRESIDENTS.filter((p) => /minutes/.test(p.source.name))
    expect(minutes.length).toBeGreaterThan(0)
    for (const p of minutes) expect(p.source.href, p.source.name).toMatch(/^\/about\/records\/[0-9a-f]{16}$/)
    expect(new Set(minutes.map((p) => p.source.href)).size).toBe(minutes.length)
  })

  it('show a clipping only from a publication of 1930 or earlier, a small file of the size written', () => {
    for (const { clipping } of EVERY) {
      if (!clipping) continue
      expect(Number(clipping.name.match(/\b1[89]\d\d\b/)![0]), clipping.name).toBeLessThanOrEqual(1930)
      const file = join(ROOT, 'public/press', clipping.file)
      expect(existsSync(file), clipping.file).toBe(true)
      expect(webpSize(file), clipping.file).toEqual([clipping.width, clipping.height])
      expect(readFileSync(file).length, clipping.file).toBeLessThan(80_000)
    }
  })

  it('keep plain words: no long dash, no old initials, and nothing that joins 1909 to 1947', () => {
    const words = EVERY.flatMap((e) => e.says).join(' ')
    expect(words).not.toMatch(/[–—]|\s-\s|USCF/)
    expect(words).not.toMatch(/reviv|resum|continu|same association|since 1909/i)
  })

  it('leave the disputed champions of 1981 and 1985 out', () => {
    expect(EVERY.map((e) => e.year)).not.toContain(1981)
    // 1985 has no entry: its champion is disputed.
    expect(EVERY.flatMap((e) => e.says).join(' ')).not.toMatch(/Prieto|Carlin/)
    expect(EVERY.filter((e) => e.year === 1985)).toEqual([])
  })

  it('give the runs of titles the champion rows give', () => {
    const dir = join(ROOT, 'migrations')
    const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n')
    const champion = (year: number) => sql.match(new RegExp(`'lca-state-${year}-[^']+', ${year}, '[^']+', '([^']+)'`))?.[1]
    for (const [name, from, to] of [['A.L. McAuley', 1970, 1972], ['Mark Diesen', 1986, 1988], ['John D. Bick', 1998, 2003]] as const) {
      for (let year = from; year <= to; year += 1) expect(champion(year), String(year)).toBe(name)
      expect(champion(from - 1)).not.toBe(name)
      expect(champion(to + 1)).not.toBe(name)
    }
  })
})

describe('the dates the champion rows give', () => {
  it('join a year already on the page, or stand on their own in the last part', () => {
    const parts = withChampionDates([{ year: 1946, text: 'Joined.' }, { year: 2026, text: 'Newest.' }, { year: 2009, text: 'Scholastic.' }], LONGER_PARTS)
    expect(parts[2].entries[0].says.at(-1)).toBe('Joined.')
    expect(parts[2].entries.filter((e) => e.year === 2009 || e.year === 2026).map((e) => [e.year, e.says])).toEqual([[2009, ['Scholastic.']], [2026, ['Newest.']]])
    expect(parts[2].entries.at(-1)!.year).toBe(2026)
    expect(parts.flatMap((p) => p.entries)).toHaveLength(ENTRIES.length + 2)
  })

  it('are drawn once the rows arrive, and the page stands without them', async () => {
    const without = drawLonger().container.querySelectorAll('h3').length
    expect(without).toBe(ENTRIES.length)
    cleanup()
    getChampions.mockResolvedValue({ champions: [{ year: 1946, kind: 'state' }, { year: 2009, kind: 'scholastic' }], upcoming: [] })
    drawLonger()
    await waitFor(() => expect(screen.getByRole('heading', { level: 3, name: '2009' })).toBeTruthy())
  })

  it('give Our history the newest champion alone', async () => {
    getChampions.mockResolvedValue({ champions: [{ year: 1946, kind: 'state' }, { year: 1947, kind: 'state' }, { year: 2009, kind: 'scholastic' }, { year: 2026, kind: 'state' }], upcoming: [] })
    const { container } = draw()
    await waitFor(() => expect(screen.getByRole('heading', { level: 3, name: '2026' })).toBeTruthy())
    expect(container.querySelectorAll('h3')).toHaveLength(SHORT.length + 1)
    expect(screen.queryByRole('heading', { level: 3, name: '2009' })).toBeNull()
  })
})

describe('the timeline', () => {
  it.each([['Our history', () => draw()], ['the longer history', () => drawLonger()]] as const)('draws each clipping of %s lazily, with its words for someone who cannot see it, and a link to the full page', (_, page) => {
    const { container } = page()
    expect(container.querySelectorAll('img').length).toBeGreaterThan(2)
    for (const img of container.querySelectorAll('img')) {
      expect(img.getAttribute('loading')).toBe('lazy')
      expect(img.getAttribute('width') && img.getAttribute('height')).toBeTruthy()
      expect(img.getAttribute('alt')!.length).toBeGreaterThan(40)
      const link = within(img.closest('figure')!).getByRole('link')
      expect(link.textContent).toBe('See the full page')
      expect(link.getAttribute('aria-label')).toMatch(/^See the full page: .+ \(opens in a new tab\)$/)
      expect(link.getAttribute('target')).toBe('_blank')
    }
  })

  it.each([['Our history', () => draw()], ['the longer history', () => drawLonger()]] as const)('has a link to each part of %s and to the champions', (_, page) => {
    const { container } = page()
    for (const a of within(screen.getByRole('navigation', { name: 'Years on this page' })).getAllByRole('link')) {
      const heading = container.querySelector(`h2${a.getAttribute('href')}`)!
      // A part's link may be shorter than its heading: the years alone.
      expect(heading.textContent!.endsWith(a.textContent!), a.textContent!).toBe(true)
    }
    expect(screen.getByRole('link', { name: 'See every state champion' }).getAttribute('href')).toBe('/champions')
  })

  it('leads from Our history to the longer history twice, and back', () => {
    draw()
    expect(screen.getAllByRole('link', { name: 'Read the longer history' }).map((a) => a.getAttribute('href'))).toEqual(['/history/longer', '/history/longer'])
    cleanup()
    drawLonger()
    for (const a of screen.getAllByRole('link', { name: 'Back to our history' })) expect(a.getAttribute('href')).toBe('/history')
  })

  it('ends Our history with a link to the champions and one to the presidents, without the list', () => {
    const { container } = draw()
    expect(screen.getByRole('link', { name: 'See the presidents we can name' }).getAttribute('href')).toBe('/history/longer#presidents')
    expect(container.querySelector('#presidents')).toBeNull()
    expect(container.textContent).not.toContain('Krielow')
  })

  it('ends the longer history with the presidents in a closed row, each with a source, the two of 1909 and 1915 apart', () => {
    drawLonger()
    const section = screen.getByRole('heading', { level: 2, name: 'Presidents' }).closest('section')!
    expect(section.querySelector('details')!.open).toBe(false)
    const lists = [...section.querySelectorAll('ol')].map((ol) => ol.querySelectorAll('li').length)
    expect(lists).toEqual([2, PRESIDENTS.length - 2])
    const rows = [...section.querySelectorAll('li')]
    expect(rows.map((li) => li.querySelector('a')!.getAttribute('href'))).toEqual(PRESIDENTS.map((p) => p.source.href))
    expect(rows.slice(-2).map((li) => li.querySelector('p')!.textContent)).toEqual(['Stewart Krielow', 'Alton Jamison'])
    expect(section.querySelector('a[href="/contact"]')!.textContent).toBe('Write to us.')
  })
})

describe('the folds', () => {
  const rows = (container: HTMLElement) => [...container.querySelectorAll('details')]

  it('have one short line for each year of the longer history, in the words kept together', () => {
    expect(Object.keys(SHORT_LINES).map(Number)).toEqual(ENTRIES.map((e) => e.year))
    for (const line of Object.values(SHORT_LINES)) expect(line).not.toMatch(/[–—]|\s-\s|USCF/)
    const state = (year: number) => ({ year, kind: 'state' as const })
    const items = historyItems([state(1946), state(1948), state(1949), { year: 2009, kind: 'scholastic' }])
    for (const item of items) expect(shortLine(3000, [item.text]), item.text).not.toBe(item.text)
  })

  it('are a row for each year of the longer history, open where there is a clipping, with every word in the page', () => {
    const { container } = drawLonger()
    // The last row is the presidents'.
    expect(rows(container).map((d) => [d.id, d.open])).toEqual([...ENTRIES.map((e) => [`y${e.year}`, !!e.clipping]), ['', false]])
    for (const e of ENTRIES) {
      const row = container.querySelector(`#y${e.year}`)!
      expect(row.querySelector('summary')!.textContent).toBe(`${e.year}${SHORT_LINES[e.year]}`)
      for (const text of e.says) expect(row.textContent).toContain(text)
      for (const source of e.sources ?? []) expect(row.textContent).toContain(source.name)
    }
  })

  it('all open and all close from one button, which follows the rows', async () => {
    const { container } = drawLonger()
    fireEvent.click(screen.getByRole('button', { name: 'Open all' }))
    expect(rows(container).every((d) => d.open)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Close all' }))
    expect(rows(container).some((d) => d.open)).toBe(false)
    for (const d of rows(container)) d.open = true
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close all' })).toBeTruthy())
  })

  it('open a row the address names, by its year or its clipping', () => {
    for (const [hash, id] of [['#y1845', 'y1845'], ['#since-1909', 'y1909'], ['#presidents', '']]) {
      const scroll = vi.fn()
      Element.prototype.scrollIntoView = scroll
      const { container } = render(<MemoryRouter initialEntries={[`/history/longer${hash}`]}><LongerHistoryTimeline /></MemoryRouter>)
      const row = id ? container.querySelector<HTMLDetailsElement>(`#${id}`)! : container.querySelector('#presidents')!.closest('details')!
      expect(row.open).toBe(true)
      expect(scroll.mock.contexts).toEqual([row])
      expect(document.activeElement).toBe(row.querySelector('summary'))
      cleanup()
    }
  })

  it('fold on Our history every clipping but the founding notice, and two sources or more, each closed', () => {
    const { container } = draw()
    expect(rows(container).map((d) => d.querySelector('summary')!.textContent)).toEqual(SHORT.flatMap((e) => [
      ...(e.clipping && !e.clipping.id ? ['Clipping'] : []),
      ...((e.sources?.length ?? 0) > 1 ? [`Sources (${e.sources!.length})`] : []),
    ]))
    expect(rows(container).some((d) => d.open)).toBe(false)
    expect(container.querySelector('figure#since-1909')!.closest('details')).toBeNull()
    for (const figure of container.querySelectorAll('figure:not(#since-1909)')) {
      expect(figure.closest('details')).not.toBeNull()
      expect(within(figure as HTMLElement).getByText('See the full page')).toBeTruthy()
      expect(figure.querySelector('figcaption')!.textContent).toMatch(/, \d{4}\./)
    }
    for (const e of SHORT.filter((x) => x.sources?.length === 1)) {
      expect(within(container.querySelector<HTMLElement>(`#y${e.year}`)!).getAllByRole('link', { name: new RegExp(e.sources![0].name.slice(0, 12)) }).length).toBeGreaterThan(0)
    }
  })

  it('open for printing and shut again after', () => {
    const { container } = drawLonger()
    const before = rows(container).map((d) => d.open)
    window.dispatchEvent(new Event('beforeprint'))
    expect(rows(container).every((d) => d.open)).toBe(true)
    window.dispatchEvent(new Event('afterprint'))
    expect(rows(container).map((d) => d.open)).toEqual(before)
  })
})

describe('the clipping of the founding notice', () => {
  it('is the figure the homepage links to, with the link to the scanned page', () => {
    const { container } = draw()
    expect(FOUNDING_CLIPPING_PATH).toBe('/history#since-1909')
    const figure = container.querySelector<HTMLElement>('figure#since-1909')!
    expect(figure.querySelector('img')!.getAttribute('alt')).toContain('organized Dec. 18 at New Orleans')
    expect(within(figure).getByRole('link').getAttribute('href')).toBe(FOUNDING_NOTICE_HREF)
  })

  it('is brought into view and given the focus when the address names it, and not otherwise', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    draw()
    expect(scroll).not.toHaveBeenCalled()
    cleanup()
    const { container } = draw(FOUNDING_CLIPPING_PATH)
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(container.querySelector('figure#since-1909'))
  })
})

describe('the ways to the page', () => {
  it('are the About menu, the About tabs, the footer and search', () => {
    expect(navEntry('history').href).toBe('/history')
    expect(aboutMenu().rows).toContain('history')
    expect(footerColumns().find((c) => c.title === 'About')!.links).toContain('history')
    expect(searchPages()).toContain('history')
    expect(aboutTabs().map((t) => t.href)).toContain('/history')
    expect(tabOf('/history')?.id).toBe('history')
    expect(sectionFor('/history')).toBe('about')
  })

  it('include About LCA, which says it in one line and holds none of the history itself', () => {
    const { container } = render(<MemoryRouter initialEntries={['/about']}><AboutPage /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'See our history' }).getAttribute('href')).toBe('/history')
    expect(container.querySelector('figure')).toBeNull()
    expect(screen.queryByText('In the press')).toBeNull()
  })
})
