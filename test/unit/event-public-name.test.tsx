// @vitest-environment jsdom
// What a visitor may be shown of an event's name and place (domain/events/publicName.ts), the "Needs a name" note
// in the managers' list, the "LCA hosted" key and filter held back when no LCA event is listed, and the one
// "Register on the organizer's site" button. Every name here is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanLocation, hasPublicName, knownPlace, venueAndCity, NEEDS_A_NAME } from '@domain/events/publicName'
import { OrganizerSiteButton } from '@/areas/events/components/OrganizerSiteButton'
import { CalendarView } from '@/areas/events/components/discovery/CalendarView'
import { TournamentList } from '@/areas/admin/components/TournamentList'
import type { EventRow } from '@domain/contracts'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
afterEach(cleanup)

describe('which names a visitor may see', () => {
  it.each([
    ['', false], ['   ', false], [null, false], [undefined, false],
    ['Untitled', false], ['Untitled Pelicans Chess Tournament', false], ['untitled event', false],
    ['TBD', false], ['tbd', false], ['Spring Open TBD', false], ['TBD Open', false], ['Open (TBD)', false],
    ['Bayou Open', true], ['Tbdlisi Open', true], ['Subtitled Classic', true], ['Louisiana Open', true],
  ])('%j is %s', (name, shown) => {
    expect(hasPublicName(name as string | null | undefined)).toBe(shown)
  })
})

describe('the place, with each unknown part left out', () => {
  it('drops a placeholder part and keeps the rest', () => {
    expect(knownPlace('TBD')).toBeNull()
    expect(knownPlace(' tba ')).toBeNull()
    expect(knownPlace('N/A')).toBeNull()
    expect(knownPlace('Hall B')).toBe('Hall B')
    expect(cleanLocation('TBD, LA')).toBe('LA')
    expect(cleanLocation('Kenner, LA')).toBe('Kenner, LA')
    expect(cleanLocation('TBD')).toBeNull()
    expect(venueAndCity('Sheraton on Canal', 'New Orleans')).toBe('Sheraton on Canal, New Orleans')
    expect(venueAndCity('TBD', 'Kenner')).toBe('Kenner')
    expect(venueAndCity('Hall B', 'TBD')).toBe('Hall B')
    expect(venueAndCity('TBD', null)).toBeNull()
  })
})

const row = (over: Partial<EventRow>): EventRow => ({
  source: 'partner', id: 'e1', slug: 'e1', name: 'Bayou Open', start_date: '2099-03-06', end_date: null, city: 'Mobile', state: 'AL', venue: null,
  type: 'classical', rating_system: null, eligibility: null, organizer: 'Gulf Chess Club', status: 'listed', external_url: null, price_now: null, price_next: null, next_price_change: null, registered_count: 0, capacity: null, ...over,
}) as EventRow

describe('the calendar key', () => {
  it('leaves out "LCA event" when no LCA event is in the list, and shows it when one is', () => {
    // The agenda under the calendar draws the shared event row (eventRow), whose links need a router.
    const view = (rows: EventRow[]) => <MemoryRouter><CalendarView rows={rows} today="2099-03-01" selectedKey={null} onSelect={() => {}} /></MemoryRouter>
    const { container, rerender } = render(view([row({})]))
    expect(container.querySelector('[data-slot="legend-lca"]')).toBeNull()
    expect(screen.getAllByText('Outside organizer').length).toBeGreaterThan(0)
    rerender(view([row({}), row({ id: 'e2', source: 'lca', city: 'Kenner', state: 'LA' })]))
    expect(container.querySelector('[data-slot="legend-lca"]')).not.toBeNull()
  })
})

describe('the managers\' list', () => {
  const t = (name: string) => ({ id: name || 'blank', name, date: '2099-03-06', location: 'Kenner, LA', status: 'upcoming', is_visible: 1, rounds: 4, club_id: null, club_name: null }) as never
  it('says "Needs a name" beside an event with no real name, and only there', () => {
    const { container } = render(
      <MemoryRouter>
        <TournamentList tournaments={[t('Untitled Pelicans Chess Tournament'), t('Bayou Open')]} canCreate={false} canAssignDirectors={() => false} />
      </MemoryRouter>,
    )
    const notes = container.querySelectorAll('[data-slot="needs-a-name"]')
    expect(notes).toHaveLength(1)
    expect(notes[0].textContent).toContain(NEEDS_A_NAME)
  })
})

describe('the register button', () => {
  it('reads the same everywhere: words, a new tab, and the note for screen readers', () => {
    render(<OrganizerSiteButton href="https://chess.example.org/entry" />)
    const link = screen.getByRole('link', { name: /Register on the organizer's site/ })
    expect(link.getAttribute('href')).toBe('https://chess.example.org/entry')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.textContent).toContain('(opens in a new tab)')
  })
})
