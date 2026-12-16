// @vitest-environment jsdom
//
// The home page's "Next up" panel with sponsors (sponsors): the rotation's timing on fake timers, reduced motion,
// the holds (pointer, keyboard focus, Pause, a card picked by hand), zero, one and many sponsors, the labelled
// carousel region and its live setting, only the showing card in the tab order, and the sponsor link's attributes.
// Every name and address is made up.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { selectHomeHero } from '@domain/events/homeHero'
import type { PublicSponsors } from '@domain/settings/sponsors'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/events/api', () => ({ getChampions: () => Promise.resolve({ champions: [], upcoming: [] }) }))
vi.mock('@/areas/clubs/api', () => ({ getClubs: () => Promise.resolve([]) }))
const { HomeTopV2 } = await import('@/components/home/HomeHero')
const { orderSponsors } = await import('@/components/home/orderSponsors')

const NOW = Date.parse('2026-12-11T18:00:00Z')
const EVENT: UnifiedTournament = {
  id: 'open', name: 'Fixture Memorial Open', start_date: '2027-01-16', end_date: '2027-01-18', organizer: null, city: 'New Orleans', state: 'LA', venue: null,
  rating_system: null, eligibility: null, contact: null, link: 'https://example.org/x', is_lca: 0, source: 'clearinghouse', sections: [],
}

const sponsor = (n: number, over: Partial<PublicSponsors['items'][number]> = {}) => ({
  name: `Sample Sponsor ${n}`, link: `https://example.org/s${n}`, logo: `https://example.org/s${n}.png`, message: `A line from sponsor ${n}.`, label: 'Sponsor', ...over,
})
const answer = (count: number, over: Partial<PublicSponsors> = {}): PublicSponsors => ({ eventSeconds: 10, sponsorSeconds: 6, randomOrder: false, items: Array.from({ length: count }, (_, i) => sponsor(i + 1)), ...over })

function reducedMotion(on: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

/** jsdom has no :focus-visible; this says whether the browser would call a focus one from the keyboard. */
function keyboardFocus(on: boolean) {
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
    return selector === ':focus-visible' ? on : matches.call(this, selector)
  })
}

function draw(sponsors: PublicSponsors | null | undefined, random?: () => number) {
  const events = [EVENT]
  const pick = selectHomeHero(events, NOW)
  return render(
    <MemoryRouter>
      <HomeTopV2 pick={pick} events={events} now={NOW} sponsors={sponsors} sponsorRandom={random} />
    </MemoryRouter>,
  )
}

/** The card showing now: 'event' or the sponsor's name. */
function showing(): string {
  const card = document.querySelector<HTMLElement>('[data-slot="panel-cards"] [data-showing="true"]')!
  return card.getAttribute('data-card') === 'event' ? 'event' : within(card).getByText(/^Sample Sponsor \d$/).textContent!
}
const advance = (seconds: number) => act(() => { vi.advanceTimersByTime(seconds * 1000) })

beforeEach(() => {
  vi.useFakeTimers()
  reducedMotion(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  vi.useRealTimers()
})

describe('with no sponsor', () => {
  it.each([[null], [undefined], [answer(0)]])('is exactly the panel as it was: no region, no controls, no timer (%j)', (given) => {
    draw(given)
    expect(screen.queryByRole('region', { name: 'Next event and sponsors' })).toBeNull()
    expect(screen.queryByRole('button', { name: /pause|play/i })).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(document.querySelector('[data-slot="glass-panel"]')!.hasAttribute('aria-roledescription')).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    expect(screen.getByRole('heading', { level: 2, name: 'Fixture Memorial Open' })).toBeTruthy()
  })
})

describe('the timing', () => {
  it('with one sponsor goes event 10 seconds, sponsor 6 seconds, event again', () => {
    draw(answer(1))
    expect(showing()).toBe('event')
    advance(9.9)
    expect(showing()).toBe('event')
    advance(0.2)
    expect(showing()).toBe('Sample Sponsor 1')
    advance(5.7)
    expect(showing()).toBe('Sample Sponsor 1')
    advance(0.3)
    expect(showing()).toBe('event')
    advance(10)
    expect(showing()).toBe('Sample Sponsor 1')
  })

  it('with three sponsors visits each for 6 seconds and comes back to the event', () => {
    draw(answer(3))
    const seen: string[] = [showing()]
    advance(10)
    seen.push(showing())
    for (let i = 0; i < 3; i++) { advance(6); seen.push(showing()) }
    expect(seen).toEqual(['event', 'Sample Sponsor 1', 'Sample Sponsor 2', 'Sample Sponsor 3', 'event'])
  })

  it("uses the admin's seconds", () => {
    draw(answer(1, { eventSeconds: 15, sponsorSeconds: 4 }))
    advance(14.9)
    expect(showing()).toBe('event')
    advance(0.2)
    expect(showing()).toBe('Sample Sponsor 1')
    advance(4)
    expect(showing()).toBe('event')
  })

  it('fades only: the cards change opacity and visibility, and nothing else', () => {
    draw(answer(1))
    const cards = [...document.querySelectorAll<HTMLElement>('[data-slot="panel-cards"] > div')]
    expect(cards).toHaveLength(2)
    for (const card of cards) {
      expect(card.style.transition).toMatch(/opacity 250ms/)
      expect(card.style.transition).not.toMatch(/transform|width|height|margin/)
    }
  })
})

describe('the holds', () => {
  it('stops while the pointer is over the panel and goes on when it leaves', () => {
    draw(answer(1))
    const panel = screen.getByRole('region', { name: 'Next event and sponsors' })
    fireEvent.mouseEnter(panel)
    advance(60)
    expect(showing()).toBe('event')
    fireEvent.mouseLeave(panel)
    advance(10.1)
    expect(showing()).toBe('Sample Sponsor 1')
  })

  it('stops while anything inside has keyboard focus and goes on when focus leaves', () => {
    keyboardFocus(true)
    draw(answer(1))
    const pause = screen.getByRole('button', { name: 'Pause' })
    act(() => pause.focus())
    advance(60)
    expect(showing()).toBe('event')
    act(() => pause.blur())
    advance(10.1)
    expect(showing()).toBe('Sample Sponsor 1')
  })

  it('stops after Pause, says Play, and goes on after Play', () => {
    draw(answer(1))
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    advance(60)
    expect(showing()).toBe('event')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    advance(10.1)
    expect(showing()).toBe('Sample Sponsor 1')
  })

  it('stops for good after a card is picked by hand, until Play', () => {
    draw(answer(2))
    fireEvent.click(screen.getByRole('tab', { name: /^3 of 3/ }))
    expect(showing()).toBe('Sample Sponsor 2')
    advance(120)
    expect(showing()).toBe('Sample Sponsor 2')
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    advance(6.1)
    expect(showing()).toBe('event')
  })
})

describe('a click that happens to focus a control', () => {
  it('does not hold the rotation: only keyboard focus does', () => {
    keyboardFocus(false)
    draw(answer(1))
    act(() => screen.getByRole('button', { name: 'Pause' }).focus())
    advance(10.1)
    expect(showing()).toBe('Sample Sponsor 1')
  })
})

describe('reduced motion', () => {
  beforeEach(() => reducedMotion(true))

  it('opens on a sponsor, never rotates, has no timer and no Pause or Play, and keeps the tabs', () => {
    draw(answer(2), () => 0)
    advance(120)
    expect(vi.getTimerCount()).toBe(0)
    expect(showing()).toBe('Sample Sponsor 1')
    expect(screen.queryByRole('button', { name: /pause|play/i })).toBeNull()
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    expect(document.querySelector('[data-slot="sponsor-thanks"]')).toBeNull()
    expect(screen.queryByText(/with thanks to/i)).toBeNull()
  })

  it('picks the sponsor from the random source, once: 0 the first, just under 1 the last', () => {
    draw(answer(3), () => 0)
    expect(showing()).toBe('Sample Sponsor 1')
    cleanup()
    draw(answer(3), () => 0.5)
    expect(showing()).toBe('Sample Sponsor 2')
    cleanup()
    draw(answer(3), () => 0.999999)
    expect(showing()).toBe('Sample Sponsor 3')
    cleanup()
    draw(answer(3), () => 1) // a source that breaks its range still lands on a sponsor
    expect(showing()).toBe('Sample Sponsor 3')
  })

  it('keeps the pick when the panel draws again, asking the source once', () => {
    const random = vi.fn(() => 0.5)
    const view = draw(answer(3), random)
    const first = showing()
    const again = () => view.rerender(
      <MemoryRouter>
        <HomeTopV2 pick={selectHomeHero([EVENT], NOW)} events={[EVENT]} now={NOW} sponsors={answer(3)} sponsorRandom={random} />
      </MemoryRouter>,
    )
    again()
    again()
    expect(showing()).toBe(first)
    expect(random).toHaveBeenCalledTimes(1)
  })

  it('lets the visitor choose the event card by hand, and nothing moves on after that', () => {
    draw(answer(2), () => 0)
    fireEvent.click(screen.getByRole('tab', { name: /^1 of 3/ }))
    expect(showing()).toBe('event')
    expect(screen.getByRole('heading', { level: 2, name: 'Fixture Memorial Open' })).toBeTruthy()
    advance(120)
    expect(showing()).toBe('event')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('shows the sponsor card with its link attributes', () => {
    draw(answer(1), () => 0)
    const link = screen.getByRole('link', { name: 'Visit Sample Sponsor 1 (opens in a new tab)' })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('sponsored noopener noreferrer')
  })

  it('is the event card alone with no sponsor: no region, no tabs', () => {
    draw(null)
    expect(screen.queryByRole('region', { name: 'Next event and sponsors' })).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Fixture Memorial Open' })).toBeTruthy()
  })

  it('does not pick a sponsor to open on when motion is allowed: the event comes first', () => {
    reducedMotion(false)
    const random = vi.fn(() => 0.9)
    draw(answer(3), random)
    expect(showing()).toBe('event')
    expect(random).not.toHaveBeenCalled()
  })
})

describe('the region, the live setting and the tab order', () => {
  it('is a labelled carousel region whose slides are named "n of total"', () => {
    draw(answer(2))
    const region = screen.getByRole('region', { name: 'Next event and sponsors' })
    expect(region.getAttribute('aria-roledescription')).toBe('carousel')
    const slides = [...region.querySelectorAll('[aria-roledescription="slide"]')]
    expect(slides.map((s) => s.getAttribute('aria-label'))).toEqual(['1 of 3: the next event', '2 of 3: sponsor Sample Sponsor 1', '3 of 3: sponsor Sample Sponsor 2'])
  })

  it('is aria-live off while rotating, and polite when paused, picked, or held', () => {
    draw(answer(1))
    const live = () => document.querySelector('[data-slot="panel-cards"]')!.getAttribute('aria-live')
    const panel = screen.getByRole('region', { name: 'Next event and sponsors' })
    expect(live()).toBe('off')
    fireEvent.mouseEnter(panel)
    expect(live()).toBe('polite')
    fireEvent.mouseLeave(panel)
    expect(live()).toBe('off')
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(live()).toBe('polite')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(live()).toBe('off')
    fireEvent.click(screen.getByRole('tab', { name: /^2 of 2/ }))
    expect(live()).toBe('polite')
  })

  it('keeps only the showing card in the tab order and out of the reading order', () => {
    draw(answer(1))
    const hidden = () => [...document.querySelectorAll<HTMLElement>('[data-slot="panel-cards"] > div')].filter((c) => c.getAttribute('data-showing') === 'false')
    expect(hidden()).toHaveLength(1)
    expect(hidden()[0].hasAttribute('inert')).toBe(true)
    expect(hidden()[0].getAttribute('aria-hidden')).toBe('true')
    expect(hidden()[0].style.visibility).toBe('hidden')
    // The sponsor link is in the hidden card now, and reachable by name only once its card shows.
    expect(screen.queryByRole('link', { name: /Visit Sample Sponsor 1/ })).toBeNull()
    advance(10.1)
    expect(screen.getByRole('link', { name: 'Visit Sample Sponsor 1 (opens in a new tab)' })).toBeTruthy()
    expect(hidden()[0].querySelector('h2')).not.toBeNull() // the event card is the one hidden now
    expect(screen.queryByRole('heading', { level: 2, name: 'Fixture Memorial Open' })).toBeNull()
  })

  it('has one tab for each card, the showing one the only tab stop, and arrow keys pick a card', () => {
    draw(answer(2))
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' })
    expect(showing()).toBe('Sample Sponsor 1')
    fireEvent.keyDown(screen.getAllByRole('tab')[1], { key: 'End' })
    expect(showing()).toBe('Sample Sponsor 2')
    fireEvent.keyDown(screen.getAllByRole('tab')[2], { key: 'Home' })
    expect(showing()).toBe('event')
    advance(120)
    expect(showing()).toBe('event')
  })
})

describe('the sponsor card is one link target with a capped logo tile', () => {
  it('has one link, stretched over the whole card, named "Visit <name> (opens in a new tab)"', () => {
    draw(answer(1))
    advance(10.1)
    const card = document.querySelector<HTMLElement>('[data-slot="sponsor-card"]')!
    const links = within(card).getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0].className).toContain('after:absolute')
    expect(links[0].className).toContain('after:inset-0')
    expect(card.className).toContain('relative')
    expect(links[0].textContent).toBe('Visit Sample Sponsor 1 (opens in a new tab)')
    expect(card.textContent).not.toMatch(/visit the sponsor/i)
  })

  it('draws the tile at a fixed height with a minimum width, and caps the logo so the tile never becomes a strip', () => {
    draw(answer(1))
    advance(10.1)
    const tile = document.querySelector<HTMLElement>('[data-slot="sponsor-logo"]')!
    expect(tile.className).toContain('h-[132px]')
    expect(tile.className).toContain('min-w-[132px]')
    expect(tile.className).not.toMatch(/\bw-full\b|\bflex-1\b/)
    const img = tile.querySelector('img')!
    // The logo is contained, never stretched: its own shape, up to 180 px wide on a phone and 240 from 640, and 92 tall.
    for (const cls of ['object-contain', 'w-auto', 'h-auto', 'max-h-[92px]', 'max-w-[180px]', 'min-[640px]:max-w-[240px]']) expect(img.className, cls).toContain(cls)
    // With the tile's 20 px of padding either side, the widest tile is 220 px on a phone and 280 px from 640.
    expect(tile.className).toContain('p-5')
  })
})

describe('the sponsor card', () => {
  it('says plainly it is a sponsor, in the admin\'s label', () => {
    draw(answer(1, { items: [sponsor(1, { label: 'Official sponsor' })] }))
    advance(10.1)
    expect(document.querySelector('[data-slot="sponsor-label"]')!.textContent).toBe('Official sponsor')
  })

  it('shows the logo on a white tile, the name, the message and a link button with the right attributes', () => {
    draw(answer(1))
    advance(10.1)
    const card = document.querySelector<HTMLElement>('[data-slot="sponsor-card"]')!
    expect(card.querySelector<HTMLElement>('[data-slot="sponsor-logo"]')!.style.background).toBe('rgb(255, 255, 255)')
    expect(card.querySelector('img')!.getAttribute('src')).toBe('https://example.org/s1.png')
    expect(within(card).getByText('Sample Sponsor 1')).toBeTruthy()
    expect(within(card).getByText('A line from sponsor 1.')).toBeTruthy()
    const link = within(card).getByRole('link', { name: 'Visit Sample Sponsor 1 (opens in a new tab)' })
    expect(link.getAttribute('href')).toBe('https://example.org/s1')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('sponsored noopener noreferrer')
    expect(link.className).toContain('min-h-11')
  })

  it('leaves the message out when there is none', () => {
    draw(answer(1, { items: [sponsor(1, { message: '' })] }))
    expect(document.querySelectorAll('[data-slot="sponsor-card"] p')).toHaveLength(2) // the label and the name
  })

  it('has a Pause button and tabs that are 44 pixels by their own classes', () => {
    draw(answer(1))
    expect(screen.getByRole('button', { name: 'Pause' }).className).toContain('min-h-11')
    for (const tab of screen.getAllByRole('tab')) expect(tab.className).toContain('size-11')
  })
})

/** The sponsors' names in the order the tabs list them: after the event's tab. */
const tabOrder = () => screen.getAllByRole('tab').slice(1).map((t) => /sponsor (Sample Sponsor \d)/.exec(t.getAttribute('aria-label') ?? '')?.[1])

/** A source that gives these numbers in turn, then keeps giving the last. */
const sequence = (...values: number[]) => {
  let i = 0
  return () => values[Math.min(i++, values.length - 1)]
}

describe('random order', () => {
  it('off: the ranked order, as the server sent it, and the random source is never asked', () => {
    const random = vi.fn(() => 0)
    draw(answer(4, { randomOrder: false }), random)
    expect(tabOrder()).toEqual(['Sample Sponsor 1', 'Sample Sponsor 2', 'Sample Sponsor 3', 'Sample Sponsor 4'])
    expect(random).not.toHaveBeenCalled()
  })

  it('on: every sponsor is there once, in the order the injected source gives (0 each time turns [1 2 3 4] into [2 3 4 1])', () => {
    draw(answer(4, { randomOrder: true }), () => 0)
    expect(tabOrder()).toEqual(['Sample Sponsor 2', 'Sample Sponsor 3', 'Sample Sponsor 4', 'Sample Sponsor 1'])
    expect([...tabOrder()].sort()).toEqual(['Sample Sponsor 1', 'Sample Sponsor 2', 'Sample Sponsor 3', 'Sample Sponsor 4'])
  })

  it('on: the same source gives the same order, and a different source can give another', () => {
    draw(answer(5, { randomOrder: true }), sequence(0.9, 0.1, 0.5, 0.3))
    const first = tabOrder()
    cleanup()
    draw(answer(5, { randomOrder: true }), sequence(0.9, 0.1, 0.5, 0.3))
    expect(tabOrder()).toEqual(first)
    cleanup()
    draw(answer(5, { randomOrder: true }), sequence(0, 0, 0, 0))
    expect(tabOrder()).not.toEqual(first)
  })

  it('on: shows the sponsors in the shuffled order as the cards take turns, each getting its turn once, event first', () => {
    draw(answer(3, { randomOrder: true }), () => 0)
    const order = tabOrder()
    expect(showing()).toBe('event')
    advance(10.1)
    const seen: string[] = []
    for (let i = 0; i < 3; i++) { seen.push(showing()); advance(6) }
    expect(seen).toEqual(order.map((n) => n!))
    expect(showing()).toBe('event')
  })

  it('on: draws again without shuffling again, whatever copy of the answer the page hands in, and the timer never shuffles', () => {
    const random = vi.fn(sequence(0.7, 0.2, 0.4))
    const view = draw(answer(4, { randomOrder: true }), random)
    const first = tabOrder()
    const calls = random.mock.calls.length
    for (let i = 0; i < 3; i++) {
      view.rerender(
        <MemoryRouter>
          <HomeTopV2 pick={selectHomeHero([EVENT], NOW)} events={[EVENT]} now={NOW} sponsors={answer(4, { randomOrder: true })} sponsorRandom={random} />
        </MemoryRouter>,
      )
    }
    advance(60)
    expect(tabOrder()).toEqual(first)
    expect(random.mock.calls.length).toBe(calls)
  })

  it('on with less motion: opens on one sponsor of the shuffled list, still, with no timer', () => {
    reducedMotion(true)
    draw(answer(3, { randomOrder: true }), sequence(0, 0, 0))
    const order = tabOrder()
    expect(order).toHaveLength(3)
    expect(order).toEqual(['Sample Sponsor 2', 'Sample Sponsor 3', 'Sample Sponsor 1'])
    // The still pick draws from the shuffled list: the source's next number (0) is its first card.
    expect(showing()).toBe(order[0])
    advance(120)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the labelled region, the slide names and the live setting as they were', () => {
    draw(answer(2, { randomOrder: true }), () => 0.5)
    const region = screen.getByRole('region', { name: 'Next event and sponsors' })
    expect(region.getAttribute('aria-roledescription')).toBe('carousel')
    expect([...region.querySelectorAll('[aria-roledescription="slide"]')].map((s) => s.getAttribute('aria-label')?.slice(0, 7))).toEqual(['1 of 3:', '2 of 3:', '3 of 3:'])
    expect(document.querySelector('[data-slot="panel-cards"]')!.getAttribute('aria-live')).toBe('off')
  })
})

describe('orderSponsors', () => {
  const list = ['a', 'b', 'c', 'd', 'e']
  it('off: a copy in the given order', () => {
    const out = orderSponsors(list, false, () => 0.3)
    expect(out).toEqual(list)
    expect(out).not.toBe(list)
  })
  it('on: a permutation, with each sponsor once, for any source, including its edges', () => {
    for (const r of [() => 0, () => 0.999999, () => 1, () => 0.5, sequence(0.1, 0.9, 0.4, 0.6)]) expect([...orderSponsors(list, true, r)].sort()).toEqual(list)
  })
  it('on: deterministic from the source, and the input is never changed', () => {
    const copy = [...list]
    expect(orderSponsors(copy, true, () => 0)).toEqual(['b', 'c', 'd', 'e', 'a'])
    expect(copy).toEqual(list)
    expect(orderSponsors(list, true, sequence(0.5, 0.5, 0.5, 0.5))).toEqual(orderSponsors(list, true, sequence(0.5, 0.5, 0.5, 0.5)))
  })
  it('on: one sponsor, or none, asks the source for nothing', () => {
    const random = vi.fn(() => 0.5)
    expect(orderSponsors(['x'], true, random)).toEqual(['x'])
    expect(orderSponsors([], true, random)).toEqual([])
    expect(random).not.toHaveBeenCalled()
  })
  it('on: over many draws every position is reached by every sponsor (no sponsor stuck in one place)', () => {
    let seed = 7
    const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
    const seen = list.map(() => new Set<string>())
    for (let i = 0; i < 400; i++) orderSponsors(list, true, random).forEach((v, at) => seen[at].add(v))
    for (const places of seen) expect(places.size).toBe(list.length)
  })
})
