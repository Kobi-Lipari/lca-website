// @vitest-environment jsdom
//
// A partner listing's page (WS04, /tournaments/p/:slug), drawn from the real page with the listing call stubbed: the
// facts card that never hides a row, the date to be confirmed, the main action by the link's state, the stale notice, the
// source line and "Also near". No request leaves the test. Every name here is made up.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PartnerEventResponse } from '@domain/contracts'

const answer = vi.hoisted(() => ({ value: null as unknown, error: null as Error | null }))
vi.mock('@/areas/events/api', () => ({
  getPartnerEvent: vi.fn(async () => { if (answer.error) throw answer.error; return answer.value }),
}))

const listing = (over: Partial<PartnerEventResponse['listing']> = {}): PartnerEventResponse => ({
  listing: {
    id: 'gulfport-open-2099-12-05', slug: 'gulfport-open-2099-12-05', name: 'Gulfport Open', start_date: '2099-12-05', end_date: null, organizer: 'Example Partner Club',
    city: 'Gulfport', state: 'MS', venue: 'Example Hall', rating_system: 'US Chess', eligibility: null, contact: 'partner@example.org', link: 'partner.example.org/entry',
    synced_at: new Date().toISOString().slice(0, 19).replace('T', ' '), ...over,
  },
  also_near: [{ id: 'gulfport-blitz', source: 'partner', slug: 'gulfport-blitz', name: 'Gulfport Blitz', start_date: '2099-12-20' }],
})

const { PartnerEventPage } = await import('@/pages/PartnerEventPage')
const open = () => render(<MemoryRouter initialEntries={['/tournaments/p/x']}><Routes><Route path="/tournaments/p/:slug" element={<PartnerEventPage />} /></Routes></MemoryRouter>)

afterEach(() => { cleanup(); answer.error = null })

describe('a partner listing\'s page', () => {
  it('shows the dates with weekdays, every row of facts with a blank one saying so, and the organizer\'s site as the main action', async () => {
    answer.value = listing()
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Gulfport Open' })).toBeTruthy()
    const facts = screen.getByRole('region', { name: 'Facts' })
    expect(within(facts).getByText('Sat, Dec 5, 2099')).toBeTruthy()
    expect(within(facts).getAllByRole('term').map((t) => t.textContent)).toEqual(['When', 'Organizer', 'City and state', 'Venue', 'Rating system', 'Eligibility', 'Contact'])
    expect(within(facts).getByText('Not in the listing yet')).toBeTruthy()
    const link = screen.getByRole('link', { name: /Register on the organizer's site/ })
    expect(link.getAttribute('href')).toBe('https://partner.example.org/entry')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(screen.queryByRole('link', { name: /^Register$/ })).toBeNull()
    expect(screen.getByText(/Listed from the Gulf South tournament calendar · updated/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Gulfport Blitz' }).getAttribute('href')).toBe('/tournaments/p/gulfport-blitz')
  })

  it('reads a date nobody can pin down as "Date to be confirmed by the organizer" and holds Add to calendar off', async () => {
    answer.value = listing({ start_date: 'TBA' })
    open()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getAllByText(/Date to be confirmed by the organizer/).length).toBeGreaterThan(0)
    expect((screen.getByRole('button', { name: 'Add to calendar' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Date to be confirmed')).toBeTruthy()
  })

  it('makes "Contact the organizer" the main action when the link cannot be opened, and mails the contact', async () => {
    answer.value = listing({ link: 'javascript:alert(1)' })
    open()
    const contact = await screen.findByRole('link', { name: 'Contact the organizer' })
    expect(contact.getAttribute('href')).toBe('mailto:partner@example.org')
    expect(screen.queryByRole('link', { name: /Register on the organizer's site/ })).toBeNull()
  })

  it('says in words when the sync is stale, keeps the page, and says when the city stands in for a missing venue', async () => {
    answer.value = listing({ synced_at: '2000-01-01 06:00:00', venue: null })
    open()
    expect((await screen.findByRole('note')).textContent).toContain('has not updated this listing')
    expect(screen.getByText(/no venue, so directions are from the city center/)).toBeTruthy()
  })

  it('hides the map line with no city, and says the listing is gone for an unknown slug', async () => {
    answer.value = listing({ city: null })
    open()
    await screen.findByRole('heading', { level: 1, name: 'Gulfport Open' })
    expect(screen.queryByText(/directions/)).toBeNull()
    cleanup()
    answer.error = new Error('Listing not found')
    open()
    expect(await screen.findByText(/no longer in the Gulf South tournament calendar/)).toBeTruthy()
  })

  it('says the listing could not be loaded in plain words, and Try again asks once more', async () => {
    answer.error = new Error('HTTP 500 at /api/events/partner/x')
    open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('The listing could not be loaded.')
    expect(alert.textContent).not.toContain('500')
    answer.error = null
    answer.value = listing()
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Gulfport Open' })).toBeTruthy()
    expect(screen.getByText(/Outside organizer ·/)).toBeTruthy()
  })
})
