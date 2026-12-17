// @vitest-environment jsdom
//
// The three wide layouts of the trust line (heroLook, compared with ?trust=): split, picker and centered, from 1024
// pixels only. Under 1024 and with no layout named the line is as it always was. Every name is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { TrustLine } from '@/components/home/TrustLine'
import { TRUST_SIDE_WORDS } from '@/components/home/heroLook'
import { navEntry } from '@/lib/nav'

const FIG = { champions: 88, clubs: 27 }
const EVENT = {
  id: 'open', name: 'Fixture Memorial Open', start_date: '2027-01-16', end_date: '2027-01-18', organizer: null, city: 'New Orleans', state: 'LA', venue: null,
  rating_system: null, eligibility: null, contact: null, link: 'https://example.org/x', is_lca: 0, source: 'clearinghouse', sections: [],
} as UnifiedTournament
const draw = (width: number, variant?: 'split' | 'picker' | 'centered', event: UnifiedTournament | null = EVENT) =>
  render(
    <MemoryRouter>
      <TrustLine figures={FIG} width={width} variant={variant} event={event} />
    </MemoryRouter>,
  ).container.innerHTML

afterEach(cleanup)

describe('the trust line layouts', () => {
  it('is as it was with no layout named, on a phone and under 1024 even with one, and for split with no event', () => {
    const plain = draw(1280)
    cleanup()
    expect(draw(1280, undefined)).toBe(plain)
    for (const v of ['split', 'picker', 'centered'] as const) {
      cleanup()
      expect(draw(390, v)).toBe(draw(390))
      cleanup()
      expect(draw(820, v)).toBe(draw(820))
    }
    cleanup()
    expect(draw(1280, 'split', null)).toBe(plain)
  })

  it('split keeps the figures on the left and puts the next event on the right with its Register link', () => {
    draw(1280, 'split')
    const chip = document.querySelector('[data-slot="trust-next-event"]')!
    expect(chip.textContent).toContain(TRUST_SIDE_WORDS.next)
    expect(chip.textContent).toContain('Jan 16–18')
    expect(chip.textContent).toContain('Fixture Memorial Open')
    const link = screen.getByRole('link', { name: /Register/ })
    expect(link.getAttribute('href')).toBe('https://example.org/x')
    expect(link.className).toContain('min-h-11')
    expect(screen.getByRole('list', { name: 'The LCA at a glance' })).toBeTruthy()
  })

  it('picker links to the clubs page as one 44 pixel target and adds no event', () => {
    draw(1280, 'picker')
    const link = screen.getByRole('link', { name: TRUST_SIDE_WORDS.find })
    expect(link.getAttribute('href')).toBe(navEntry('clubs').href)
    expect(link.className).toContain('min-h-11')
    expect(document.querySelector('[data-slot="trust-next-event"]')).toBeNull()
  })

  it('centered caps the line at 960 pixels, centers it and adds nothing', () => {
    const html = draw(1280, 'centered')
    expect(html).toContain('max-w-[960px]')
    expect(html).toContain('justify-center')
    expect(html).not.toContain('ml-auto')
    expect(document.querySelector('[data-slot="trust-next-event"]')).toBeNull()
    expect(document.querySelector('[data-slot="trust-club-picker"]')).toBeNull()
  })
})
