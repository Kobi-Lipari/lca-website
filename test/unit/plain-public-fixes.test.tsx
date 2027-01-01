// @vitest-environment jsdom
//
// Small public wording and link fixes: the About page's records never say rules are unpublished when the Bylaws
// page holds them, the treasurer's report links land on the reports, a sponsor's Contact link fills the subject
// "Sponsorship", gifts are called one thing, and an outside event says "Register on organizer's site".
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ docs: {} as Record<string, unknown[]>, members: [] as unknown[], seats: [] as unknown[] }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getGovernanceDocuments: (category: string) => Promise.resolve(held.docs[category] ?? []),
  getBoardMembers: () => Promise.resolve(held.members),
  getBoardSeats: () => Promise.resolve(held.seats),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { useLastStamp } = await import('@/areas/governance/useLastUpdated')
const { RecordsList } = await import('@/areas/governance/components/RecordsList')
const { WhatYourDuesDo } = await import('@/areas/membership/components/WhatYourDuesDo')
const { GiveLine } = await import('@/areas/membership/components/GiveLine')
const { BecomeSponsorPage } = await import('@/pages/BecomeSponsorPage')
const { ContactPage } = await import('@/pages/ContactPage')
const { ORGANIZER_SITE_WORDS } = await import('@/areas/events/components/OrganizerSiteButton')
const { giveLabel } = await import('@/components/donateParts')

afterEach(() => { cleanup(); held.docs = {}; held.members = []; held.seats = [] })

const draw = (node: React.ReactNode, entry = '/') => render(<MemoryRouter initialEntries={[entry]}>{node}</MemoryRouter>)
const REPORT = { id: 't', category: 'treasurer', title: 'Report', year: 2025, doc_date: null, created_at: '2026-01-01' }

describe('the About records', () => {
  it('say where the rules are when no rules document is posted, never that they are unpublished', async () => {
    draw(<RecordsList />)
    const rules = screen.getByRole('link', { name: 'Rules and policies' })
    await waitFor(() => expect(rules.closest('li')!.textContent).toContain('Tournament rules are on the Bylaws page'))
    expect(rules.closest('li')!.textContent).not.toContain('Not published')
    expect(rules.getAttribute('href')).toBe('/about/bylaws#tournament-rules')
  })

  it('count the bylaws apart from their amendments', async () => {
    const bylaw = (id: string, title: string) => ({ ...REPORT, id, category: 'bylaws', title })
    held.docs = { bylaws: [bylaw('a', 'Bylaws'), bylaw('b', '2018 Amendments'), bylaw('c', '2017 Amendments')] }
    draw(<RecordsList />)
    const row = screen.getByRole('link', { name: 'Bylaws' }).closest('li')!
    await waitFor(() => expect(row.textContent).toContain('1 set of bylaws and 2 amendments published. Last updated'))
  })

  it("date the Board page from the last time a seat changed hands, not from when its row was made", async () => {
    held.members = [{ created_at: '2026-07-07 16:00:00' }]
    held.seats = [{ changed_at: '2026-11-20 18:00:00' }, { changed_at: null }]
    function Stamp() { return <p>{useLastStamp('board').stamp}</p> }
    draw(<Stamp />)
    await screen.findByText('2026-11-20 18:00:00')
  })

  it("send the treasurer's reports link to the reports", async () => {
    held.docs = { treasurer: [REPORT] }
    draw(<RecordsList />)
    expect(screen.getByRole('link', { name: "Treasurer's reports" }).getAttribute('href')).toBe('/about/records#treasurer')
  })

  it("the Membership page's report link opens the report itself", () => {
    draw(<WhatYourDuesDo report={REPORT as never} />)
    expect(screen.getByRole('link', { name: /treasurer.s report/ }).getAttribute('href')).toBe(`/about/records/${REPORT.id}`)
  })
})

describe('words', () => {
  it('a sponsor page Contact link fills the subject Sponsorship', async () => {
    draw(<BecomeSponsorPage packageUrl={null} />)
    for (const link of screen.getAllByRole('link', { name: /Contact LCA|Talk with us/ })) expect(link.getAttribute('href')).toBe('/contact?subject=sponsorship')
    cleanup()
    draw(<ContactPage />, '/contact?subject=sponsorship')
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('Sponsorship')
  })

  it('calls a gift a donation everywhere', () => {
    draw(<GiveLine />)
    expect(screen.getByRole('link', { name: 'Donate' }).getAttribute('href')).toBe('/give')
    expect(giveLabel(25)).toBe('Donate $25')
  })

  it("says Register on organizer's site for an outside event", () => {
    expect(ORGANIZER_SITE_WORDS).toBe("Register on organizer's site")
  })
})
