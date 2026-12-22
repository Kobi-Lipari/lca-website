// @vitest-environment jsdom
//
// The new club page's People who run the club (decision 19): drawn between
// News and Contact, and listed in the section nav, only when the answer
// lists someone, each person as their role and then their name; an answer
// with an empty list, or none at all (CLUB_PAGES_ON unset), draws nothing
// of it. The page is drawn through the real client, with fetch stubbed and
// the club pages on through the mocked FEATURES. The page the server writes
// before any script (functions/utils/clubs/pageHtml.ts) writes the same list
// in plain HTML, and the answer's contract holds each person strictly. Every
// name and club here is made up.
import './holdLookOff'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { ClubPageResponse } from '@domain/contracts'
import { clubPageBody } from '../../functions/utils/clubs/pageHtml'
import { clubPageResponseSchema } from '../../domain/contracts/clubPage'
import { CLUB_SLUG, bareAnswer, visitor } from './helpers/clubPageAnswer'

const flags = vi.hoisted(() => ({ newClubs: true, newLook: true, clubKeepers: false, clubEmailHidden: true }))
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
vi.mock('@/areas/clubs/components/LCAMap', () => ({ LCAMap: () => null }))

const { ClubListingPage } = await import('@/pages/ClubListingPage')

let answer: ClubPageResponse = bareAnswer()
beforeEach(() => {
  answer = bareAnswer()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === `/api/clubs/${CLUB_SLUG}/page`
    ? new Response(JSON.stringify(answer), { status: 200 })
    : new Response(JSON.stringify({ error: 'Club not found' }), { status: 404 }))))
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
  await screen.findByRole('heading', { level: 1, name: 'Example Chess Club' }, { timeout: 5000 })
  await act(async () => {})
}

const navLinks = () => within(screen.getByRole('navigation', { name: 'On this page' })).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])

describe('the people who run the club on the new club page', () => {
  it('draws them as role then name, between the sections before and Contact, and lists the section in the nav', async () => {
    answer = { ...bareAnswer(), people: [{ role: 'Club President', name: 'Player One' }, { role: 'Club Coach', name: 'Player Two' }] }
    await draw()
    const heading = screen.getByRole('heading', { level: 2, name: 'People who run the club' })
    const section = heading.closest('section') as HTMLElement
    expect(section.id).toBe('people')
    const rows = within(section).getAllByRole('listitem').map((li) => Array.from(li.querySelectorAll('p')).map((p) => p.textContent))
    expect(rows).toEqual([['Club President', 'Player One'], ['Club Coach', 'Player Two']])
    expect(section.textContent).not.toMatch(/@/)
    // After the sections the answer names, before Contact.
    const contact = screen.getByRole('heading', { level: 2, name: 'Contact' })
    expect(section.compareDocumentPosition(contact) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(navLinks()).toEqual([
      ['About', '#about'], ['When and where', '#when-and-where'], ['People who run the club', '#people'], ['Contact', '#contact'],
    ])
  })

  it('draws nothing of them for an empty list or an answer that carries none', async () => {
    for (const next of [{ ...bareAnswer(), people: [] }, bareAnswer()]) {
      answer = next
      await draw()
      expect(screen.queryByRole('heading', { name: 'People who run the club' })).toBeNull()
      expect(document.getElementById('people')).toBeNull()
      expect(navLinks().map(([words]) => words)).toEqual(['About', 'When and where', 'Contact'])
      cleanup()
    }
  })
})

/** The written body with its wrapper's mark and its style element taken out: its words, their order and their tags. */
const plainOf = (body: string) => body.replace(/^<main data-club-written-page><style>[^<]*<\/style>/, '<main>')

describe('the people who run the club on the page the server writes', () => {
  it('writes the people who run the club, each as role and then name, escaped, between Events and Contact, only when the answer lists someone (decision 19)', () => {
    const contact = '<section><h2>Contact</h2>'
    const people = [{ role: 'Club President', name: 'Player One' }, { role: 'Coach <b>', name: 'Player "Two"' }]
    const body = plainOf(clubPageBody({ ...bareAnswer(), people }))
    expect(body).toContain('</section><section id="people"><h2>People who run the club</h2><ul><li>Club President: Player One</li>'
      + '<li>Coach &lt;b&gt;: Player &quot;Two&quot;</li></ul></section>' + contact)
    for (const none of [{ ...bareAnswer(), people: [] }, bareAnswer()]) {
      expect(plainOf(clubPageBody(none))).toBe(plainOf(clubPageBody(bareAnswer())))
      expect(plainOf(clubPageBody(none))).not.toContain('People who run the club')
    }
  })
})

const parses = (value: unknown) => clubPageResponseSchema.safeParse(value).success

describe('the club page\'s contract for the people who run the club', () => {
  it('takes the people who run the club strictly by role and name, and no email or member id beside them (decision 19)', () => {
    const base = bareAnswer()
    const people = [{ role: 'Club President', name: 'Player One' }, { role: 'Club Coach', name: 'Player Two' }]
    expect(parses({ ...base, people })).toBe(true)
    expect(parses({ ...base, people: [] })).toBe(true)
    for (const extra of [{ email: 'player.one@example.org' }, { member_id: 'member-1' }, { id: 'officer-1' }, { full_name: 'Player One' }]) {
      expect(parses({ ...base, people: [{ ...people[0], ...extra }] }), Object.keys(extra)[0]).toBe(false)
    }
    expect(parses({ ...base, people: [{ role: 'Club President' }] })).toBe(false)
    expect(parses({ ...base, people: [{ name: 'Player One' }] })).toBe(false)
  })
})
