// @vitest-environment jsdom
// LCA's own events that the sheet lists with no tournament page: they read as
// LCA's, say how to register, and give the association's address.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { nextUpKind } from '../../domain/events/homeHero'
import { isLcaOrganizer, LCA_EMAIL, listingContact, runByLca } from '../../domain/events/lcaListing'
import { EventStatus } from '@/areas/events/components/discovery/EventStatus'
import { statusWords } from '@/areas/events/components/discovery/eventsView'
import { eventLink } from '@/components/home/eventWords'
import { LCA_EMAIL as NAV_EMAIL } from '@/lib/nav'

afterEach(cleanup)

const LCA = 'Louisiana Chess Association'

describe('a listing LCA organizes', () => {
  it('is known by its organizer, and no other name is taken for it', () => {
    for (const name of [LCA, ' louisiana  chess association ', 'LCA']) expect(isLcaOrganizer(name)).toBe(true)
    for (const name of ['Mississippi Chess Association', 'Downriver Chess', '', null, undefined]) expect(isLcaOrganizer(name)).toBe(false)
  })

  it('shows the association\'s address, and another organizer keeps its own contact', () => {
    expect(listingContact(LCA, 'someone@example.org')).toBe(LCA_EMAIL)
    expect(listingContact(LCA, null)).toBe(LCA_EMAIL)
    expect(listingContact('Example Club', 'someone@example.org')).toBe('someone@example.org')
    expect(NAV_EMAIL).toBe(LCA_EMAIL)
  })

  it('reads as LCA\'s wherever the kind of event is said', () => {
    const row = { source: 'partner' as const, status: 'listed' as const, organizer: LCA }
    expect(runByLca(row)).toBe(true)
    expect(statusWords(row)).toBe('Run by LCA')
    expect(nextUpKind({ source: 'clearinghouse', organizer: LCA })).toBe('LCA event')
    render(<MemoryRouter><EventStatus row={row} /></MemoryRouter>)
    expect(screen.queryByText('Outside organizer')).toBeNull()
  })

  it('leads to its page here when the listing has no link of its own', () => {
    const listing = { id: 'example-open-2027-01-02', source: 'clearinghouse', organizer: LCA, link: null }
    expect(eventLink(listing as never)).toEqual({ href: '/tournaments/p/example-open-2027-01-02', external: false })
    expect(eventLink({ ...listing, organizer: 'Example Club' } as never)).toBeNull()
  })
})
