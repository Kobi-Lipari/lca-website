// @vitest-environment jsdom
//
// The club page as a profile (clubProfile): one navy header with the club's own badge, its name as the one h1 and the
// page's three actions; the facts card first; About only when it says something the schedule does not; and the nearest
// clubs as rows. Off, the page is as it was. Every name, address and club here is made up.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { ClubPageResponse } from '@domain/contracts'
import { CLUB_SLUG, bareAnswer, fullAnswer, visitor } from './helpers/clubPageAnswer'

vi.setConfig({ testTimeout: 15000 })

const flags = vi.hoisted(() => ({ newClubs: true, newLook: true, pageHeaderSeal: true, clubPageHeader: true, clubProfile: true, clubKeepers: false, clubEmailHidden: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}))
vi.mock('@/areas/clubs/components/LCAMap', () => ({ LCAMap: () => <div data-testid="club-map" /> }))

const { ClubListingPage } = await import('@/pages/ClubListingPage')

let answer: ClubPageResponse
beforeEach(() => {
  flags.clubProfile = true
  answer = fullAnswer()
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(answer), { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function draw() {
  render(
    <AuthContext.Provider value={visitor()}>
      <MemoryRouter initialEntries={[`/clubs/${CLUB_SLUG}`]}>
        <Routes><Route path="/clubs/:id" element={<ClubListingPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return screen.findByRole('heading', { level: 1, name: 'Example Chess Club' }, { timeout: 5000 })
}
const profile = () => document.querySelector('[data-layout="profile"]')
const facts = () => document.querySelector('[data-slot="club-facts"]') as HTMLElement

describe('the header', () => {
  it('holds the club\'s badge, its name as the one h1, its trail and its three actions, and no logo plate', async () => {
    const h1 = await draw()
    const header = h1.closest('[data-slot="club-profile-header"]') as HTMLElement
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(document.querySelector('[data-slot="page-seal"]')).toBeNull()
    expect(header.querySelector('[data-slot="club-badge"]')!.textContent).toBe('EC')
    expect(within(header).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Home', 'Clubs', 'Example Chess Club'])
    expect(within(header).getByRole('link', { name: 'Contact the club' }).getAttribute('href')).toBe('#contact')
    expect(within(header).getByRole('link', { name: 'Directions to Example Library (opens in a new tab)' }).getAttribute('href')).toContain('30.1')
    expect(within(header).getByRole('button', { name: 'Share' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(h1))
  })

  it('draws the club\'s logo, and its initials once the logo does not load', async () => {
    answer.club.logo = '/api/clubs/c-example-club/logo?v=1'
    const h1 = await draw()
    const header = h1.closest('[data-slot="club-profile-header"]') as HTMLElement
    const badge = header.querySelector('img[data-slot="club-badge"]') as HTMLImageElement
    expect(badge.getAttribute('src')).toBe('/api/clubs/c-example-club/logo?v=1')
    expect(badge.alt).toBe('')
    fireEvent.error(badge)
    expect(header.querySelector('img')).toBeNull()
    expect(header.querySelector('[data-slot="club-badge"]')!.textContent).toBe('EC')
  })
})

describe('the facts card', () => {
  it('comes before the page\'s other parts, with when, where and good to know', async () => {
    await draw()
    const card = facts()
    expect(within(card).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Meets', 'Where', 'Good to know'])
    expect(within(card).getByText('Saturdays, 10 AM')).toBeTruthy()
    expect(within(card).getByText('Wednesdays, 6 PM')).toBeTruthy()
    // The club's own sentence stays under the short lines, and is said once on the page.
    expect(screen.getAllByText(/Saturdays from 10:00 AM/)).toHaveLength(1)
    expect(within(card).getByText('Example Cafe')).toBeTruthy()
    expect(within(card).getByText(/Free\. Saturday rated games/)).toBeTruthy()
    expect(within(card).getByRole('button', { name: /Suggest an update/ })).toBeTruthy()
    const contact = document.getElementById('contact')!
    expect(card.compareDocumentPosition(contact) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('offers Ask for times, to the Contact form, where the club states none', async () => {
    answer = bareAnswer()
    answer.statement = { text: '', told: '' }
    await draw()
    expect(within(facts()).getByRole('link', { name: 'Ask for times' }).getAttribute('href')).toBe('#contact')
  })

  it('leaves out Good to know when the club has said nothing for it', async () => {
    answer = bareAnswer()
    await draw()
    expect(within(facts()).queryByText('Good to know')).toBeNull()
  })
})

describe('About', () => {
  it('is drawn when the club says more than its schedule', async () => {
    await draw()
    expect(document.getElementById('about')!.textContent).toContain('We have met in Example City for years.')
  })

  it('is left out when it only repeats the schedule', async () => {
    answer = bareAnswer()
    answer.about.text = 'Meets first and third Tuesdays at 7pm at Example Library.'
    await draw()
    expect(document.getElementById('about')).toBeNull()
    expect(within(facts()).getByText('1st and 3rd Tuesdays, 7 PM')).toBeTruthy()
  })
})

describe('the nearest clubs', () => {
  it('are rows that are one link each, with a badge, the town, the distance and when they meet', async () => {
    answer.nearest = [
      { name: 'Example Rooks Club', city: 'Example Town', slug: 'example-rooks-club', statement: 'Mondays at 6:00 PM.', distance: 'about 24 mi', logo: '/api/clubs/example-rooks-club/logo?v=1' },
      { name: 'Example Bishops Club', city: 'Example Village', slug: 'example-bishops-club', statement: null, distance: 'about 39 mi', logo: null },
    ]
    await draw()
    const near = document.querySelector('[data-slot="nearby-clubs"]') as HTMLElement
    expect(within(near).getByRole('link', { name: 'Example Rooks Club Example Town · about 24 mi Mon 6 PM' }).getAttribute('href')).toBe('/clubs/example-rooks-club')
    expect(within(near).getByRole('link', { name: 'Example Bishops Club Example Village · about 39 mi Ask for times' })).toBeTruthy()
    // The club's own logo where the answer has one, as in the Clubs list; its initials where it has none.
    expect([...near.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(['/api/clubs/example-rooks-club/logo?v=1'])
  })
})

describe('with the switch off', () => {
  it('draws the page as it was', async () => {
    flags.clubProfile = false
    await draw()
    expect(profile()).toBeNull()
    expect(facts()).toBeNull()
    expect(document.querySelector('[data-slot="page-seal"]')).not.toBeNull()
  })
})
