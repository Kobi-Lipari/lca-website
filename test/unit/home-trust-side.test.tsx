// @vitest-environment jsdom
//
// The trust strip's right half (heroLook, from 1024 pixels), drawn from the rule's choice. Under 1024 pixels, with no
// side given, and for a member with nothing to say, the strip is as it always was. Every name is made up.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

const results = vi.hoisted(() => ({ list: [] as unknown[], calls: 0, fail: false }))
vi.mock('@/areas/events/api', () => ({
  getChampions: () => Promise.resolve({ champions: [], upcoming: [] }),
  getResults: () => { results.calls += 1; return results.fail ? Promise.reject(new Error('down')) : Promise.resolve({ events: results.list, years: [], year: null }) },
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const { TrustLine } = await import('@/components/home/TrustLine')
const { TRUST_SIDE_WORDS } = await import('@/components/home/heroLook')
const { navEntry } = await import('@/lib/nav')

const NOW = Date.parse('2026-12-11T18:00:00Z')
const FIG = { champions: 88, clubs: 27 }
const made = (id: string, start: string, over: Partial<UnifiedTournament> = {}): UnifiedTournament => ({
  id, name: `Event ${id}`, start_date: start, end_date: null, organizer: null, city: 'New Orleans', state: 'LA', venue: null, rating_system: null,
  eligibility: null, contact: null, link: null, is_lca: 1, source: 'lca', sections: [], ...over,
})
const FEATURED = made('f', '2026-12-13')
const draw = (width: number, side?: { events: UnifiedTournament[]; featured: UnifiedTournament | null; force?: 1 | 2 | 3 | 4 }) =>
  render(
    <MemoryRouter>
      <TrustLine figures={FIG} width={width} side={side ? { ...side, now: NOW } : undefined} />
    </MemoryRouter>,
  ).container.innerHTML

afterEach(() => { cleanup(); results.list = []; results.calls = 0; results.fail = false })

describe('the trust strip right half', () => {
  it('is as it was under 1024 pixels and with no side given', () => {
    const plain = draw(1280)
    cleanup()
    const side = { events: [FEATURED, made('a', '2026-12-14')], featured: FEATURED }
    expect(draw(820, side)).toBe(draw(820))
    cleanup()
    expect(draw(390, side)).toBe(draw(390))
    expect(plain).not.toContain('data-slot="trust-')
  })

  it('rule 1 says the count with a link to the calendar', () => {
    const events = Array.from({ length: 11 }, (_, i) => made(`m${i}`, '2026-12-20'))
    draw(1280, { events, featured: FEATURED })
    const month = document.querySelector('[data-slot="trust-month"]')!
    expect(month.textContent).toContain(`11 ${TRUST_SIDE_WORDS.monthEvents}`)
    expect(screen.getByRole('link', { name: TRUST_SIDE_WORDS.calendar }).getAttribute('href')).toBe(navEntry('tournaments').href)
    expect(results.calls).toBe(0)
  })

  it('rule 2 names the latest results and links to the event, from the results index', async () => {
    results.list = [{ id: 'done1', name: 'Fixture Winter Open', date: '2026-12-05', end_date: '2026-12-06', location: 'x', is_state_championship: 0, winners: [], winners_line: '' }]
    draw(1280, { events: [FEATURED], featured: FEATURED })
    await waitFor(() => expect(document.querySelector('[data-slot="trust-results"]')).not.toBeNull())
    const link = screen.getByRole('link', { name: /Fixture Winter Open/ })
    expect(link.getAttribute('href')).toBe('/tournaments/done1')
    expect(document.querySelector('[data-slot="trust-results"]')!.textContent).toContain(`${TRUST_SIDE_WORDS.latest}Fixture Winter Open, Dec 5–6`)
    expect(link.className).toContain('min-h-11')
  })

  it('rule 2 falls to the next rule when the results cannot be read', async () => {
    results.fail = true
    draw(1280, { events: [FEATURED, made('a', '2026-12-14')], featured: FEATURED })
    await waitFor(() => expect(results.calls).toBe(1))
    expect(document.querySelector('[data-slot="trust-soon"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="trust-results"]')).toBeNull()
  })

  it('rule 3 lists the others and skips the featured one, each row a 44 pixel link', () => {
    draw(1280, { events: [FEATURED, made('a', '2026-12-14', { name: 'Fixture Blitz' }), made('p', '2026-12-18', { name: 'Fixture Classic', is_lca: 0, source: 'clearinghouse', link: 'https://example.org/c' })], featured: FEATURED })
    const soon = document.querySelector('[data-slot="trust-soon"]')!
    expect(soon.textContent).toContain(TRUST_SIDE_WORDS.soon)
    expect(soon.textContent).toContain('Fixture Blitz')
    expect(soon.textContent).toContain('Fixture Classic')
    expect(soon.textContent).not.toContain('Event f')
    const links = soon.querySelectorAll('a')
    expect(links).toHaveLength(2)
    expect(links[0].getAttribute('href')).toBe('/tournaments/a')
    expect(links[1].getAttribute('href')).toBe('https://example.org/c')
    for (const a of links) expect(a.className).toContain('min-h-11')
  })

  it('rule 4 says the Join line and links to the header\'s Join destination', () => {
    draw(1280, { events: [FEATURED], featured: FEATURED })
    const join = document.querySelector('[data-slot="trust-join"]')!
    expect(join.textContent).toContain(TRUST_SIDE_WORDS.join)
    expect(join.textContent).not.toMatch(/USCF/)
    const link = screen.getByRole('link', { name: navEntry('joinLca').label })
    expect(link.getAttribute('href')).toBe(navEntry('joinLca').href)
    expect(link.className).toContain('min-h-11')
  })

  it('a forced rule shows its stand-in content', () => {
    for (const rule of [1, 2, 3, 4] as const) {
      draw(1280, { events: [FEATURED], featured: FEATURED, force: rule })
      expect(document.querySelector(`[data-slot="${['', 'trust-month', 'trust-results', 'trust-soon', 'trust-join'][rule]}"]`)).not.toBeNull()
      cleanup()
    }
  })
})
