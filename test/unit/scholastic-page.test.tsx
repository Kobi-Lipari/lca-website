// @vitest-environment jsdom
//
// The Scholastic page for parents (WS11): its jump links in page order,
// its tags through StatusBadge's status prop and in words, the under-13 line,
// no member price anywhere, the one board-contact call for Ask a person, and
// no fetch in the page file. The feed is today's clearinghouse answer, mocked.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ contact: vi.fn() }))
vi.mock('@/areas/events/api', () => ({
  getClearinghouse: vi.fn().mockResolvedValue({
    tournaments: [
      { id: 'a', source: 'lca', is_lca: 1, name: 'Fixture Scholastic Open', start_date: '2027-02-06', end_date: null, organizer: null, city: 'Baton Rouge', state: 'LA', venue: null, registration_status: 'open', entry_fee: 25, max_players: 40, registered_count: 12, sections: [{ name: 'K-5' }] },
      { id: 'b', source: 'clearinghouse', is_lca: 0, name: 'Youth Chess Meet', start_date: '2027-03-20', end_date: null, organizer: 'Crescent City Chess', city: 'New Orleans', state: 'LA', venue: null, link: 'https://example.test/meet', sections: [] },
      { id: 'c', source: 'clearinghouse', is_lca: 0, name: 'Texas Youth Open', start_date: '2027-04-03', end_date: null, organizer: 'Elsewhere', city: 'Houston', state: 'TX', venue: null, sections: [] },
    ],
  }),
  getChampions: vi.fn().mockResolvedValue({
    champions: [{ id: 'x', year: 2026, title: 'K-5 State Scholastic', champion: 'Avery Fixture', notes: null, tournament_id: null, tournament_name: null, kind: 'scholastic', photo_url: null }],
    upcoming: [],
  }),
}))
vi.mock('@/lib/api', () => ({ submitContact: calls.contact }))

const { ScholasticParents } = await import('@/areas/events/components/ScholasticParents')

afterEach(() => {
  cleanup()
  calls.contact.mockReset()
})

const draw = () => render(<MemoryRouter><ScholasticParents /></MemoryRouter>)

describe('the Scholastic page for parents', () => {
  it('has the heading, the line for parents and six jump links in page order, with no season block until seasonSchedule is on', async () => {
    draw()
    expect(screen.getByRole('heading', { level: 1, name: 'Scholastic' })).toBeTruthy()
    expect(screen.getByText('For parents of players in kindergarten through grade 12')).toBeTruthy()
    const nav = screen.getByRole('navigation', { name: 'On this page' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual([
      "Your child's first tournament", 'Before your first event', 'Upcoming events', 'Clubs near you', 'Honor roll', 'Ask a person',
    ])
    expect(document.getElementById('season')).toBeNull()
    const ids = links.map((l) => l.getAttribute('href')!.slice(1))
    const order = ids.map((id) => document.getElementById(id)!)
    expect(order.every(Boolean)).toBe(true)
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    await waitFor(() => expect(screen.getByText('Fixture Scholastic Open')).toBeTruthy())
  })

  it('with siteHeader opens on the site\'s own page header, one h1 and the trail, and keeps its jump links', async () => {
    const { container } = render(<MemoryRouter><ScholasticParents siteHeader /></MemoryRouter>)
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Scholastic'])
    expect(container.querySelector('section.bg-brand-navy h1')).toBeTruthy()
    expect(screen.getByText('For parents of players in kindergarten through grade 12')).toBeTruthy()
    expect(within(screen.getByRole('navigation', { name: 'On this page' })).getAllByRole('link')).toHaveLength(6)
    await waitFor(() => expect(screen.getByText('Fixture Scholastic Open')).toBeTruthy())
  })

  it('shows an LCA event with its status in words, places left and one fee, and a partner event with no Register', async () => {
    draw()
    await waitFor(() => expect(screen.getByText('Fixture Scholastic Open')).toBeTruthy())
    const lca = screen.getByText('Fixture Scholastic Open').closest('li')!
    expect(within(lca).getByText('Registration open')).toBeTruthy()
    expect(lca.querySelector('[data-slot="status-badge"][data-status="open"]')).toBeTruthy()
    expect(within(lca).getByText('28 places left')).toBeTruthy()
    // The fee is in the row's one line under the name (eventRow on): the town, then the entry fee.
    expect(within(lca).getByText(/\$25 entry/)).toBeTruthy()
    const partner = screen.getByText('Youth Chess Meet').closest('li')!
    // A partner row says who runs it, and its one action is a link to the organizer's own site, named so a screen reader hears that (no site registration, no LCA tag).
    expect(within(partner).getByText(/Run by Crescent City Chess/)).toBeTruthy()
    expect(within(partner).queryByText('Run by LCA')).toBeNull()
    const outside = within(partner).getByRole('link', { name: /^Register on organizer's site for Youth Chess Meet, opens the organizer's site in a new tab/ })
    expect(outside.getAttribute('href')).toBe('https://example.test/meet')
    expect(outside.getAttribute('target')).toBe('_blank')
    expect(within(partner).queryByRole('link', { name: /^Register$/ })).toBeNull()
    expect(within(partner).queryByText(/places left/)).toBeNull()
  })

  it('keeps nearby-state events behind a button', async () => {
    draw()
    await waitFor(() => expect(screen.getByText('Youth Chess Meet')).toBeTruthy())
    expect(screen.queryByText('Texas Youth Open')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show nearby-state events' }))
    expect(screen.getByText('Texas Youth Open')).toBeTruthy()
  })

  it('says children under 13 have no account of their own, and shows no member price, sibling discount or lunch discount', () => {
    const { container } = draw()
    expect(screen.getByText(/Children under 13 do not have their own account/)).toBeTruthy()
    const text = container.textContent ?? ''
    expect(text).not.toMatch(/member price|members save|member discount|sibling (discount|price)|lunch discount|free or reduced|reduced-price|\$10 off/i)
  })

  it('opens a chess word in place', async () => {
    draw()
    const word = screen.getByText('Bye')
    const details = word.closest('details')!
    expect(details.open).toBe(false)
    fireEvent.click(word)
    expect(details.open).toBe(true)
    expect(within(details).getByText(/A round with no game/)).toBeTruthy()
  })

  it('sends Ask a person to the Scholastic Director seat through the board contact', async () => {
    calls.contact.mockResolvedValue({ ticketId: 't1', routedTo: null })
    draw()
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Parent' } })
    fireEvent.change(screen.getByLabelText('Your email'), { target: { value: 'parent@example.test' } })
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Which section?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(calls.contact).toHaveBeenCalledTimes(1))
    expect(calls.contact.mock.calls[0][0]).toMatchObject({ seatRef: 'scholastic-director', name: 'Parent', email: 'parent@example.test' })
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Thank you/))
  })

  it('shows the champions of the latest year with the band in words', async () => {
    draw()
    await waitFor(() => expect(screen.getByText('Avery Fixture')).toBeTruthy())
    expect(screen.getByRole('link', { name: 'Show all years' })).toBeTruthy()
  })

  it('shows no personal email address, and the page file calls no fetch', () => {
    const { container } = draw()
    // The association's shared address, given for concerns, is the one address the page shows.
    expect(container.innerHTML.replaceAll('info@louisianachess.org', '')).not.toMatch(/[\w.+-]+@[\w-]+\.\w+/)
    const root = join(__dirname, '../..')
    for (const f of ['src/pages/ScholasticPage.tsx', 'src/areas/events/components/ScholasticParents.tsx']) {
      expect(readFileSync(join(root, f), 'utf8'), f).not.toMatch(/\bfetch\(/)
    }
  })
})
