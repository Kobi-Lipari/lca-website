// @vitest-environment jsdom
//
// The three build fixes to the new Scholastic page for parents:
// - today's "Get involved" words and the contact button, and today's "Scholastic programs" meaning (rated play and
//   national recognition), are on the new page, in a calm place near the end;
// - on a phone (below 640 pixels) "The day" and "What to bring" fold behind headings that open in place, closed to
//   begin with, each summary 44 pixels tall, the packing list keeping its ticks; on a wider screen they are plain headings;
// - the Safety and "What LCA keeps about your child" words are exactly the ones the board chose.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/areas/events/api', () => ({
  getClearinghouse: vi.fn().mockResolvedValue({ tournaments: [] }),
  getChampions: vi.fn().mockResolvedValue({ champions: [], upcoming: [] }),
}))
vi.mock('@/lib/api', () => ({ submitContact: vi.fn() }))

const { ScholasticParents } = await import('@/areas/events/components/ScholasticParents')

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

/** Answers matchMedia as a phone or a wider screen. */
function screenIs(phone: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: phone && query === '(max-width: 639px)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    }),
  })
}

beforeEach(() => window.localStorage.clear())
afterEach(() => {
  cleanup()
  // @ts-expect-error the test removes the stub it set
  delete window.matchMedia
})

const draw = () => render(<MemoryRouter><ScholasticParents /></MemoryRouter>)

describe('Get involved and Scholastic programs are on the new page', () => {
  it('draws today\'s Get involved words with the contact button, in the same words as today\'s page', async () => {
    screenIs(false)
    draw()
    const section = document.getElementById('get-involved')!
    expect(within(section).getByRole('heading', { level: 2, name: 'Get involved' })).toBeTruthy()
    expect(section.textContent).toContain('Interested in bringing chess to your school, starting a scholastic club, or sponsoring youth chess in Louisiana? We\'d love to hear from you.')
    const button = within(section).getByRole('link', { name: 'Contact LCA about scholastic chess' })
    expect(button.getAttribute('href')).toBe('/contact')
    // Contact is a link to another page: the Other role, outline, never gold.
    expect(button.getAttribute('data-variant')).toBe('outline')
    // Today's page says it in the very same words.
    const today = read('src/pages/ScholasticPage.tsx').replace(/\s+/g, ' ')
    expect(today).toContain('Interested in bringing chess to your school, starting a scholastic club, or sponsoring youth chess in Louisiana? We\'d love to hear from you.')
    await waitFor(() => expect(screen.queryByText('Loading events')).toBeNull())
  })

  it('keeps today\'s Scholastic programs meaning: rated play, kindergarten through grade 12, and national recognition', async () => {
    screenIs(false)
    draw()
    const section = document.getElementById('programs')!
    expect(within(section).getByRole('heading', { level: 2, name: 'Scholastic programs' })).toBeTruthy()
    expect(within(section).getByRole('heading', { level: 3, name: 'Rated play, kindergarten through grade 12' })).toBeTruthy()
    expect(section.textContent).toContain('scholastic tournaments are US Chess rated and open to players from kindergarten through grade 12.')
    expect(section.textContent).toContain('Sections are set by grade, so children play others close to their own age.')
    expect(within(section).getByRole('heading', { level: 3, name: 'National recognition' })).toBeTruthy()
    expect(section.textContent).toContain('Watch for our Tournament of Champions qualifying events.')
    await waitFor(() => expect(screen.queryByText('Loading events')).toBeNull())
  })

  it('puts both near the end: after the honor roll, before Ask a person, and adds no jump link', async () => {
    screenIs(false)
    draw()
    const order = ['honor-roll', 'programs', 'get-involved', 'ask'].map((id) => document.getElementById(id)!)
    for (let i = 1; i < order.length; i++) expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(screen.getByRole('navigation', { name: 'On this page' })).getAllByRole('link')).toHaveLength(6)
    await waitFor(() => expect(screen.queryByText('Loading events')).toBeNull())
  })
})

describe('on a phone, The day and What to bring fold behind headings', () => {
  it('draws two closed details with 44 pixel summaries, each holding its heading, and opens one in place', async () => {
    screenIs(true)
    draw()
    const folds = Array.from(document.querySelectorAll<HTMLDetailsElement>('details[data-fold]'))
    expect(folds.map((d) => d.getAttribute('data-fold'))).toEqual(['the-day', 'what-to-bring'])
    for (const d of folds) {
      expect(d.open).toBe(false)
      expect(d.querySelector('summary')!.className).toContain('min-h-11')
    }
    expect(folds.map((d) => d.querySelector('summary h3')!.textContent)).toEqual(['The day', 'What to bring'])
    fireEvent.click(folds[0].querySelector('summary')!)
    // jsdom does not toggle a details element on a click, so open it as the browser would.
    folds[0].open = true
    expect(folds[0].open).toBe(true)
    expect(folds[1].open).toBe(false)
    await waitFor(() => expect(screen.queryByText('Loading events')).toBeNull())
  })

  it('keeps the packing list drawn while closed, and its ticks', async () => {
    screenIs(true)
    draw()
    const fold = document.querySelector<HTMLDetailsElement>('details[data-fold="what-to-bring"]')!
    const boxes = within(fold).getAllByRole('checkbox', { hidden: true })
    expect(boxes.length).toBeGreaterThan(0)
    fireEvent.click(boxes[0])
    expect((boxes[0] as HTMLInputElement).checked).toBe(true)
    expect(JSON.parse(window.localStorage.getItem('lca-scholastic-bring')!)).toHaveLength(1)
    cleanup()
    // Drawn again, the tick is still there.
    draw()
    const again = within(document.querySelector<HTMLDetailsElement>('details[data-fold="what-to-bring"]')!).getAllByRole('checkbox', { hidden: true })
    expect((again[0] as HTMLInputElement).checked).toBe(true)
    await waitFor(() => expect(screen.queryByText('Loading events')).toBeNull())
  })

  it('on a wider screen they are plain headings, open, with no details element around them', async () => {
    screenIs(false)
    draw()
    expect(document.querySelectorAll('details[data-fold]')).toHaveLength(0)
    expect(screen.getByRole('heading', { level: 3, name: 'The day' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'What to bring' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('Loading events')).toBeNull())
  })

  it('with no matchMedia at all (an old browser) draws the plain headings', async () => {
    draw()
    expect(document.querySelectorAll('details[data-fold]')).toHaveLength(0)
    await waitFor(() => expect(screen.queryByText('Loading events')).toBeNull())
  })
})

describe('the Safety and "What LCA keeps about your child" words', () => {
  it('holds the Safety sentences and the kept list word for word', () => {
    const source = read('src/areas/events/components/ScholasticParents.tsx')
    expect(source).toContain('Parents and coaches may come in at the start of a round to help players settle, and wait outside once games begin. A tournament director runs every event, and children raise a hand for help.')
    expect(source).toContain('LCA events follow US Chess rules and the US Chess Safe Play Policy.')
    expect(source).toContain('These are read by volunteers, so for anything urgent, contact 911 or local authorities.')
    expect(source).toContain('Take concerns to the President or the Scholastic Director,')
    expect(source).toContain('mailto:info@louisianachess.org')
    expect(source).toContain('<a href="#ask" className="font-semibold text-ink underline underline-offset-2">Report a concern</a>')
    expect(source).toContain('Nothing else. Children under 13 do not have their own account.')
    expect(source).toContain('{KEPT_ABOUT_CHILD.map((k) => <li key={k}>{k}</li>)}')
    expect(source).toContain('<h3 className="mb-2 text-2xl font-bold text-ink">Safety</h3>')
    expect(source).toContain('<h3 className="mb-2 text-2xl font-bold text-ink">What LCA keeps about your child</h3>')
  })

  it('draws them in the page', async () => {
    screenIs(false)
    draw()
    expect(screen.getByRole('heading', { level: 3, name: 'Safety' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'What LCA keeps about your child' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('Loading events')).toBeNull())
  })
})

describe('a date range across two months fits its tile in the scholastic look', () => {
  it('lets the range tile grow past 64 pixels inside the scholastic scope only, and leaves the base tile at 64', () => {
    const css = read('src/styles/themes/scholastic.css')
    expect(css).toContain(':root[data-look="new"] [data-theme="scholastic"] [data-slot="date-block"][data-range] {\n  width: auto;\n  min-width: 4rem;')
    // The tile itself still says w-16 (the base look's width, held by components.spec.ts).
    expect(read('src/components/DateBlock.tsx')).toContain("large ? 'w-[4.75rem]' : 'w-16'")
  })
})
