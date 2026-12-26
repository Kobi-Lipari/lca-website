// @vitest-environment jsdom
// test/unit/cancelled-in-lists.test.tsx
//
// What the lists' rules and words say of a cancelled event (the cancelEvent switch): "Cancelled", never Register, never
// a payment asked for, and never put forward at the top of the homepage. Every person and event here is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { offersRegister, eventState } from '@/areas/clubs/clubPageRows'
import { EventStatus } from '@/areas/events/components/discovery/EventStatus'
import { TableView } from '@/areas/events/components/discovery/TableView'
import { EventFactsCard } from '@/areas/events/components/event/EventFactsCard'
import { statusWords, toUnified } from '@/areas/events/components/discovery/eventsView'
import { canPayNow, entryStatusWords } from '@/areas/households/childPageWords'
import { entryStatus, STATUS_WORDS } from '@/components/dashboard/rail/railWords'
import { nextEntry, owesPayment } from '@/components/dashboard/rail/todoRules'
import { nextEvent } from '@/components/layout/sheetParts'
import type { ApiChildPageEntry } from '@/areas/households/api'
import type { ApiRegistration } from '@/areas/registration/api'
import { eventStatus } from '@domain/events/discovery'
import { nextUpcoming, selectHomeHero } from '@domain/events/homeHero'
import type { EventRow } from '@domain/contracts'

afterEach(cleanup)

const AT = '2030-01-02 18:00:00'
const NOW = new Date('2030-03-01T18:00:00Z')

const row = {
  source: 'lca', id: 'example-open', slug: 'example-open', name: 'Example Open', start_date: '2030-03-09', end_date: null, city: 'Kenner', state: 'LA',
  venue: null, type: 'classical', rating_system: null, eligibility: null, organizer: 'Louisiana Chess Association', status: 'cancelled', cancelled_at: AT,
  external_url: null, registered_count: 3, capacity: null, price_now: 0, price_next: null, next_price_change: null,
} satisfies EventRow

const entry: ApiRegistration = {
  id: 'r1', tournament_id: 'example-open', member_id: 'm1', section: 'Open', payment_status: 'pending', registered_at: '2030-01-01 12:00:00',
  tournament_name: 'Example Open', tournament_date: '2030-03-09', payment_amount: 25,
}

describe('a cancelled event', () => {
  it('has the status cancelled, whatever its registration switch says', () => {
    const input = { source: 'lca' as const, status: 'upcoming', registrationStatus: 'open', registered: 0, capacity: null, start: '2030-03-09', end: null }
    expect(eventStatus(input, '2030-03-01')).toBe('open')
    expect(eventStatus({ ...input, cancelled: true }, '2030-03-01')).toBe('cancelled')
  })

  it('says Cancelled on the Tournaments page, in the table and in the calendar\'s row', () => {
    render(<EventStatus row={row} />)
    expect(screen.getByText('Cancelled')).toBeTruthy()
    expect(statusWords(row)).toBe('Cancelled')
    expect(toUnified(row)).toMatchObject({ registration_status: 'closed', cancelled_at: AT })
  })

  it('says Cancelled under its name in the table, where a phone can see it', () => {
    render(<TableView rows={[row]} selectedKey={null} onSelect={() => {}} sort="soonest" onSort={() => {}} />)
    expect(screen.getByRole('rowheader').textContent).toContain('Cancelled')
  })

  it('is not offered for a calendar on its own page', () => {
    const facts = { name: 'Example Open', date: '2030-03-09', endDate: null, venue: null, location: 'Kenner, LA', organizer: null, fees: [], over: false }
    const view = render(<MemoryRouter><EventFactsCard {...facts} /></MemoryRouter>)
    expect(screen.getByRole('button', { name: /Add to calendar/ })).toBeTruthy()
    view.unmount()
    render(<MemoryRouter><EventFactsCard {...facts} cancelled /></MemoryRouter>)
    expect(screen.queryByRole('button', { name: /Add to calendar/ })).toBeNull()
  })

  it('says Cancelled on its club\'s page, with no Register', () => {
    const event = { status: 'upcoming', registration_status: 'closed', max_players: null, registered_count: 0, cancelled_at: AT } as const
    expect(eventState(event).words).toBe('Cancelled')
    expect(offersRegister(event)).toBe(false)
  })

  it('says Cancelled in My LCA and asks for no payment', () => {
    const cancelled = { ...entry, cancelled_at: AT }
    expect(STATUS_WORDS[entryStatus(cancelled)]).toBe('Cancelled')
    expect(owesPayment(entry, NOW)).toBe(true)
    expect(owesPayment(cancelled, NOW)).toBe(false)
    expect(nextEntry([cancelled], NOW)).toBeNull()
    expect(nextEvent([cancelled], NOW)).toBeNull()
  })

  it('says Cancelled on a child\'s page, with no Pay now', () => {
    const child: ApiChildPageEntry = {
      id: 'r1', tournament_id: 'example-open', section: 'Open', payment_status: 'pending', withdrawn_at: null, waitlisted_at: null, registered_at: '2030-01-01 12:00:00',
      tournament_name: 'Example Open', tournament_date: '2030-03-09', tournament_end_date: null, tournament_location: null, tournament_status: 'upcoming',
    }
    expect(canPayNow(child, '2030-03-01')).toBe(true)
    expect(canPayNow({ ...child, cancelled_at: AT }, '2030-03-01')).toBe(false)
    expect(entryStatusWords({ ...child, cancelled_at: AT })).toBe('Cancelled')
  })

  it('is never the event the homepage puts forward', () => {
    const events = [toUnified(row)]
    expect(selectHomeHero(events, NOW).event).toBeNull()
    expect(nextUpcoming(events, NOW.getTime())).toBeNull()
  })
})
