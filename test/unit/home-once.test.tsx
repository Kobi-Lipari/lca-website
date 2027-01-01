// @vitest-environment jsdom
//
// The lighter homepage saying each thing once (homeOnce): the switch, the three plain functions the hero and the list share,
// and the page drawn with it on (the hero card's "Same weekend" rows, "After that", one club finder inside the "This weekend"
// card, "Clubs near me", a "Choose a membership" button in place of a second Join button) and off (the page as it was). The feeds are made up.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const state = vi.hoisted(() => ({ features: {} as Record<string, boolean>, sponsors: null as null | { items: unknown[] } }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  state.features = { ...real.DECLARED_SWITCHES }
  return { ...real, FEATURES: state.features }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/siteSettings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/siteSettings')>()),
  useSponsors: () => state.sponsors,
}))

const api = vi.hoisted(() => ({ clearinghouse: vi.fn(), posts: vi.fn(), champions: vi.fn(), clubs: vi.fn() }))
vi.mock('@/areas/events/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/events/api')>()),
  getClearinghouse: api.clearinghouse, getPosts: api.posts, getChampions: api.champions,
}))
vi.mock('@/areas/clubs/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/clubs/api')>()), getClubs: api.clubs }))

import { NewHome } from '@/components/home/NewHome'
import { ONCE_WORDS, SAME_WEEKEND_ROWS, heroEventOf, listRowsAfter, sameWeekendRows, sponsorTopOn, tournamentSideOn } from '@/components/home/homeOnceData'
import { DECLARED_SWITCHES, homeOnceOn, homeV2Parts, type Features } from '@/lib/features'
import { selectHomeHero } from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

// homeOnce is held off here as the base: each case names it when it wants it on (it ships on, with eventRow and membershipChooser).
const REAL_OFF = { ...DECLARED_SWITCHES, homeV2: false, homeLighter: false, homeOnce: false, navyFamily: false, heroPhoto: false } as Features
const EV = (id: string, start: string, over: Record<string, unknown> = {}): UnifiedTournament => ({ id, name: `Fixture open ${id}`, source: 'lca', start_date: start, end_date: start, city: 'New Orleans', state: 'LA', status: 'open', registration_open: 1, ...over }) as unknown as UnifiedTournament
// The clock is Monday noon, December 14, 2026 in Louisiana. The weekend is December 18 to 20.
const NOW = new Date('2026-12-14T18:00:00Z').getTime()
const EVENTS = [
  EV('a', '2026-12-18', { end_date: '2026-12-20', name: 'Hero Open' }),
  EV('b', '2026-12-19', { name: 'Blitz at the Hero' }),
  EV('c', '2026-12-20', { name: 'Hero Scholastic' }),
  EV('d', '2027-01-09', { name: 'January Meet', city: 'Baton Rouge' }),
  EV('e', '2027-01-23', { name: 'Late January Meet', city: 'Lafayette' }),
  EV('f', '2027-02-06', { name: 'February Meet', city: 'Shreveport' }),
  EV('g', '2027-02-20', { name: 'Later February Meet', city: 'Monroe' }),
  EV('h', '2027-03-06', { name: 'March Meet', city: 'Hammond' }),
]
const auth = { user: null, member: null, role: 'member', managedClubs: [] } as unknown as AuthContextValue

function setSwitches(over: Partial<Record<keyof Features, boolean>>) {
  for (const k of Object.keys(state.features)) state.features[k] = (REAL_OFF as Record<string, boolean>)[k]
  Object.assign(state.features, homeV2Parts({ ...REAL_OFF, ...over } as Features))
}
/** The names of the list's rows: the shared event row's name (eventRow is on), outside the side card. */
const rowNames = (section: HTMLElement) => [...section.querySelectorAll('[data-slot="event-row"]')].filter((row) => !row.closest('[role="group"]')).map((row) => row.querySelector('span.leading-snug')?.textContent)
const draw = () => render(<AuthContext.Provider value={auth}><MemoryRouter><NewHome /></MemoryRouter></AuthContext.Provider>)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  state.sponsors = null
  api.clearinghouse.mockResolvedValue({ tournaments: EVENTS })
  api.posts.mockResolvedValue([])
  api.champions.mockResolvedValue({ champions: [], upcoming: [] })
  api.clubs.mockResolvedValue([{ id: 'k1', name: 'Sample Club', city: 'Baton Rouge', meeting_schedule: '', color: null, image_url: null, region: 'Baton Rouge / East Central' }])
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('homeOnce, the switch', () => {
  it('is declared on, and changes nothing unless the lighter homepage is on as well', () => {
    expect(DECLARED_SWITCHES.homeOnce).toBe(true)
    const on = { ...DECLARED_SWITCHES, homeOnce: true, homeLighter: true, homeV2: true, newLook: true }
    expect(homeOnceOn(on)).toBe(true)
    expect(homeOnceOn({ ...on, homeOnce: false })).toBe(false)
    expect(homeOnceOn({ ...on, homeLighter: false })).toBe(false)
    expect(homeOnceOn({ ...on, homeV2: false })).toBe(false)
  })
})

describe('homeOnce, as plain functions', () => {
  it('finds the hero event the way the hero does, and lists up to two more from the same weekend and place', () => {
    const pick = selectHomeHero(EVENTS)
    const hero = heroEventOf(pick, EVENTS, NOW)
    expect(hero?.id).toBe('a')
    expect(SAME_WEEKEND_ROWS).toBe(2)
    expect(sameWeekendRows(hero, EVENTS, NOW).map((e) => e.id)).toEqual(['b', 'c'])
    // A third event the same weekend and place is left out: two rows at most.
    const three = [...EVENTS, EV('x', '2026-12-20', { name: 'Third side event' })]
    expect(sameWeekendRows(hero, three, NOW).map((e) => e.id)).toEqual(['b', 'c'])
    // A place that is not the hero's is not a side event.
    expect(sameWeekendRows(hero, [...EVENTS, EV('y', '2026-12-19', { city: 'Lafayette' })], NOW).map((e) => e.id)).toEqual(['b', 'c'])
    expect(sameWeekendRows(null, EVENTS, NOW)).toEqual([])
    expect(heroEventOf(null, EVENTS, NOW)).toBeNull()
  })

  it('starts the list after the hero event and its side rows, and keeps it four long', () => {
    const hero = heroEventOf(selectHomeHero(EVENTS), EVENTS, NOW)
    expect(listRowsAfter(EVENTS, hero, NOW, 4).map((e) => e.id)).toEqual(['d', 'e', 'f', 'g'])
    expect(listRowsAfter(EVENTS, null, NOW, 4).map((e) => e.id)).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('homeOnce, the sponsor rule', () => {
  it('a sponsor shows at the top exactly when the settings hold at least one active sponsor', () => {
    expect(sponsorTopOn(null)).toBe(false)
    expect(sponsorTopOn(undefined)).toBe(false)
    expect(sponsorTopOn({ items: [] })).toBe(false)
    expect(sponsorTopOn({ items: [{}] })).toBe(true)
  })

  it('the tournament side needs homeOnce on the lighter page and no sponsor; the club strip needs homeOnce alone', () => {
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    expect(tournamentSideOn(null)).toBe(true)
    expect(tournamentSideOn({ items: [{}] })).toBe(false)
    setSwitches({ homeV2: true, homeLighter: true })
    expect(tournamentSideOn(null)).toBe(false)
  })
})

describe('homeOnce, the page', () => {
  it('on: the hero card lists "Same weekend" under its button, the list reads "After that" and starts with the following event', async () => {
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    const { container } = draw()
    await waitFor(() => expect(screen.getByText(ONCE_WORDS.afterThat)).toBeTruthy())
    const panel = container.querySelector('[data-slot="glass-panel"]') as HTMLElement
    const same = within(panel).getByText(ONCE_WORDS.sameWeekend)
    expect(same).toBeTruthy()
    const rows = within(panel.querySelector('[data-slot="same-weekend"]') as HTMLElement).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual(['Blitz at the HeroSat, Dec 19', 'Hero ScholasticSun, Dec 20'])
    // The rows come after the button.
    const button = within(panel).getByRole('link', { name: 'See the event' })
    expect(button.compareDocumentPosition(same) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The list leaves out the hero event and those rows.
    const section = screen.getByRole('heading', { name: ONCE_WORDS.afterThat }).closest('section') as HTMLElement
    await waitFor(() => expect(rowNames(section).length).toBeGreaterThan(0))
    const names = rowNames(section)
    expect(names).toEqual(['January Meet', 'Late January Meet', 'February Meet', 'Later February Meet'])
    expect(screen.queryByRole('heading', { name: ONCE_WORDS.comingUp })).toBeNull()
  })

  it('on: one club finder, inside the "This weekend" card, with no Next tournament line and no separate bar', async () => {
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    draw()
    await waitFor(() => expect(screen.getByRole('group', { name: 'This weekend' })).toBeTruthy())
    const finders = screen.getAllByRole('search', { name: 'Find a club' })
    expect(finders).toHaveLength(1)
    const card = screen.getByRole('group', { name: 'This weekend' })
    expect(card.contains(finders[0])).toBe(true)
    expect(within(finders[0]).getByPlaceholderText('Town or ZIP')).toBeTruthy()
    expect(within(finders[0]).getByRole('button', { name: 'Find clubs' })).toBeTruthy()
    expect(screen.queryByText('Find a club near you')).toBeNull()
    expect(screen.queryByText(/Next tournament:/)).toBeNull()
  })

  it('on: the events grid holds one column that may shrink under 1100 px, so the finder in the weekend card never makes the page wider than a 320 px phone', async () => {
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    const { container } = draw()
    await waitFor(() => expect(screen.getByRole('group', { name: 'This weekend' })).toBeTruthy())
    const grid = (container.querySelector('section[aria-labelledby="events-heading"] .grid') as HTMLElement)
    expect(grid.className).toContain('grid-cols-[minmax(0,1fr)]')
  })

  it('on: the chip reads "Clubs near me"', async () => {
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    draw()
    await waitFor(() => expect(screen.getByRole('button', { name: ONCE_WORDS.nearMe })).toBeTruthy())
    expect(screen.queryByRole('button', { name: /^Near me/ })).toBeNull()
  })

  it('on: the membership band is navy with a "Choose a membership" button and no Join button, and keeps its prices and Renew', async () => {
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    draw()
    const band = (await screen.findByRole('heading', { name: 'Join the Louisiana Chess Association' })).closest('section') as HTMLElement
    const link = within(band).getByRole('link', { name: ONCE_WORDS.seeMembership })
    expect(link.getAttribute('href')).toBe('/membership')
    expect(band.className).toContain('bg-brand-navy')
    expect(link.className).not.toContain('bg-lca-gold')
    expect(within(band).getAllByRole('listitem')).toHaveLength(4)
    expect(within(band).queryByRole('link', { name: 'Join LCA' })).toBeNull()
    expect(within(band).queryByRole('button')).toBeNull()
    expect(within(band).getByRole('link', { name: 'Renew' })).toBeTruthy()
    expect(band.textContent).toContain('$')
  })

  const SPONSOR = { items: [{ name: 'Sponsor', label: 'Sponsor', logo: 'x.png', link: 'https://example.org', message: '' }] }
  // No tournament on the coming weekend, so the weekend card shows its "Next tournament" line when it keeps it.
  const LATER = EVENTS.filter((e) => !['a', 'b', 'c'].includes(e.id))

  it('on, no sponsor, nothing this weekend: the weekend card shows the next tournament, the clubs that meet, and the finder', async () => {
    api.clubs.mockResolvedValue([{ id: 'k1', name: 'Sample Knights', city: 'Baton Rouge', meeting_schedule: 'Saturdays at 10am', color: null, image_url: null, region: 'Baton Rouge / East Central' }])
    api.clearinghouse.mockResolvedValue({ tournaments: LATER })
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    draw()
    await waitFor(() => expect(screen.getByRole('group', { name: 'This weekend' })).toBeTruthy())
    await waitFor(() => expect(screen.getByText('Sample Knights')).toBeTruthy())
    expect(screen.getByText(/Next tournament:/)).toBeTruthy()
    expect(within(screen.getByRole('group', { name: 'This weekend' })).getByRole('search', { name: 'Find a club' })).toBeTruthy()
  })

  it('on, with a sponsor at the top: the tournament side is as on main (no Same weekend rows, Coming up with the hero event, Next tournament kept)', async () => {
    state.sponsors = SPONSOR
    api.clearinghouse.mockResolvedValue({ tournaments: LATER })
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    const { container } = draw()
    const heading = await screen.findByRole('heading', { name: ONCE_WORDS.comingUp, level: 2 })
    expect(screen.queryByRole('heading', { name: ONCE_WORDS.afterThat })).toBeNull()
    expect(rowNames(heading.closest('section') as HTMLElement).slice(0, 2)).toEqual(['January Meet', 'Late January Meet'])
    expect(container.querySelector('[data-slot="same-weekend"]')).toBeNull()
    await waitFor(() => expect(screen.getByText(/Next tournament:/)).toBeTruthy())
  })

  it('on, with a sponsor at the top: no Same weekend rows even when the hero event has side events, and the list keeps the hero event', async () => {
    state.sponsors = SPONSOR
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    const { container } = draw()
    const heading = await screen.findByRole('heading', { name: ONCE_WORDS.comingUp, level: 2 })
    expect(container.querySelector('[data-slot="same-weekend"]')).toBeNull()
    expect(rowNames(heading.closest('section') as HTMLElement).slice(0, 2)).toEqual(['Hero Open', 'Blitz at the Hero'])
  })

  it('on, with a sponsor at the top: the club strip and the membership band change all the same', async () => {
    state.sponsors = SPONSOR
    setSwitches({ homeV2: true, homeLighter: true, homeOnce: true })
    draw()
    await waitFor(() => expect(screen.getByRole('group', { name: 'This weekend' })).toBeTruthy())
    const finders = screen.getAllByRole('search', { name: 'Find a club' })
    expect(finders).toHaveLength(1)
    expect(screen.getByRole('group', { name: 'This weekend' }).contains(finders[0])).toBe(true)
    expect(screen.queryByText('Find a club near you')).toBeNull()
    expect(screen.getByRole('button', { name: ONCE_WORDS.nearMe })).toBeTruthy()
    const band = screen.getByRole('heading', { name: 'Join the Louisiana Chess Association' }).closest('section') as HTMLElement
    expect(within(band).getByRole('link', { name: ONCE_WORDS.seeMembership })).toBeTruthy()
    expect(within(band).queryByRole('link', { name: 'Join LCA' })).toBeNull()
  })

  it('off: the page is as it was, "Coming up", "Near me", the separate finder bar, a Join LCA button in the band', async () => {
    setSwitches({ homeV2: true, homeLighter: true })
    const { container } = draw()
    await screen.findByRole('heading', { name: 'Coming up', level: 2 })
    expect(container.querySelector('[data-slot="same-weekend"]')).toBeNull()
    expect(screen.getByText('Find a club near you')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Near me, clubs near you' })).toBeTruthy()
    const band = screen.getByRole('heading', { name: 'Join the Louisiana Chess Association' }).closest('section') as HTMLElement
    expect(within(band).getByRole('link', { name: 'Join LCA' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: ONCE_WORDS.afterThat })).toBeNull()
  })
})
