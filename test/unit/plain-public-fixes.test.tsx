// @vitest-environment jsdom
//
// Small public wording and link fixes: the About page's records never say rules are unpublished when the Bylaws
// page holds them, the treasurer's report links land on the reports, a sponsor's Contact link fills the subject
// "Sponsorship", gifts are called one thing, and an outside event says "Register on organizer's site".
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ docs: {} as Record<string, unknown[]> }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getGovernanceDocuments: (category: string) => Promise.resolve(held.docs[category] ?? []),
  getBoardSeats: () => Promise.resolve([]),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { RecordsList } = await import('@/areas/governance/components/RecordsList')
const { WhatYourDuesDo } = await import('@/areas/membership/components/WhatYourDuesDo')
const { GiveLine } = await import('@/areas/membership/components/GiveLine')
const { BecomeSponsorPage } = await import('@/pages/BecomeSponsorPage')
const { ContactPage } = await import('@/pages/ContactPage')
const { ORGANIZER_SITE_WORDS } = await import('@/areas/events/components/OrganizerSiteButton')
const { giveLabel } = await import('@/components/donateParts')

afterEach(() => { cleanup(); held.docs = {} })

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
