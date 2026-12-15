// @vitest-environment jsdom
//
// The new Tournaments page, readable for older eyes and for a thumb: every word a player needs is 14 pixels or more
// (the shared pieces take a `large` setting that only this page uses, so no other page moves), every target is 44
// pixels, and every event is tagged in words with who runs it. Every name here is made up.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EventRow } from '@domain/contracts'

vi.mock('@/components/auth/useFinishProfileFirst', () => ({ useFinishProfileFirst: () => ({ first: () => false, refused: () => false }) }))
vi.mock('@/areas/registration', () => ({ RegistrationReminderButton: () => <button type="button">Remind me when it opens</button> }))

const { DateBlock } = await import('@/components/DateBlock')
const { FilterChip } = await import('@/components/ui/filter-chip')
const { FilterDropdown } = await import('@/components/FilterDropdown')
const { EventStatus } = await import('@/areas/events/components/discovery/EventStatus')
const { PreviewPane } = await import('@/areas/events/components/discovery/PreviewPane')
const { CalendarView } = await import('@/areas/events/components/discovery/CalendarView')
const { ratingWords } = await import('@/areas/events/components/discovery/eventsView')
const { InfoNote } = await import('@/areas/events/components/discovery/InfoNote')

afterEach(cleanup)

const lca = (over: Partial<Extract<EventRow, { source: 'lca' }>> = {}): EventRow => ({
  source: 'lca', id: 'fall-open', slug: 'fall-open', name: 'Fall Open', start_date: '2026-10-24', end_date: '2026-10-25', city: 'Kenner', state: 'LA', venue: null,
  type: 'classical', rating_system: 'US Chess', eligibility: null, organizer: 'Example Club', status: 'open', external_url: null,
  registered_count: 3, capacity: 60, price_now: 30, price_next: null, next_price_change: null, ...over,
})
const partner = (over: Partial<Extract<EventRow, { source: 'partner' }>> = {}): EventRow => ({
  source: 'partner', id: 'p1', slug: 'p1', name: 'Partner Open', start_date: '2026-11-07', end_date: null, city: 'Lafayette', state: 'LA', venue: null,
  type: 'classical', rating_system: 'USCF', eligibility: null, organizer: 'Example Partner', status: 'listed', external_url: 'https://partner.example.org/x', ...over,
})

describe('the shared pieces take a large setting, and keep their size without it', () => {
  it('DateBlock: 14 pixel weekday and month words in a wider tile, 12 pixel in the default', () => {
    const { container, rerender } = render(<DateBlock large value="2026-10-24" endValue="2026-10-25" />)
    expect(container.querySelector('[data-slot="date-block"]')?.className).toContain('w-[4.75rem]')
    expect(container.querySelector('.text-sm.uppercase')).toBeTruthy()
    expect(container.querySelector('.text-xs')).toBeNull()
    rerender(<DateBlock value="2026-10-24" endValue="2026-10-25" />)
    expect(container.querySelector('[data-slot="date-block"]')?.className).toContain('w-16')
    expect(container.querySelector('.text-xs.uppercase')).toBeTruthy()
  })

  it('FilterChip: 46 pixels high with 14 pixel words when large, 32 pixels with 13 when not', () => {
    const { container, rerender } = render(<FilterChip large label="List" pressed onPressedChange={() => {}} count={3} />)
    const chip = () => container.querySelector('[data-slot="filter-chip"]') as HTMLElement
    expect(chip().className).toContain('h-[2.875rem]')
    expect(chip().className).toContain('text-sm')
    expect(container.querySelector('[data-slot="filter-chip-count"]')?.className).toContain('text-sm')
    rerender(<FilterChip label="List" pressed onPressedChange={() => {}} count={3} />)
    expect(chip().className).toContain('h-8')
    expect(chip().className).toContain('text-[13px]')
  })

  it('FilterDropdown: 14 pixel words in the button when large, 11 pixel when not', () => {
    const options = [{ value: 'a', label: 'Aa' }, { value: 'b', label: 'Bb' }]
    const { rerender } = render(<FilterDropdown large value="a" options={options} onChange={() => {}} label="Pick" />)
    expect(screen.getByRole('button', { name: 'Pick: Aa' }).className).toContain('text-sm')
    rerender(<FilterDropdown value="a" options={options} onChange={() => {}} label="Pick" />)
    expect(screen.getByRole('button', { name: 'Pick: Aa' }).className).toContain('text-[11px]')
  })
})

describe('who runs each event, in words', () => {
  it('tags an LCA event "LCA event" with its registration state, in 14 pixel tags', () => {
    const { container } = render(<EventStatus row={lca()} />)
    expect(within(container).getByText('LCA event')).toBeTruthy()
    expect(within(container).getByText('Registration open')).toBeTruthy()
    for (const tag of container.querySelectorAll('[data-slot="status-badge"]')) expect(tag.className).toContain('text-sm')
  })

  it('tags a partner event "Outside organizer" and says Completed once it is over', () => {
    const { container, rerender } = render(<EventStatus row={partner()} />)
    expect(within(container).getByText('Outside organizer')).toBeTruthy()
    expect(within(container).queryByText('Completed')).toBeNull()
    rerender(<EventStatus row={partner({ status: 'completed' })} />)
    expect(within(container).getByText('Completed')).toBeTruthy()
  })

  it('reads a rating system in plain words: US Chess, not USCF', () => {
    expect(ratingWords('USCF')).toBe('US Chess')
    expect(ratingWords('uscf regular')).toBe('US Chess regular')
    expect(ratingWords(null)).toBe('')
    expect(ratingWords('US Chess')).toBe('US Chess')
  })
})

describe('the preview', () => {
  const draw = (row: EventRow) => render(<MemoryRouter><PreviewPane row={row} onClose={() => {}} backTo="list" /></MemoryRouter>)

  it('offers a finished LCA event\'s results, and no Add to calendar for a day that has gone', () => {
    draw(lca({ status: 'completed' }))
    expect(screen.getByRole('link', { name: 'View results' }).getAttribute('href')).toBe('/tournaments/fall-open')
    expect(screen.queryByRole('button', { name: 'Add to calendar' })).toBeNull()
    expect(screen.queryByRole('link', { name: /^Register/ })).toBeNull()
  })

  it('offers an outside organizer\'s event Register on the organizer\'s site, in a new tab, with an outbound mark and US Chess in words', () => {
    draw(partner())
    const link = screen.getByRole('link', { name: /Register on the organizer's site/ })
    expect(link.getAttribute('href')).toBe('https://partner.example.org/x')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.querySelector('svg')).toBeTruthy()
    expect(link.textContent).toContain('(opens in a new tab)')
    expect(screen.getByText(/Classical · US Chess/)).toBeTruthy()
    expect(screen.queryByText(/USCF/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Add to calendar' })).toBeTruthy()
  })
})

describe('the calendar', () => {
  it('draws 44 pixel days that say, in words, whether an LCA event is on them', () => {
    const rows = [lca(), partner({ start_date: '2026-10-30' })]
    const { container } = render(<CalendarView rows={rows} today="2026-10-08" selectedKey={null} onSelect={() => {}} />)
    const day = (d: string) => container.querySelector(`[data-day="${d}"]`) as HTMLElement
    expect(day('2026-10-24').className).toContain('size-11')
    expect(day('2026-10-24').getAttribute('aria-label')).toBe('Sat, Oct 24, 1 tournament, with an LCA event')
    expect(day('2026-10-30').getAttribute('aria-label')).toBe('Fri, Oct 30, 1 tournament, outside organizers only')
    expect(screen.getAllByText('Outside organizer').length).toBeGreaterThan(0)
  })
})

describe('the note under the filters', () => {
  it('counts only the kinds that are in the list, and is left out on a phone when there is nothing to count', () => {
    const { container, rerender } = render(<InfoNote rows={[lca(), lca({ id: 'b', slug: 'b' })]} />)
    expect(container.textContent).toContain('2 run by the LCA.')
    expect(container.textContent).not.toMatch(/\d+ by outside/)
    rerender(<InfoNote rows={[partner()]} />)
    expect(container.textContent).toContain('1 by outside organizer.')
    expect(container.textContent).not.toMatch(/\d+ run by the LCA/)
    rerender(<InfoNote rows={[]} />)
    expect(container.firstElementChild?.className).toContain('hidden sm:flex')
    expect(container.textContent).not.toContain('Showing')
  })
})
