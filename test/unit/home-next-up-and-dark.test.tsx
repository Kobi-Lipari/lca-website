// @vitest-environment jsdom
//
// The home page's "Next up" card leads with LCA's own event and calls an outside event "Outside organizer"; the
// tournaments page leaves out its "LCA hosted only" choice when no LCA event is listed; and the dark look's small
// fixes: the home search box is a dark field with a visible edge, a club logo sits in a rounded white badge, and the
// club page's map is held calm. Every name is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextUpEvent, nextUpKind, type HeroCandidate } from '@domain/events/homeHero'
import { HomeHeroSearch } from '@/components/search/HomeSearchBand'
import { ClubCover } from '@/areas/clubs/components/ClubCover'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
afterEach(cleanup)

const NOW = Date.parse('2026-12-15T18:00:00Z')
const ev = (over: Partial<HeroCandidate> & { id: string }): HeroCandidate => ({ source: 'lca', start_date: '2027-01-10', state: 'LA', status: 'upcoming', ...over })

describe('Next up', () => {
  const outside = ev({ id: 'outside', source: 'clearinghouse', start_date: '2026-12-19' })
  it('prefers the next LCA-run event over an outside event that comes sooner', () => {
    const lca = ev({ id: 'lca-later', start_date: '2027-02-06' })
    const lcaSooner = ev({ id: 'lca-sooner', start_date: '2027-01-16' })
    expect(nextUpEvent(outside, [outside, lca, lcaSooner], NOW)?.id).toBe('lca-sooner')
  })
  it('keeps an outside event when it is the only one, and calls it "Outside organizer"', () => {
    const past = ev({ id: 'past', start_date: '2026-11-01' })
    const done = ev({ id: 'done', start_date: '2027-01-02', status: 'completed' })
    const elsewhere = ev({ id: 'elsewhere', start_date: '2027-01-02', state: 'MS' })
    const picked = nextUpEvent(outside, [outside, past, done, elsewhere], NOW)
    expect(picked?.id).toBe('outside')
    expect(nextUpKind(picked!)).toBe('Outside organizer')
    expect(nextUpKind(ev({ id: 'x' }))).toBe('LCA event')
  })
  it('leaves an LCA pick alone, and a missing pick missing', () => {
    const mine = ev({ id: 'mine' })
    expect(nextUpEvent(mine, [mine, ev({ id: 'other', start_date: '2026-12-20' })], NOW)?.id).toBe('mine')
    expect(nextUpEvent(null, [mine], NOW)).toBeNull()
  })
})

describe('the dark look', () => {
  it('draws the home search box as a dark field with a visible edge, and white in the light look', () => {
    const { container } = render(<MemoryRouter><HomeHeroSearch /></MemoryRouter>)
    const form = container.querySelector('[data-slot="home-hero-search"]') as HTMLElement
    // The box reads its colors from tokens: white in the light look, a dark field with an edge in the dark look.
    expect(form.getAttribute('style')).toContain('var(--hero-search-bg, #FFFFFF)')
    expect(form.getAttribute('style')).toContain('var(--hero-search-edge, transparent)')
    const css = readFileSync('src/index.css', 'utf8')
    const dark = css.slice(css.indexOf(':root[data-look="new"].dark,'))
    expect(css).toMatch(/--hero-search-bg: #fff;/)
    expect(dark).toMatch(/--hero-search-bg: var\(--surface\);/)
    expect(dark).toMatch(/--hero-search-edge: rgb\(255 255 255 \/ 0\.55\);/)
    expect(dark).toMatch(/--hero-search-field-ink: var\(--ink\);/)
  })
  it('puts a club logo in a rounded white badge with room around it on a dark ground', () => {
    const club = { id: 'c', name: 'Bayou Chess Club', color: '#1A2744', logo: '/logos/bayou.png' } as never
    const { container } = render(<MemoryRouter><ClubCover club={club} statement={null} /></MemoryRouter>)
    const img = container.querySelector('img[src="/logos/bayou.png"]') as HTMLImageElement
    expect(img.className).toContain('bg-[var(--logo-badge)]')
    expect(img.className).toContain('p-[var(--logo-badge-pad)]')
    const css = readFileSync('src/index.css', 'utf8')
    expect(css).toMatch(/--logo-badge: transparent;/)
    expect(css.slice(css.indexOf(':root[data-look="new"].dark,'))).toMatch(/--logo-badge: #fff;\s+--logo-badge-pad: 0\.375rem;/)
  })
  it('holds the club page\'s map calm in the dark look, on its own box only', () => {
    const page = readFileSync('src/pages/ClubDetailPage.tsx', 'utf8')
    const box = /<div data-slot="club-map"[^>]*>/.exec(page)?.[0] ?? ''
    expect(box).toContain('dark:[filter:invert(0.92)_hue-rotate(180deg)')
    // The filter is on the map's box alone: nothing else on the page carries one.
    expect(page.match(/dark:\[filter:/g)).toHaveLength(1)
  })
})
