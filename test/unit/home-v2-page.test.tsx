// @vitest-environment jsdom
//
// The whole homepage with homeV2 on: the sections in the order of the build spec (section 2), the News section gone
// when no post is from the last 30 days so Clubs moves up, one fetch of each list shared by the parts that read it,
// and the page with the switch off as it has been. The feeds are made up.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const state = vi.hoisted(() => ({ features: {} as Record<string, boolean> }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  // heroLook and heroPhoto ship on; these cases are the page's top as it was before them, so both are held off here.
  state.features = { ...real.DECLARED_SWITCHES, heroLook: false, heroPhoto: false }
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
import { DECLARED_SWITCHES, HOME_V2_PART_KEYS, applyFlagOverrides, homeV2Parts, type Features } from '@/lib/features'

// The fuller homepage is read here; the lighter one (homeLighter, on in the app) is read in home-lighter.test.tsx.
// The band's posts are read as they show with orgNews on; test/unit/news-org-off.test.tsx reads the page and the band with it off.
const REAL_OFF = { ...DECLARED_SWITCHES, orgNews: true, heroLook: false, heroPhoto: false, homeV2: false, homeLighter: false, navyFamily: false } as Features
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const EVENT = (id: string, n: number) => ({ id, name: `Fixture open ${id}`, source: 'lca', start_date: day(n), end_date: day(n), city: 'New Orleans', state: 'LA', status: 'open', registration_open: 1 })
const CHAMPION = (year: number) => ({ id: `c${year}`, year, title: 'Louisiana State Champion', champion: `Sample Champion ${year}`, notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null })
const POST = (id: string, ago: number) => ({ id, slug: `s-${id}`, title: `Post ${id}`, summary: '', image_url: null, link_url: null, link_label: null, pinned: 0, published_at: new Date(Date.now() - ago * 86_400_000).toISOString() })
const auth = { user: null, member: null, role: 'member', managedClubs: [] } as unknown as AuthContextValue

function setSwitches(over: Partial<Record<keyof Features, boolean>>) {
  for (const k of Object.keys(state.features)) state.features[k] = (REAL_OFF as Record<string, boolean>)[k]
  Object.assign(state.features, homeV2Parts({ ...REAL_OFF, ...over } as Features))
}

function draw() {
  return render(<AuthContext.Provider value={auth}><MemoryRouter><NewHome /></MemoryRouter></AuthContext.Provider>)
}

const headingsIn = (c: HTMLElement) => Array.from(c.querySelectorAll('h2')).map((h) => h.textContent ?? '')

beforeEach(() => {
  api.clearinghouse.mockResolvedValue({ tournaments: [EVENT('a', 12), EVENT('b', 30)] })
  api.posts.mockResolvedValue([POST('p1', 3), POST('p2', 5)])
  api.champions.mockResolvedValue({ champions: [CHAMPION(2026), CHAMPION(2025), CHAMPION(1967), CHAMPION(1923)], upcoming: [] })
  api.clubs.mockResolvedValue(Array.from({ length: 27 }, (_, i) => ({ id: `k${i}`, name: `Club ${i}`, city: 'Baton Rouge', meeting_schedule: '', color: null, image_url: null, region: 'Baton Rouge / East Central' })))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('homeV2Parts', () => {
  it('turns every part switch on with homeV2, and leaves the object alone without it', () => {
    expect(homeV2Parts(REAL_OFF)).toBe(REAL_OFF)
    const on = homeV2Parts({ ...REAL_OFF, homeV2: true })
    for (const key of HOME_V2_PART_KEYS) expect(on[key], key).toBe(true)
  })

  it('does nothing with the new look off, and the flag line can take it off or on', () => {
    expect(homeV2Parts({ ...REAL_OFF, homeV2: true, newLook: false })).toEqual({ ...REAL_OFF, homeV2: true, newLook: false })
    const shipped = { ...REAL_OFF, homeV2: true, newLook: true } as Features
    const on = homeV2Parts(shipped)
    expect(applyFlagOverrides(on, 'a11y', '-homeV2').homeTopV2).toBe(false)
    expect(applyFlagOverrides(on, 'a11y', '-newLook').mastheadTucked).toBe(false)
    expect(applyFlagOverrides(on, 'a11y', '-newLook,-themeHeritage,-newNav').footerColophon).toBe(false)
    expect(applyFlagOverrides(on, 'a11y', '-homeV2,homeTopV2').homeTopV2).toBe(true)
    expect(applyFlagOverrides(on, 'a11y', '-homeNewsV2').homeNewsV2).toBe(false)
    expect(applyFlagOverrides(REAL_OFF, 'a11y', 'homeV2').homeSidePanel).toBe(true)
    expect(applyFlagOverrides(REAL_OFF, 'a11y', 'homeV2,-homeSidePanel').homeSidePanel).toBe(false)
  })

  it('keeps a part off when it is named, and never turns other switches on', () => {
    const on = homeV2Parts({ ...REAL_OFF, homeV2: true }, new Set(['homeNewsV2']))
    expect(on.homeNewsV2).toBe(false)
    expect(on.homeLive).toBe(REAL_OFF.homeLive)
    expect(on.homeLive).toBe(false)
  })

  it('ships homeV2 on, which brings every part on, while each part stays declared off as its own switch', async () => {
    const { FEATURES } = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')
    expect(DECLARED_SWITCHES.homeV2).toBe(true)
    for (const key of HOME_V2_PART_KEYS) { expect(DECLARED_SWITCHES[key], key).toBe(false); expect(FEATURES[key], key).toBe(true) }
    for (const key of HOME_V2_PART_KEYS) expect(Object.hasOwn(REAL_OFF, key), key).toBe(true)
    expect(new Set(HOME_V2_PART_KEYS).size).toBe(HOME_V2_PART_KEYS.length)
  })
})

describe('the homepage with homeV2 on', () => {
  it('draws the sections in the order of the spec, with News between Start here and Clubs', async () => {
    setSwitches({ homeV2: true })
    const { container } = draw()
    await waitFor(() => expect(headingsIn(container).some((h) => /clubs, from/.test(h))).toBe(true))
    const names = headingsIn(container)
    const at = (re: RegExp) => names.findIndex((h) => re.test(h))
    const order = [/Coming up/, /Where do you want to start/, /^News$/, /clubs, from/, /State champions/, /Join the Louisiana Chess Association/].map(at)
    expect(order.every((i) => i >= 0), names.join(' | ')).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(container.querySelector('[data-slot="home-top"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="home-trust-line"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="glass-panel"]')).not.toBeNull()
  })

  it('draws no News section when no post is still showing, and Clubs follows Start here', async () => {
    api.posts.mockResolvedValue([])
    setSwitches({ homeV2: true })
    const { container } = draw()
    await waitFor(() => expect(headingsIn(container).some((h) => /clubs, from/.test(h))).toBe(true))
    const names = headingsIn(container)
    expect(names).not.toContain('News')
    expect(names.findIndex((h) => /Where do you want to start/.test(h)) + 1).toBe(names.findIndex((h) => /clubs, from/.test(h)))
  })

  it('asks for each list once and hands it to every part that reads it', async () => {
    setSwitches({ homeV2: true })
    draw()
    await waitFor(() => expect(screen.getAllByText(/Sample Champion/).length).toBeGreaterThan(0))
    expect(api.clearinghouse).toHaveBeenCalledTimes(1)
    expect(api.champions).toHaveBeenCalledTimes(1)
    expect(api.clubs).toHaveBeenCalledTimes(1)
    expect(api.posts).toHaveBeenCalledTimes(1)
  })

  it('gives the trust line the live club and champion counts without a second fetch', async () => {
    setSwitches({ homeV2: true })
    const { container } = draw()
    await waitFor(() => expect(container.querySelector('[data-trust="champions"]')).not.toBeNull())
    expect(container.querySelector('[data-trust="clubs"]')?.textContent).toContain('25+')
    expect(api.champions).toHaveBeenCalledTimes(1)
  })

  it('has no second search box: the top section carries the only one', async () => {
    setSwitches({ homeV2: true })
    const { container } = draw()
    await waitFor(() => expect(container.querySelector('[data-slot="home-top"]')).not.toBeNull())
    expect(container.querySelectorAll('[role="search"]').length).toBe(1)
  })
})

describe('the calendar and its states', () => {
  it('asks for the whole upcoming calendar, not the home view, so every count reads all the events', async () => {
    setSwitches({ homeV2: true })
    draw()
    await waitFor(() => expect(api.clearinghouse).toHaveBeenCalled())
    expect(api.clearinghouse).toHaveBeenCalledWith(true, undefined)
  })

  it('draws the top section at once with a loading panel, before the calendar answers', async () => {
    api.clearinghouse.mockReturnValue(new Promise(() => undefined))
    setSwitches({ homeV2: true })
    const { container } = draw()
    expect(screen.getByRole('heading', { level: 1, name: 'Find your next game in Louisiana.' })).toBeTruthy()
    expect(container.querySelector('[data-slot="home-hero-search"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="glass-panel"][aria-busy="true"]')).not.toBeNull()
    expect(container.textContent).not.toContain('Nothing on the calendar')
  })

  it('says the calendar could not be loaded in the panel, the list and the weekend card, never "nothing on the calendar"', async () => {
    api.clearinghouse.mockRejectedValue(new Error('500'))
    setSwitches({ homeV2: true })
    const { container } = draw()
    await waitFor(() => expect(container.textContent).toContain('The calendar could not be loaded right now.'))
    const text = container.textContent ?? ''
    expect(text).toContain('The calendar could not be loaded.')
    expect(text).toContain('The calendar could not be loaded')
    expect(text).not.toContain('Nothing on the calendar')
    expect(text).not.toContain('No tournaments on')
  })
})

describe('the homepage with homeV2 off', () => {
  it('is the page it has been: the old hero, the search band, News, the list, and no new band', async () => {
    setSwitches({})
    const { container } = draw()
    await waitFor(() => expect(headingsIn(container).length).toBeGreaterThan(0))
    expect(container.querySelector('[data-slot="home-top"]')).toBeNull()
    expect(container.querySelector('[data-slot="home-trust-line"]')).toBeNull()
    expect(headingsIn(container).some((h) => /clubs, from/.test(h))).toBe(false)
    expect(api.champions).not.toHaveBeenCalled()
    expect(api.clubs).not.toHaveBeenCalled()
    expect(api.posts).toHaveBeenCalledWith(3)
    expect(api.clearinghouse).toHaveBeenCalledWith(true, 'home')
  })

  it('lets one part switch work alone: the Clubs map on its own appears after the list', async () => {
    setSwitches({ homeClubsV2: true })
    const { container } = draw()
    await waitFor(() => expect(headingsIn(container).some((h) => /clubs, from/.test(h))).toBe(true))
    expect(container.querySelector('[data-slot="home-top"]')).toBeNull()
    expect(api.clubs).toHaveBeenCalledTimes(1)
  })
})
