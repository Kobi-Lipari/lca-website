// @vitest-environment jsdom
//
// The lighter homepage (homeLighter): its pieces as plain functions, and the page drawn with the switch on (five bands, the
// next four events, one chip row, one side card, a club finder, one champions link, a compact membership band) and with it
// off (the page as it has been). The feeds are made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const state = vi.hoisted(() => ({ features: {} as Record<string, boolean> }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  state.features = { ...real.DECLARED_SWITCHES }
  return { ...real, FEATURES: state.features }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const api = vi.hoisted(() => ({ clearinghouse: vi.fn(), posts: vi.fn(), champions: vi.fn(), clubs: vi.fn() }))
vi.mock('@/areas/events/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/events/api')>()),
  getClearinghouse: api.clearinghouse, getPosts: api.posts, getChampions: api.champions,
}))
vi.mock('@/areas/clubs/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/clubs/api')>()), getClubs: api.clubs }))

import { NewHome } from '@/components/home/NewHome'
import { ClubFinderLine } from '@/components/home/ClubFinderLine'
import {
  LIGHTER_CHIPS, LIGHTER_DOOR_DROPS, LIGHTER_EVENT_COUNT, LIGHTER_SCALE, clubsNear, goNearMe, goToClubs,
} from '@/components/home/lighterData'
import { doorsV2 } from '@/components/home/doorsData'
import { PhoneStrip } from '@/components/home/PhoneStrip'
import { WideStrip, type StripNext } from '@/components/home/WideStrip'
import { nextLcaEvent } from '@/components/home/lighterData'
import { latestStateChampion } from '@/components/home/trustFigures'
import { DECLARED_SWITCHES, homeV2Parts, type Features } from '@/lib/features'

// heroLook and heroPhoto ship on; these cases are the page's top as it was before them, so both are held off here (the new top is in test/unit/home-hero-look.test.tsx).
// The band's posts are read as they show with orgNews on; test/unit/news-org-off.test.tsx reads the page and the band with it off.
const REAL_OFF = { ...DECLARED_SWITCHES, orgNews: true, homeV2: false, homeLighter: false, navyFamily: false, heroLook: false, heroPhoto: false } as Features
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const EVENT = (id: string, n: number, name = `Fixture open ${id}`) => ({ id, name, source: 'lca', start_date: day(n), end_date: day(n), city: 'New Orleans', state: 'LA', status: 'open', registration_open: 1 })
const CHAMPION = (year: number) => ({ id: `c${year}`, year, title: 'Louisiana State Champion', champion: `Sample Champion ${year}`, notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null })
const POST = (id: string, ago: number) => ({ id, slug: `s-${id}`, title: `Post ${id}`, summary: '', image_url: null, link_url: null, link_label: null, pinned: 0, published_at: new Date(Date.now() - ago * 86_400_000).toISOString() })
const auth = { user: null, member: null, role: 'member', managedClubs: [] } as unknown as AuthContextValue

function setSwitches(over: Partial<Record<keyof Features, boolean>>) {
  for (const k of Object.keys(state.features)) state.features[k] = (REAL_OFF as Record<string, boolean>)[k]
  Object.assign(state.features, homeV2Parts({ ...REAL_OFF, ...over } as Features))
}

function Where() {
  const at = useLocation()
  return <p data-testid="where">{at.pathname}{at.search}</p>
}

function draw(ui = <NewHome />) {
  return render(<AuthContext.Provider value={auth}><MemoryRouter><Routes><Route path="*" element={<>{ui}<Where /></>} /></Routes></MemoryRouter></AuthContext.Provider>)
}

const headingsIn = (c: HTMLElement) => Array.from(c.querySelectorAll('h2')).map((h) => h.textContent ?? '')

beforeEach(() => {
  // The events are dated from now, and the page's side card picks the ones that fall on the coming weekend, so the
  // count of rows would change with the weekday the suite runs on. The clock is held on a Monday noon in Louisiana,
  // when the fixtures (3, 10, 17 ... days on) all fall on Thursdays; only Date is held, the timers stay real.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T18:00:00Z'))
  api.clearinghouse.mockResolvedValue({ tournaments: Array.from({ length: 8 }, (_, i) => EVENT(String(i + 1), 3 + i * 7)) })
  api.posts.mockResolvedValue([POST('p1', 3)])
  api.champions.mockResolvedValue({ champions: [CHAMPION(2026), CHAMPION(2025)], upcoming: [] })
  api.clubs.mockResolvedValue(Array.from({ length: 27 }, (_, i) => ({ id: `k${i}`, name: `Club ${i}`, city: 'Baton Rouge', meeting_schedule: '', color: null, image_url: null, region: 'Baton Rouge / East Central' })))
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('the lighter homepage as plain data', () => {
  it('draws the lighter homepage only with homeLighter, homeV2 and the new look all on', async () => {
    const real = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')
    const on = { ...real.DECLARED_SWITCHES, homeLighter: true, homeV2: true, newLook: true }
    expect(real.lighterHomeOn(on)).toBe(true)
    expect(real.lighterHomeOn({ ...on, homeLighter: false })).toBe(false)
    expect(real.lighterHomeOn({ ...on, homeV2: false })).toBe(false)
    expect(real.lighterHomeOn({ ...on, newLook: false })).toBe(false)
    expect(real.lighterHomeOn({ ...real.DECLARED_SWITCHES, homeV2: false })).toBe(false)
    // It ships on, on top of the new homepage.
    expect(real.lighterHomeOn(real.FEATURES)).toBe(true)
  })

  it('turns homeLighter on in the browser test build when it is named, and only then', async () => {
    const real = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')
    // The browser test builds read it off unless they name it (A11Y_UNLESS_NAMED), as they read the switches turned on with it.
    const base = { ...real.FEATURES, homeLighter: false, homeV2: false }
    expect(real.applyFlagOverrides(base, 'a11y', 'homeLighter').homeLighter).toBe(true)
    expect(real.applyFlagOverrides(base, 'a11y', 'homeV2').homeLighter).toBe(false)
    expect(real.applyFlagOverrides(base, 'a11y', 'homeV2,homeLighter').homeLighter).toBe(true)
    expect(real.applyFlagOverrides(real.FEATURES, 'production', 'homeLighter')).toBe(real.FEATURES)
  })

  it('lists four events, in one chip row of three: This weekend, Scholastic, Near me', () => {
    expect(LIGHTER_EVENT_COUNT).toBe(4)
    expect(LIGHTER_CHIPS.map((c) => c.label)).toEqual(['This weekend', 'Scholastic', 'Near me'])
    expect(LIGHTER_CHIPS.filter((c) => 'near' in c)).toHaveLength(1)
  })

  it('keeps its text scale to eight sizes at most, headline included', () => {
    expect(LIGHTER_SCALE.length + 1).toBeLessThanOrEqual(8)
    expect(new Set(LIGHTER_SCALE).size).toBe(LIGHTER_SCALE.length)
  })

  it('gives a phone Since 1909, members, clubs and champions, each a figure and a word and one link, and no affiliate, regions or Join', () => {
    const { container } = draw(<PhoneStrip figures={{ champions: 91, clubs: 27 }} />)
    const strip = container.querySelector('[data-slot="home-phone-strip"]')!
    expect(strip.className).toContain('min-[601px]:hidden')
    const links = within(strip as HTMLElement).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Since1909', 'https://archive.org/details/per_chicago-daily-tribune_1910-01-02_69_1/page/n25/mode/1up'],
      ['300+members', '/membership'], ['25+clubs', '/clubs#map'], ['91champions', '/champions'],
    ])
    for (const a of links) for (const c of ['min-h-11', 'min-w-11']) expect(a.className).toContain(c)
    expect(links[0].getAttribute('aria-label')).toBe('Since 1909, the 1909 newspaper notice (opens in a new tab)')
    expect(links[0].getAttribute('target')).toBe('_blank')
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer')
    expect(strip.textContent).not.toMatch(/affiliate|regions|founded|Join|1915/i)
  })

  it('keeps the place of a figure it does not know, unseen, unread and not a link', () => {
    const { container } = draw(<PhoneStrip figures={{ champions: null, clubs: null }} />)
    const cells = Array.from(container.querySelectorAll('[data-slot="home-phone-strip"] li'))
    expect(cells.map((li) => li.getAttribute('data-figure'))).toEqual(['since', 'members', 'clubs', 'champions'])
    for (const li of [cells[2], cells[3]]) {
      expect(li.className).toContain('invisible')
      expect(li.getAttribute('aria-hidden')).toBe('true')
      expect(li.querySelector('a')).toBeNull()
    }
    expect(screen.getAllByRole('link')).toHaveLength(2) // members and since
  })

  describe('the wide strip', () => {
    const NOW = Date.parse('2026-03-02T18:00:00Z')
    const event = (id: string, start: string, more: Record<string, unknown> = {}) => ({
      id, name: `Event ${id}`, start_date: start, end_date: null, organizer: null, city: 'Testville', state: 'LA', venue: null,
      rating_system: null, eligibility: null, contact: null, link: null, is_lca: 1, source: 'lca' as const, ...more,
    })
    const next = (events: ReturnType<typeof event>[], featured: ReturnType<typeof event> | null, more: Partial<StripNext> = {}): StripNext =>
      ({ events, featured, now: NOW, calendar: 'ready', sponsored: false, ...more })
    const figures = { champions: 91, clubs: 27, latest: { year: 2025, name: 'Sample Champion' } }

    it('takes the earliest LCA event that is coming and not already shown, and no other group\'s', () => {
      const events = [
        event('over', '2026-02-01'), event('other', '2026-03-05', { source: 'clearinghouse', is_lca: 0, organizer: 'Some Club' }),
        event('cancelled', '2026-03-06', { cancelled_at: '2026-01-01 10:00' }), event('second', '2026-05-01'), event('first', '2026-04-01'),
        event('listed', '2026-04-15', { source: 'clearinghouse', is_lca: 0, organizer: 'Louisiana Chess Association' }),
      ]
      expect(nextLcaEvent(events, [], NOW)?.id).toBe('first')
      expect(nextLcaEvent(events, ['first'], NOW)?.id).toBe('listed')
      expect(nextLcaEvent(events, ['first', 'listed', 'second'], NOW)).toBeNull()
      expect(nextLcaEvent(undefined, [], NOW)).toBeNull()
    })

    it('shows the LCA event after the Next up card\'s, as one link with its name, date and city, and See all', () => {
      const first = event('first', '2026-04-04')
      const { container } = draw(<WideStrip figures={figures} next={next([first, event('second', '2026-05-09')], first)} />)
      const block = container.querySelector('[data-slot="strip-next"]')!
      expect(block.getAttribute('href')).toBe('/tournaments/second')
      expect(block.textContent).toBe('Next LCA event Event second · May 9 · Testville')
      expect(screen.getByRole('link', { name: 'See all events' }).getAttribute('href')).toBe('/tournaments')
      expect(container.querySelector('[data-slot="strip-champion"]')).toBeNull()
      expect([...container.querySelectorAll('ul a')].map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
        ['Since 1909', expect.stringContaining('archive.org')], ['300+ members', '/membership'], ['25+ clubs', '/clubs#map'], ['91 state champions', '/champions'],
      ])
      expect(container.textContent).not.toMatch(/meet today/i)
    })

    it('shows the latest state champion when there is no other LCA event, and nothing on the right with neither', () => {
      const only = event('only', '2026-04-04')
      const { container, unmount } = draw(<WideStrip figures={figures} next={next([only], only)} />)
      const block = container.querySelector('[data-slot="strip-champion"]')!
      expect(block.getAttribute('href')).toBe('/champions')
      expect(block.textContent).toBe('State champion 2025 Sample Champion')
      unmount()
      const bare = draw(<WideStrip figures={{ champions: null, clubs: null }} next={next([only], only)} />)
      expect(bare.container.querySelectorAll('[data-slot="home-wide-strip"] > div > div')).toHaveLength(1)
      expect(bare.container.querySelector('[data-slot="home-wide-strip"] > div')!.className).not.toContain('grid-cols')
    })

    it('keeps the right part\'s place, empty, while the calendar loads', () => {
      const { container } = draw(<WideStrip figures={figures} next={next([], null, { calendar: 'loading' })} />)
      expect(container.querySelectorAll('[data-slot="home-wide-strip"] > div > div')).toHaveLength(2)
      expect(container.querySelector('[data-slot="strip-champion"]')).toBeNull()
    })

    it('names the newest year\'s state champion, both of co-champions, and no scholastic one', () => {
      expect(latestStateChampion([
        { kind: 'state', year: 2024, champion: 'A' }, { kind: 'state', year: 2025, champion: 'B' },
        { kind: 'state', year: 2025, champion: 'C' }, { kind: 'scholastic', year: 2026, champion: 'D' },
      ])).toEqual({ year: 2025, name: 'B and C' })
      expect(latestStateChampion(null)).toBeNull()
    })
  })

  it('drops three Start here links that the page reaches another way, and no door is left with fewer than two', () => {
    const doors = doorsV2()
    for (const d of doors) {
      const dropped = LIGHTER_DOOR_DROPS[d.id] ?? []
      expect(dropped.length, d.id).toBe(1)
      for (const label of dropped) expect(d.links.map((l) => l.label), d.id).toContain(label)
      expect(d.links.filter((l) => !dropped.includes(l.label)).length).toBeGreaterThanOrEqual(2)
    }
  })

  it('writes the Clubs page address with a ZIP code, or without one', () => {
    expect(clubsNear('70808')).toBe('/clubs?near=70808')
    expect(clubsNear(null)).toBe('/clubs')
  })
})

describe('the club finder leaving for the Clubs page', () => {
  const to = vi.fn()
  beforeEach(() => to.mockClear())

  it('reads a ZIP code, a town, other words and nothing', async () => {
    await goToClubs('70808', to)
    await goToClubs(' Monroe ', to)
    await goToClubs('no such place', to)
    await goToClubs('   ', to)
    expect(to.mock.calls.map((c) => c[0])).toEqual(['/clubs?near=70808', expect.stringMatching(/^\/clubs\?near=71\d{3}$/), '/clubs', '/clubs'])
  })

  it('asks the device once for Near me and passes on only the ZIP code', async () => {
    const seen: unknown[] = []
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (ok: (p: unknown) => void) => { seen.push('asked'); ok({ coords: { latitude: 30.4515, longitude: -91.1871 } }) } } })
    goNearMe(to)
    await waitFor(() => expect(to).toHaveBeenCalledTimes(1))
    expect(seen).toEqual(['asked'])
    expect(to.mock.calls[0][0]).toMatch(/^\/clubs\?near=\d{5}$/)
    expect(String(to.mock.calls[0][0])).not.toMatch(/30\.4|91\.1/)
  })

  it('goes to the Clubs page as it is when the device will not say, cannot be asked, or is outside Louisiana', async () => {
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (_ok: unknown, no: () => void) => no() } })
    goNearMe(to)
    expect(to).toHaveBeenLastCalledWith('/clubs', { state: { nearMe: 'not_found' } })
    vi.stubGlobal('navigator', {})
    goNearMe(to)
    expect(to).toHaveBeenLastCalledWith('/clubs', { state: { nearMe: 'no_support' } })
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 47.6, longitude: -122.3 } }) } })
    goNearMe(to)
    await waitFor(() => expect(to).toHaveBeenCalledTimes(3))
    expect(to).toHaveBeenLastCalledWith('/clubs', { state: { nearMe: 'outside' } })
  })

  it('draws a search named Find a club with a labelled box and two 44 pixel buttons, and submits to the Clubs page', async () => {
    draw(<ClubFinderLine />)
    const form = screen.getByRole('search', { name: 'Find a club' })
    const box = within(form).getByRole('searchbox', { name: 'Find a club near you' })
    expect((box as HTMLInputElement).placeholder).toBe('Town or ZIP')
    for (const b of within(form).getAllByRole('button')) expect(b.className).toContain('min-h-11')
    expect(box.className).toContain('min-h-11')
    fireEvent.change(box, { target: { value: '70808' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Find clubs' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/clubs?near=70808'))
  })
})

describe('the page with homeLighter on', () => {
  async function lighter() {
    setSwitches({ homeV2: true, homeLighter: true })
    const view = draw()
    await waitFor(() => expect(headingsIn(view.container)).toContain('Join the Louisiana Chess Association'))
    await waitFor(() => expect(view.container.querySelectorAll('section[aria-labelledby="events-heading"] ul > li').length).toBeGreaterThan(0))
    return view
  }

  it('draws five bands in order: the top, Start here, After that (homeOnce on), the honour roll and membership', async () => {
    const { container } = await lighter()
    const root = container.firstElementChild!
    const bands = Array.from(root.children).filter((c) => c.tagName === 'SECTION')
    expect(bands.map((b) => b.getAttribute('aria-label') ?? b.querySelector('h2')?.textContent)).toEqual([
      'Find your next game', 'Where do you want to start?', 'After that', 'State champions', 'Join the Louisiana Chess Association',
    ])
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(headingsIn(container)).not.toContain('News')
  })

  it('asks for no news and for each other list once', async () => {
    await lighter()
    expect(api.posts).not.toHaveBeenCalled()
    expect(api.clearinghouse).toHaveBeenCalledTimes(1)
    expect(api.champions).toHaveBeenCalledTimes(1)
    expect(api.clubs).toHaveBeenCalledTimes(1)
  })

  it('lists the next four events after the hero event, each as the shared row (eventRow on) with one action, without Add to calendar, count lines or filter chips', async () => {
    const { container } = await lighter()
    const band = container.querySelector('section[aria-labelledby="events-heading"]') as HTMLElement
    // The rows are drawn by a lazily loaded component: wait for them.
    await waitFor(() => expect(band.querySelectorAll('[data-slot="event-row"]')).toHaveLength(4))
    const names = [...band.querySelectorAll('[data-slot="event-row"]')].map((row) => row.querySelector('span.leading-snug')?.textContent)
    expect(names.filter((n) => /Fixture open/.test(n ?? ''))).toHaveLength(4)
    expect(within(band).getAllByRole('link', { name: /^(Register|Details) for Fixture open/ })).toHaveLength(4)
    expect(container.textContent).not.toContain('Add to calendar')
    expect(container.textContent).not.toMatch(/\d+ events? ·/)
    expect(container.textContent).not.toMatch(/events? on the calendar/)
    expect(container.textContent).not.toMatch(/All \d+ events/)
    expect(screen.queryByRole('button', { name: 'LCA events' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Partner events' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Filter events' })).toBeNull()
    const all = screen.getByRole('link', { name: /See all tournaments/ })
    expect(all.getAttribute('href')).toBe('/tournaments')
  })

  it('draws one row of three chips and no status line, and keeps the panel as the one statement of what is next', async () => {
    const { container } = await lighter()
    const chips = container.querySelectorAll('[data-slot="home-top-chips"] li')
    // With homeOnce on the chip reads "Clubs near me", which names itself, so it has no label of its own.
    expect(Array.from(chips).map((c) => c.textContent)).toEqual(['This weekend', 'Scholastic', 'Clubs near me'])
    expect(container.querySelector('[data-slot="home-top-chips"] button')!.hasAttribute('aria-label')).toBe(false)
    expect(container.querySelector('[data-slot="status-place"]')).toBeNull()
    expect(container.querySelectorAll('[data-slot="glass-panel"]')).toHaveLength(1)
    expect(container.querySelector('#home-side-events')).toBeNull()
    expect(container.querySelector('[data-slot="home-trust-line"]')).toBeNull()
    await waitFor(() => expect(container.querySelectorAll('[data-slot="home-phone-strip"] a')).toHaveLength(4))
  })

  it('shows only the This weekend side card', async () => {
    const { container } = await lighter()
    const cards = container.querySelectorAll('[data-side-card]')
    expect(cards).toHaveLength(1)
    expect(cards[0].textContent).toContain('This weekend')
    expect(container.textContent).not.toContain('Never miss one')
    expect(container.textContent).not.toContain('Next scholastic')
  })

  it('has a club finder in place of the clubs map, with no map and no region list', async () => {
    const { container } = await lighter()
    expect(screen.getByRole('search', { name: 'Find a club' })).toBeTruthy()
    expect(container.querySelector('svg[role="img"]')).toBeNull()
    expect(container.textContent).not.toContain('Open the club map')
    expect(container.querySelectorAll('[role="search"]')).toHaveLength(2)
  })

  it('keeps the honour roll to portraits and one link, with no decade links', async () => {
    const { container } = await lighter()
    const band = container.querySelector('section[aria-labelledby="champions-heading"]') as HTMLElement
    expect(within(band).getAllByRole('link')).toHaveLength(1)
    expect(within(band).getByRole('link').getAttribute('href')).toMatch(/champions/)
    expect(band.querySelector('nav')).toBeNull()
    expect(band.textContent).not.toContain('From 1915')
    expect(band.querySelectorAll('li')).toHaveLength(2)
  })

  it('keeps the membership band to prices, Renew and one link, See membership (homeOnce on: the header offers Join), with the benefits on the Membership page', async () => {
    const { container } = await lighter()
    const band = container.querySelector('section[aria-labelledby="membership-heading"]') as HTMLElement
    expect(within(band).getAllByRole('listitem')).toHaveLength(4)
    expect(within(band).queryByRole('link', { name: 'Join LCA' })).toBeNull()
    expect(within(band).getByRole('link', { name: 'Renew' })).toBeTruthy()
    expect(within(band).getByRole('link', { name: 'See membership' }).getAttribute('href')).toBe('/membership')
    expect(band.textContent).not.toContain('A vote in LCA board elections')
  })

  it('says only the affiliation above the headline, and Since 1909 in the strip at every width, linked to the notice', async () => {
    const { container } = await lighter()
    const line = container.querySelector('[data-slot="affiliate-line"]')!
    expect(line.textContent).toBe('US Chess state affiliate')
    expect(line.querySelector('a')).toBeNull()
    expect(line.nextElementSibling?.tagName).toBe('H1')
    const phone = container.querySelector('[data-slot="home-phone-strip"]')!
    const wide = container.querySelector('[data-slot="home-wide-strip"]')!
    expect(phone.className).toContain('min-[601px]:hidden')
    expect(wide.className).toContain('hidden min-[601px]:block')
    for (const strip of [phone, wide]) {
      const link = within(strip as HTMLElement).getByRole('link', { name: 'Since 1909, the 1909 newspaper notice (opens in a new tab)' })
      expect(link.textContent?.replace(/\s/g, '')).toBe('Since1909')
      expect(link.getAttribute('href')).toBe('https://archive.org/details/per_chicago-daily-tribune_1910-01-02_69_1/page/n25/mode/1up')
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    }
    // One in each strip, and only one strip is drawn at any width.
    expect(container.textContent?.match(/1909/g)).toHaveLength(2)
    expect(container.textContent).not.toMatch(/1915|founded/)
    await waitFor(() => expect(wide.querySelectorAll('ul a')).toHaveLength(4))
  })

  it('says the calendar could not be loaded in the list and the weekend card, never "nothing on the calendar"', async () => {
    api.clearinghouse.mockRejectedValue(new Error('500'))
    setSwitches({ homeV2: true, homeLighter: true })
    const { container } = draw()
    await waitFor(() => expect(container.textContent).toContain('The calendar could not be loaded right now.'))
    expect(container.textContent).toContain('The calendar could not be loaded')
    expect(container.textContent).not.toContain('Nothing on the calendar')
  })

  it('says nothing is on the calendar, with the subscribe card, when the calendar is empty', async () => {
    api.clearinghouse.mockResolvedValue({ tournaments: [] })
    setSwitches({ homeV2: true, homeLighter: true })
    const { container } = draw()
    await waitFor(() => expect(container.textContent).toContain('Nothing on the calendar right now.'))
    expect(screen.getByRole('link', { name: 'Subscribe' })).toBeTruthy()
  })
})

describe('the page with homeLighter off, or without homeV2', () => {
  it('is the homeV2 page it has been: News, the whole list with Add to calendar, two chip rows, the Clubs map and the benefits', async () => {
    setSwitches({ homeV2: true })
    const { container } = draw()
    await waitFor(() => expect(headingsIn(container).some((h) => /clubs, from/.test(h))).toBe(true))
    expect(headingsIn(container)).toContain('News')
    expect(screen.getAllByRole('button', { name: /Add to calendar/ }).length).toBeGreaterThan(4)
    expect(screen.getByRole('button', { name: 'LCA events' })).toBeTruthy()
    expect(container.querySelector('[data-slot="status-place"], [data-slot="home-top"] p.flex')).not.toBeNull()
    expect(container.textContent).toContain('A vote in LCA board elections')
    expect(container.querySelector('[data-slot="club-finder"]')).toBeNull()
    expect(api.posts).toHaveBeenCalled()
  })

  it('does nothing without homeV2: the old page, whatever homeLighter says', async () => {
    setSwitches({ homeLighter: true })
    const { container } = draw()
    await waitFor(() => expect(headingsIn(container).length).toBeGreaterThan(0))
    expect(container.querySelector('[data-slot="home-top"]')).toBeNull()
    expect(container.querySelector('[data-slot="club-finder"]')).toBeNull()
  })
})
