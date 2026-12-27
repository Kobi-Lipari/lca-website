// @vitest-environment jsdom
//
// The homepage's Clubs, Champions and Membership bands (spec 5.7 to 5.9):
// each draws today's band with its switch off and the new one with it on.
import './holdChampionsPageOff'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiClubListItem } from '@/areas/clubs/api'
import type { ApiChampion } from '@/areas/events/api'

const flags = vi.hoisted(() => ({ homeChampionsV2: false, homeMembershipV2: false, homeClubsV2: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: Object.defineProperties({ ...real.FEATURES }, {
      homeChampionsV2: { get: () => flags.homeChampionsV2, enumerable: true },
      homeMembershipV2: { get: () => flags.homeMembershipV2, enumerable: true },
      homeClubsV2: { get: () => flags.homeClubsV2, enumerable: true },
      // These bands are read in their fuller look; the lighter homepage's are read in home-lighter.test.tsx.
      homeLighter: { get: () => false, enumerable: true },
    }),
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const getClubs = vi.hoisted(() => vi.fn())
vi.mock('@/areas/clubs/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/clubs/api')>()), getClubs }))

const { ClubsMapBand } = await import('@/components/home/ClubsMapBand')
const { ChampionsBand } = await import('@/components/home/ChampionsBand')
const { MembershipBand, MembershipBandGate } = await import('@/components/home/MembershipBand')

afterEach(() => { cleanup(); flags.homeChampionsV2 = flags.homeMembershipV2 = flags.homeClubsV2 = false; getClubs.mockReset() })

const club = (id: string, city: string, region: string): ApiClubListItem => ({ id, name: `Club ${id}`, city, meeting_schedule: '', color: null, image_url: null, region })
const clubs = Array.from({ length: 27 }, (_, i) => club(String(i), i % 2 ? 'Shreveport' : 'Slidell', i % 2 ? 'North Louisiana' : 'New Orleans Metro'))
const champ = (year: number, name: string, notes: string | null = null): ApiChampion => ({
  id: `c${year}`, year, title: 'Louisiana State Champion', champion: name, notes, tournament_id: null, tournament_name: null, kind: 'state', photo_url: `/p/${year}.jpg`,
})
const rows = [champ(2026, 'Dr. Robert Forney'), champ(2025, 'Nicholas Matta', 'FIDE Master'), champ(1967, 'Jude Acers'), champ(1923, 'Carlos Torre Repetto'), champ(1955, 'Someone Else')]
const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)
const authOf = (over: object) => ({ user: null, member: null, memberLoading: false, ...over }) as unknown as AuthContextValue

describe('Clubs band', () => {
  it('draws the heading with the live count, five region rows and the map link', () => {
    inRouter(<ClubsMapBand clubs={clubs} />)
    expect(screen.getByRole('heading', { level: 2, name: '25+ clubs, from Shreveport to Slidell' })).toBeTruthy()
    expect(screen.getByText('Clubs', { selector: 'p' })).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByRole('link', { name: 'Open the club map' }).getAttribute('href')).toBe('/clubs#map')
    expect(screen.getByRole('img', { name: /Map of Louisiana/ })).toBeTruthy()
  })
  it('takes the club list from the site when none is handed in, and shows no count until it arrives', async () => {
    getClubs.mockResolvedValue(clubs)
    inRouter(<ClubsMapBand />)
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Clubs, from Shreveport to Slidell')
    expect(await screen.findByRole('heading', { level: 2, name: '25+ clubs, from Shreveport to Slidell' })).toBeTruthy()
  })
  it('keeps the plain heading when the list fails', async () => {
    getClubs.mockRejectedValue(new Error('no'))
    inRouter(<ClubsMapBand />)
    await Promise.resolve()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Clubs, from Shreveport to Slidell')
  })
})

describe('Champions band', () => {
  it('draws today\'s current champions with the switch off', () => {
    inRouter(<ChampionsBand rows={rows} now={new Date('2026-12-11')} />)
    expect(screen.getByRole('heading', { name: 'Current champions' })).toBeTruthy()
  })
  it('draws the honor roll with it on: four portraits, big years and decade links to the champions page', () => {
    flags.homeChampionsV2 = true
    inRouter(<ChampionsBand rows={rows} />)
    expect(screen.getByRole('heading', { level: 2, name: 'State champions' })).toBeTruthy()
    expect(screen.getByText('From 1915 to today')).toBeTruthy()
    const figures = screen.getAllByRole('figure')
    expect(figures.map((f) => f.textContent)).toEqual(['2026Dr. Robert Forney', '2025Nicholas Matta, FM', '1967Jude Acers', '1923Carlos Torre Repetto'])
    const nav = screen.getByRole('navigation', { name: 'State champions by decade' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['2020s', '1960s', '1950s', 'Earlier'])
    expect(links[0].getAttribute('href')).toBe('/about/champions#state-2020s')
  })
  it('draws the decade links alike, none underlined or bordered as a selected tab is, since none of them is the page the reader is on', () => {
    flags.homeChampionsV2 = true
    inRouter(<ChampionsBand rows={rows} />)
    const links = within(screen.getByRole('navigation', { name: 'State champions by decade' })).getAllByRole('link')
    expect(new Set(links.map((l) => l.className)).size).toBe(1)
    for (const link of links) {
      expect(link.className).not.toMatch(/border-b|(?<!hover:)underline|\bborder-gold\b/)
      expect(link.hasAttribute('aria-current')).toBe(false)
      // The one cue is the hover's underline, on every link alike.
      expect(link.className.split(/\s+/)).toContain('hover:underline')
      expect(link.className.split(/\s+/)).toContain('min-h-11')
    }
  })
  it('draws nothing with no state champions', () => {
    flags.homeChampionsV2 = true
    const { container } = inRouter(<ChampionsBand rows={[]} />)
    expect(container.textContent).toBe('')
  })
})

describe('champion portraits', () => {
  it('take the sized copies, not the full photograph', () => {
    flags.homeChampionsV2 = true
    const stored = [{ ...champ(2026, 'Dr. Robert Forney'), photo_url: '/champions/photos/state-2026-dr-robert-forney.jpg' }]
    const { container } = inRouter(<ChampionsBand rows={stored} />)
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toBe('/champions/photos/state-2026-dr-robert-forney-160x208.webp')
    expect(img.getAttribute('srcset')).toContain('state-2026-dr-robert-forney-320x416.webp 320w')
    expect(img.getAttribute('sizes')).toContain('45vw')
  })
})

describe('Membership band', () => {
  it('draws today\'s band with the switch off', () => {
    inRouter(<MembershipBand />)
    expect(screen.getByRole('heading', { name: 'Become an LCA member' })).toBeTruthy()
  })
  it('draws the compact band with it on: six benefits, four prices, Join LCA and Renew, no card', () => {
    flags.homeMembershipV2 = true
    const { container } = inRouter(<MembershipBand />)
    expect(screen.getByRole('heading', { level: 2, name: 'Join the Louisiana Chess Association' })).toBeTruthy()
    expect(screen.getAllByRole('listitem').filter((li) => li.textContent?.startsWith('✓'))).toHaveLength(6)
    expect(screen.getByText('A vote in LCA board elections')).toBeTruthy()
    for (const t of ['Adult18 and up$15 /yr', 'ScholasticKindergarten through grade 12$5 /yr', 'Senior65 and up$10 /yr', 'FamilyYou and up to 3 children$25 /yr']) {
      expect(screen.getAllByRole('listitem').some((li) => li.textContent === t), t).toBe(true)
    }
    expect(screen.getByRole('link', { name: 'See everything membership includes →' }).getAttribute('href')).toBe('/membership')
    expect(screen.getByRole('link', { name: 'Join LCA' }).getAttribute('href')).toBe('/membership')
    expect(screen.getByText(/Already a member\?/)).toBeTruthy()
    // With joinPath on, Renew opens the guided renewal.
    expect(screen.getByRole('link', { name: 'Renew' }).getAttribute('href')).toBe('/renew')
    expect(container.textContent).not.toMatch(/\bcards?\b|print|mailed|discount/i)
  })
  it('is hidden for a signed-in member whose membership is active, and shown signed out or after it lapses', () => {
    flags.homeMembershipV2 = true
    const gate = (a: object) => render(<AuthContext.Provider value={authOf(a)}><MemoryRouter><MembershipBandGate /></MemoryRouter></AuthContext.Provider>)
    gate({ user: { id: 'u' }, member: { membership_status: 'active' } })
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    cleanup()
    gate({ user: { id: 'u' }, memberLoading: true })
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    cleanup()
    gate({})
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy()
    cleanup()
    gate({ user: { id: 'u' }, member: { membership_status: 'expired' } })
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy()
  })
})
