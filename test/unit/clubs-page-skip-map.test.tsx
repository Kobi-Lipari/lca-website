// @vitest-environment jsdom
//
// The Clubs page's "Skip the map" link (decision 120's map has many Tab stops
// before the first club card). The link comes before the map in the page's
// order, is hidden until it has the focus, and moves the focus to the list of
// clubs without changing the address.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiClubListItem } from '@/lib/api'

const api = vi.hoisted(() => ({ getClubs: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/areas/clubs/components/LCAMap', () => ({ LCAMap: () => null }))

const { ClubsPage } = await import('@/pages/ClubsPage')

const CLUBS: ApiClubListItem[] = [
  { id: 'c1', name: 'Example Chess Club', city: 'Example City', meeting_schedule: null, color: '#1f4e79', image_url: null, region: null, latitude: 29.7, longitude: -91.2 },
]

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  api.getClubs.mockReset()
  api.getClubs.mockResolvedValue(CLUBS)
})
afterEach(() => cleanup())

describe('the Clubs page "Skip the map" link', () => {
  it('comes before the map and the list, shows on focus, and points at the list', async () => {
    render(<MemoryRouter initialEntries={['/clubs']}><ClubsPage /></MemoryRouter>)
    const link = await screen.findByRole('link', { name: 'Skip the map' })
    const list = document.getElementById('club-cards') as HTMLElement
    expect(link.getAttribute('href')).toBe('#club-cards')
    expect(list).not.toBeNull()
    expect(list.getAttribute('tabindex')).toBe('-1')
    // Hidden until focused, then drawn in place.
    expect(link.className).toMatch(/\bsr-only\b/)
    expect(link.className).toMatch(/focus:not-sr-only/)
    // Before the list in the document, and before the first club's button.
    expect(link.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const firstClub = await screen.findByRole('button', { name: /Example Chess Club/ })
    expect(link.compareDocumentPosition(firstClub) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('moves the focus to the list and scrolls to it, leaving the address alone', async () => {
    render(<MemoryRouter initialEntries={['/clubs']}><ClubsPage /></MemoryRouter>)
    const link = await screen.findByRole('link', { name: 'Skip the map' })
    const notPrevented = fireEvent.click(link)
    expect(notPrevented).toBe(false)
    expect(document.activeElement).toBe(document.getElementById('club-cards'))
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })
})
