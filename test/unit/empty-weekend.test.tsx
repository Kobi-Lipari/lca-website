// @vitest-environment jsdom
//
// A weekend with no tournament still gives a next step: on the Tournaments page "This weekend" shows the next
// event and the clubs that meet that weekend, and on the homepage the This weekend card does the same.
import './holdLookOff'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const NEXT = {
  source: 'lca', id: 'fall-open', slug: 'fall-open', name: 'Fall Open', start_date: '2026-10-24', end_date: null, city: 'Kenner', state: 'LA', venue: null,
  type: 'classical', rating_system: 'US Chess', eligibility: null, organizer: 'Example Chess Club', status: 'open', external_url: null,
  registered_count: 0, capacity: null, price_now: 30, price_next: null, next_price_change: null,
}
vi.mock('@/lib/siteSettings', () => ({ useResultsButton: () => false }))
vi.mock('@/areas/events/api', () => ({
  getEvents: vi.fn(async (query: string) => ({ events: query.includes('when=weekend') ? [] : [NEXT], today: '2026-10-08' })),
  getClearinghouse: vi.fn(async () => ({ tournaments: [] })),
}))
vi.mock('@/areas/clubs/api', () => ({
  getClubs: vi.fn(async () => [{ id: 'k1', name: 'Sample Knights', meeting_schedule: 'Saturdays at 10am' }]),
}))
vi.mock('@/components/auth/useFinishProfileFirst', () => ({ useFinishProfileFirst: () => ({ first: () => false, refused: () => false }) }))
vi.mock('@/areas/registration', () => ({ RegistrationReminderButton: () => null }))

const { EventsDiscovery } = await import('@/areas/events/components/discovery/EventsDiscovery')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-08T17:00:00Z'))
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('an empty This weekend on the Tournaments page', () => {
  it('shows the next tournament and the clubs that meet that weekend', async () => {
    render(<MemoryRouter initialEntries={['/tournaments?when=weekend']}><EventsDiscovery /></MemoryRouter>)
    const box = await screen.findByRole('region', { name: 'No tournaments this weekend' })
    const next = await within(box).findByRole('link', { name: 'Fall Open' })
    expect(next.getAttribute('href')).toBe('/tournaments/fall-open')
    expect(box.textContent).toContain('Sat, Oct 24')
    expect(await within(box).findByText('Sample Knights')).toBeTruthy()
    expect(box.textContent).toContain('Sat, 10:00 AM')
    expect(within(box).getByRole('button', { name: 'Clear filters' })).toBeTruthy()
  })
})
