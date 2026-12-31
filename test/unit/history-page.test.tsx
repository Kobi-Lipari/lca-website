// @vitest-environment jsdom
//
// The History page's dates: src/areas/governance/historyEntries.ts and
// src/areas/governance/components/HistoryTimeline.tsx, with the founding
// notice's clipping the homepage links to.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getChampions = vi.fn()
vi.mock('@/areas/events/api', async (original) => ({ ...(await original<object>()), getChampions: () => getChampions() }))

const { HistoryTimeline } = await import('@/areas/governance/components/HistoryTimeline')
const { HISTORY_PARTS, withChampionDates } = await import('@/areas/governance/historyEntries')
const { AboutPage } = await import('@/pages/AboutPage')
const { FOUNDING_CLIPPING_PATH, FOUNDING_NOTICE_HREF } = await import('@/lib/foundingNotice')
const { navEntry, aboutMenu, footerColumns, searchPages, sectionFor } = await import('@/lib/nav')
const { aboutTabs, tabOf } = await import('@/areas/governance/aboutTabs')

const ROOT = resolve(__dirname, '../..')
const ENTRIES = HISTORY_PARTS.flatMap((part) => part.entries)
const draw = (path = '/history') => render(<MemoryRouter initialEntries={[path]}><HistoryTimeline /></MemoryRouter>)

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

  it('each name a source, on the two archives or on this site', () => {
    for (const e of ENTRIES) {
      const links = [...(e.clipping ? [e.clipping.href] : []), ...(e.sources ?? []).map((s) => s.href)]
      expect(links.length, String(e.year)).toBeGreaterThan(0)
      for (const href of links) expect(href).toMatch(/^(https:\/\/archive\.org\/details\/|https:\/\/www\.loc\.gov\/resource\/|\/champions$)/)
    }
  })

  it('show a clipping only from a publication of 1930 or earlier, a small file of the size written', () => {
    for (const { clipping } of ENTRIES) {
      if (!clipping) continue
      expect(Number(clipping.name.match(/\b1[89]\d\d\b/)![0]), clipping.name).toBeLessThanOrEqual(1930)
      const file = join(ROOT, 'public/press', clipping.file)
      expect(existsSync(file), clipping.file).toBe(true)
      expect(webpSize(file), clipping.file).toEqual([clipping.width, clipping.height])
      expect(readFileSync(file).length, clipping.file).toBeLessThan(80_000)
    }
  })

  it('keep plain words: no long dash, no old initials, and nothing that joins 1909 to 1947', () => {
    const words = ENTRIES.flatMap((e) => e.says).join(' ')
    expect(words).not.toMatch(/[–—]|\s-\s|USCF/)
    expect(words).not.toMatch(/reviv|resum|continu|same association|since 1909/i)
  })

  it('leave the disputed champions of 1981 and 1985 out', () => {
    expect(ENTRIES.map((e) => e.year)).not.toContain(1981)
    expect(ENTRIES.map((e) => e.year)).not.toContain(1985)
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
    const parts = withChampionDates([{ year: 1946, text: 'Joined.' }, { year: 2026, text: 'Newest.' }, { year: 2009, text: 'Scholastic.' }])
    expect(parts[2].entries[0].says.at(-1)).toBe('Joined.')
    expect(parts[2].entries.slice(-2).map((e) => [e.year, e.says])).toEqual([[2009, ['Scholastic.']], [2026, ['Newest.']]])
    expect(parts.flatMap((p) => p.entries)).toHaveLength(ENTRIES.length + 2)
  })

  it('are drawn once the rows arrive, and the page stands without them', async () => {
    const without = draw().container.querySelectorAll('h3').length
    expect(without).toBe(ENTRIES.length)
    cleanup()
    getChampions.mockResolvedValue({ champions: [{ year: 1946, kind: 'state' }, { year: 2009, kind: 'scholastic' }], upcoming: [] })
    draw()
    await waitFor(() => expect(screen.getByRole('heading', { level: 3, name: '2009' })).toBeTruthy())
  })
})

describe('the timeline', () => {
  it('draws each clipping lazily, with its words for someone who cannot see it, and a link to the full page', () => {
    const { container } = draw()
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

  it('has a link to each part and to the champions', () => {
    const { container } = draw()
    for (const a of within(screen.getByRole('navigation', { name: 'Years on this page' })).getAllByRole('link')) {
      expect(container.querySelector(`h2${a.getAttribute('href')}`)?.textContent).toBe(a.textContent)
    }
    expect(screen.getByRole('link', { name: 'See every state champion' }).getAttribute('href')).toBe('/champions')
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
    expect(footerColumns().find((c) => c.title === 'Governance')!.links).toContain('history')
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
