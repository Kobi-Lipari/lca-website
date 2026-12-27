// @vitest-environment jsdom
//
// The sponsor ladder on the Become a sponsor page (sponsorLadder): the band under the page header, the seven levels as one
// list from the lowest price to the highest with "Adds:" in front of what a level adds, the full sentence kept for
// screen readers, the tag on the High School Chess Package, and the phone's bar above the tab bar. Off, the page is the
// grid of boxes it was (test/unit/become-sponsor-page.test.tsx holds that).
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ pdf: null as string | null, ladder: true }))
vi.mock('@/lib/siteSettings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/siteSettings')>()),
  useSponsorPackage: () => held.pdf,
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get sponsorLadder() { return held.ladder } } }
})

const { BecomeSponsorPage } = await import('@/pages/BecomeSponsorPage')
const { FEATURES } = await import('@/lib/features')

afterEach(() => {
  cleanup()
  held.pdf = null
  held.ladder = true
})

function draw() {
  return render(
    <MemoryRouter initialEntries={['/sponsor']}>
      <Routes>
        <Route path="/sponsor" element={<BecomeSponsorPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-level]')]

describe('the sponsor ladder', () => {
  it('starts off', () => {
    expect(Object.hasOwn(FEATURES, 'sponsorLadder')).toBe(true)
  })

  it('lists the seven levels from the lowest price to the highest, each with its price and name', () => {
    draw()
    expect(rows().map((li) => li.getAttribute('data-level'))).toEqual(['community', 'event', 'regional', 'highSchool', 'statewide', 'champion', 'grandmaster'])
    expect(rows().map((li) => within(li).getByText(/^\$[\d,]+$/).textContent)).toEqual(['$250', '$500', '$1,000', '$1,500', '$2,500', '$5,000', '$10,000'])
    expect(rows().map((li) => li.querySelector('h3')?.textContent)).toEqual([
      'Community Partner', 'Event Partner', 'Regional Partner', 'High School Chess Package', 'Statewide Partner', 'Champion Partner', 'Grandmaster Partner',
    ])
    expect(document.querySelector('[data-level]')?.closest('ol')).not.toBeNull()
  })

  it('shows only what a level adds after "Adds:", and keeps the whole sentence for screen readers', () => {
    draw()
    const statewide = document.querySelector<HTMLElement>('[data-level="statewide"]')!
    expect(statewide.textContent).toContain('Adds: a featured acknowledgment at the supported event.')
    expect(within(statewide).getByText('Regional Partner recognition plus a featured acknowledgment at the supported event.').className).toContain('sr-only')
    const grandmaster = document.querySelector<HTMLElement>('[data-level="grandmaster"]')!
    expect(grandmaster.textContent).toContain('Adds: presenting sponsor of a signature LCA event of the year, your banner at LCA events all year, and a monthly sponsor spotlight on LCA social media.')
    expect(within(grandmaster).getByText(/^Everything in Champion Partner, plus presenting sponsor/).className).toContain('sr-only')
  })

  it('shows the Community Partner line as it stands, with no "Adds:"', () => {
    draw()
    const community = document.querySelector<HTMLElement>('[data-level="community"]')!
    expect(community.textContent).toContain('Your name listed in a sponsor thank you after the supported event.')
    expect(community.textContent).not.toContain('Adds:')
  })

  it('keeps the High School Chess Package text whole and tags it', () => {
    draw()
    const hs = document.querySelector<HTMLElement>('[data-level="highSchool"]')!
    expect(hs.textContent).not.toContain('Adds:')
    expect(hs.textContent).toContain('Equips one high school club with 10 tournament sets with carrying cases, 10 digital clocks, 10 scorebooks, a demonstration board, and 10 LCA scholastic memberships and 10 US Chess youth memberships.')
    expect(hs.textContent).toContain('an annual impact report.')
    expect(within(hs).getByText('Equips one school club')).toBeTruthy()
    expect(screen.getAllByText('Equips one school club')).toHaveLength(1)
  })

  it('draws the band with Contact LCA, and the package link only when an address is set', () => {
    draw()
    const band = document.querySelector<HTMLElement>('[data-slot="sponsor-band"]')!
    expect(within(band).getByText('Talk to us about sponsoring')).toBeTruthy()
    expect(within(band).getByRole('link', { name: 'Contact LCA' }).getAttribute('href')).toBe('/contact?subject=sponsorship')
    expect(within(band).queryByRole('link', { name: /Package/ })).toBeNull()
    cleanup()
    held.pdf = 'https://example.org/package.pdf'
    draw()
    const link = within(document.querySelector<HTMLElement>('[data-slot="sponsor-band"]')!).getByRole('link', { name: /^Package \(PDF\)/ })
    expect(link.getAttribute('href')).toBe('https://example.org/package.pdf')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('draws the phone bar with the lowest price and the button, standing on the dock and gone from 768 pixels up', () => {
    draw()
    const bar = document.querySelector<HTMLElement>('[data-slot="sponsor-bar"]')!
    expect(bar.textContent).toContain('From $250 · seven levels')
    expect(within(bar).getByRole('link', { name: 'Contact LCA' }).getAttribute('href')).toBe('/contact?subject=sponsorship')
    expect(bar.className).toContain('bottom-[var(--bottom-chrome-h,0px)]')
    expect(bar.className).toContain('md:hidden')
  })

  it('keeps the page\'s other parts: the support list, the recognition note, in kind gifts and Talk with us', () => {
    draw()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Chess is for everyone', 'Where your support goes', 'Choose your level', 'In kind gifts are welcome', 'Talk with us',
    ])
    expect(screen.getByText(/Final benefits are confirmed with each partner\./)).toBeTruthy()
  })

  it('writes no dash inside a sentence of its own and no mention of tax status', () => {
    draw()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/[—–]/)
    expect(text.toLowerCase()).not.toMatch(/tax|receipt|non-?profit/)
  })

  it('draws today\'s grid of boxes, with no band and no bar, while the switch is off', () => {
    held.ladder = false
    draw()
    expect(rows().map((li) => li.getAttribute('data-level'))).toEqual(['grandmaster', 'champion', 'statewide', 'highSchool', 'regional', 'event', 'community'])
    expect(document.querySelector('[data-slot="sponsor-band"]')).toBeNull()
    expect(document.querySelector('[data-slot="sponsor-bar"]')).toBeNull()
    expect(document.body.textContent).not.toContain('Adds:')
  })
})
