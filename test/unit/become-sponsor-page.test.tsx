// @vitest-environment jsdom
//
// The Become a sponsor page (becomeSponsor): its words and sections, the seven levels with their prices, the button to the
// Contact page, the package download shown only when an address is set, and what the page must never say (an email
// address, a phone number, a tax claim, a dash in a sentence). The switch's own effects are held here too: the route, the
// footer link and the Website help line exist only while it is on.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ pdf: null as string | null }))
vi.mock('@/lib/siteSettings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/siteSettings')>()),
  useSponsorPackage: () => held.pdf,
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { BecomeSponsorPage } = await import('@/pages/BecomeSponsorPage')
const { PAGES } = await import('@/lib/pageNames')
const { FEATURES } = await import('@/lib/features')
const { footerColumns, navEntry } = await import('@/lib/nav')

afterEach(() => {
  cleanup()
  held.pdf = null
})

function draw() {
  return render(
    <MemoryRouter initialEntries={['/sponsor']}>
      <Routes>
        <Route path="/sponsor" element={<BecomeSponsorPage />} />
        <Route path="/contact" element={<p>Contact page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('the page', () => {
  it('has one h1, then the four sections as h2 in order, with the cards as h3', () => {
    draw()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Become a sponsor')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Chess is for everyone',
      'Where your support goes',
      'Choose your level',
      'In kind gifts are welcome',
      'Talk with us',
    ])
    const h3 = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(h3.slice(0, 4)).toEqual(['Equipment', 'Youth and schools', 'Learning', 'Access'])
    // With sponsorLadder on the levels run from the lowest price up.
    expect(h3.slice(4)).toEqual(['Community Partner', 'Event Partner', 'Regional Partner', 'High School Chess Package', 'Statewide Partner', 'Champion Partner', 'Grandmaster Partner'])
  })

  it('says why chess and where the support goes, in the words of the package', () => {
    draw()
    expect(screen.getByText(/Chess builds focus, patience and problem solving\./)).toBeTruthy()
    expect(screen.getByText(/supports tournaments, school chess clubs and community events across the state/)).toBeTruthy()
    expect(screen.getByText('Boards, pieces and clocks for tournaments, school clubs and community events.')).toBeTruthy()
    expect(screen.getByText('Starting and growing chess clubs in Louisiana schools, with memberships for students.')).toBeTruthy()
    expect(screen.getByText('Chess books and instruction that help new players and organizers build skills.')).toBeTruthy()
    expect(screen.getByText('Tournament space and support that bring chess into more communities.')).toBeTruthy()
  })

  it('lists the seven levels with their prices, lowest first (sponsorLadder), each with its line', () => {
    draw()
    const items = [...document.querySelectorAll<HTMLElement>('[data-level]')]
    expect(items.map((li) => li.getAttribute('data-level'))).toEqual(['community', 'event', 'regional', 'highSchool', 'statewide', 'champion', 'grandmaster'])
    expect(items.map((li) => within(li).getByText(/^\$[\d,]+$/).textContent)).toEqual(['$250', '$500', '$1,000', '$1,500', '$2,500', '$5,000', '$10,000'])
    // With the ladder a row shows what the level adds, and holds the full line for a screen reader's order in a hidden copy.
    expect(within(items[5]).getAllByText(/your logo on louisianachess\.org for 12 months/).length).toBeGreaterThan(0)
    expect(within(items[3]).getByText(/10 tournament sets with carrying cases, 10 digital clocks, 10 scorebooks, a demonstration board/)).toBeTruthy()
    expect(within(items[3]).getByText(/10 US Chess youth memberships/)).toBeTruthy()
    expect(within(items[0]).getByText('Your name listed in a sponsor thank you after the supported event.')).toBeTruthy()
  })

  it('carries the footnote and the in kind gifts line', () => {
    draw()
    expect(screen.getByText(/Recognition is coordinated for the event or program supported and depends on production deadlines and available space\. Final benefits are confirmed with each partner\./)).toBeTruthy()
    expect(screen.getByText(/Boards and clocks, chess books and tournament space all help\./)).toBeTruthy()
  })

  it('has a button to the Contact page named "Talk with us about sponsoring"', () => {
    draw()
    const link = screen.getByRole('link', { name: 'Talk with us about sponsoring' })
    expect(link.getAttribute('href')).toBe(`${navEntry('contact').href}?subject=sponsorship`)
    expect(link.getAttribute('href')).toBe('/contact?subject=sponsorship')
    expect(link.className).toContain('h-11')
  })

  it('shows no download while no package address is set', () => {
    draw()
    expect(screen.queryByRole('link', { name: /sponsorship package/i })).toBeNull()
  })

  it('shows the download, opening in a new tab, once an address is set', () => {
    held.pdf = 'https://example.org/package.pdf'
    draw()
    const link = screen.getByRole('link', { name: 'Download the sponsorship package (PDF), opens in a new tab' })
    expect(link.getAttribute('href')).toBe('https://example.org/package.pdf')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.className).toContain('min-h-11')
  })

  it('writes no email address, phone number, tax claim, old name for US Chess, or dash in a sentence', () => {
    draw()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/@/)
    expect(text).not.toMatch(/mailto:/i)
    expect(text).not.toMatch(/\(?\b\d{3}\)?[ .]\d{3}[ .]\d{4}\b/)
    expect(text).not.toMatch(/tax|deductible|501|non-?profit|nonprofit|exempt|charit/i)
    expect(text).not.toMatch(/USCF/)
    expect(text).not.toMatch(/[\u2012-\u2015]| - /)
    expect(document.querySelector('a[href^="mailto:"], a[href^="tel:"]')).toBeNull()
  })

  it('names itself in the page names table, in sentence case, at /sponsor', () => {
    expect(PAGES.sponsor).toMatchObject({ name: 'Become a sponsor', path: '/sponsor' })
  })
})

describe('the switch', () => {
  it('is declared on, so the route, the footer link and the help line are there', () => {
    expect(FEATURES.becomeSponsor).toBe(true)
    expect(footerColumns().flatMap((c) => c.links)).toContain('becomeSponsor')
  })

  it('puts the footer link in the Help and contact column when on, and only then', () => {
    const on = footerColumns({ ...FEATURES, becomeSponsor: true })
    const contact = on.find((c) => c.title === 'Help and contact')!
    expect(contact.links).toEqual(['email', 'contact', 'membershipHelp', 'websiteHelp', 'becomeSponsor', 'glossary'])
    expect(navEntry('becomeSponsor', { ...FEATURES, becomeSponsor: true })).toMatchObject({ label: 'Become a sponsor', href: '/sponsor', live: true })
    expect(navEntry('becomeSponsor', { ...FEATURES, becomeSponsor: false }).live).toBe(false)
    const off = footerColumns({ ...FEATURES, becomeSponsor: false }).find((c) => c.title === 'Help and contact')!
    expect(off.links).toEqual(['email', 'contact', 'membershipHelp', 'websiteHelp', 'glossary'])
  })
})
