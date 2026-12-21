// @vitest-environment jsdom
//
// The Clubs directory with clubCards (rows to scan: badge, name, town and short labels for when a club meets) and with
// clubsOwnMap (the site's own drawing of Louisiana, one numbered pin for each town, the street map a press away). Each
// works without the other, and with both off the page is as it was. Every club here is made up; the towns are real.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiClubDirectoryItem } from '@/areas/clubs/api'
import { STAND_IN_FLAG, pinsInOrder } from '@/areas/clubs/directoryPins'
import { clubMarkName, townPins } from '@/areas/clubs/clubTowns'
import { clusterPins } from '@/components/map/mapPlaces'

const flags = vi.hoisted(() => ({ clubCards: true, clubsOwnMap: true, clubsListFirst: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})

const { ClubDirectory } = await import('@/areas/clubs/components/ClubDirectory')

const club = (id: string, name: string, city: string, point: [number, number], statement: string | null): ApiClubDirectoryItem => ({
  id, name, city, meeting_schedule: statement, color: '#1f4e79', image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
  slug: `${id}-slug`, statement, description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
})
const CLUBS = [
  club('c-a', 'Example Anvil Club', 'Shreveport', [32.52, -93.75], 'Saturdays 10:00 AM at Example Library. Wednesdays 6:00 PM at Example Cafe.'),
  club('c-b', 'Example Bishops Club', 'Shreveport', [32.45, -93.72], null),
  club('c-c', 'Example Castles Club', 'Monroe', [32.51, -92.12], 'Meets monthly at Example Hall. Bring a board.'),
]

function windowOf(width: number) {
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query)
    return { matches: max ? width <= Number(max[1]) : false, media: query, addEventListener() {}, removeEventListener() {} }
  }) as unknown as typeof window.matchMedia
}
const standIn = (on: boolean) => {
  if (on) (window as unknown as Record<string, unknown>)[STAND_IN_FLAG] = true
  else delete (window as unknown as Record<string, unknown>)[STAND_IN_FLAG]
}

beforeEach(() => {
  Object.assign(flags, { clubCards: true, clubsOwnMap: true })
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '')
  vi.stubEnv('MODE', 'a11y')
  standIn(true)
  windowOf(1280)
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  standIn(false)
})

const draw = () => render(<MemoryRouter initialEntries={['/clubs']}><ClubDirectory clubs={CLUBS} /></MemoryRouter>)
const map = () => screen.findByRole('group', { name: 'Map of the clubs' })

describe('clubCards', () => {
  it('draws each club as one link: name, town and when it meets, with its badge', () => {
    draw()
    const list = screen.getByRole('list', { name: 'Clubs, A to Z' })
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'EAExample Anvil Club Shreveport Sat 10 AM Wed 6 PM',
      'EBExample Bishops Club Shreveport Ask for times',
      'ECExample Castles Club Monroe Meets monthly at Example Hall.',
    ])
    expect(within(list).getByRole('link', { name: 'Example Anvil Club Shreveport Sat 10 AM Wed 6 PM' }).getAttribute('href')).toBe('/clubs/c-a-slug')
  })

  it('says the count and order in a few words, with the help over the list behind the field\'s Help', () => {
    draw()
    expect(screen.getByText('3 clubs · A to Z')).toBeTruthy()
    // The Help's words are in the page while it is closed, hidden from everyone.
    expect(screen.getByText(/Know when a club meets\?/).closest('[hidden]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Help: City, ZIP or club name' }))
    expect(screen.getByText(/Know when a club meets\?/).closest('[hidden]')).toBeNull()
    expect(screen.getByText(/confirm before a first visit/)).toBeTruthy()
  })

  it('keeps that help in the order menu on a phone', () => {
    windowOf(390)
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'A to Z · Filters' }))
    expect(within(screen.getByRole('dialog', { name: 'Order and filters' })).getByText(/Know when a club meets\?/)).toBeTruthy()
  })

  it('off, draws the cards and the lines over the list as they were', () => {
    flags.clubCards = false
    draw()
    expect(document.querySelector('[data-slot="club-badge"]')).toBeNull()
    expect(screen.getByText(/^All 3 clubs, A to Z\./)).toBeTruthy()
    expect(screen.getByText(/Know when a club meets\?/)).toBeTruthy()
  })
})

describe('clubsOwnMap', () => {
  it('draws the state with a pin for each town, named for the town and its clubs', async () => {
    draw()
    const own = await map()
    expect(own.closest('[data-map="own"]')).not.toBeNull()
    expect(within(own).getByRole('button', { name: 'Shreveport, 2 clubs' }).textContent).toBe('2')
    expect(within(own).getByRole('button', { name: 'Monroe, 1 club' }).textContent).toBe('1')
    expect(screen.getByText('Each number is how many clubs are in that town. Press one to see them.')).toBeTruthy()
    // The street map waits until a town is in view.
    expect(within(own).queryByRole('button', { name: 'Street map' })).toBeNull()
  })

  it('needs no maps key: without one there is a map, and no Street map', async () => {
    standIn(false)
    draw()
    fireEvent.click(within(await map()).getByRole('button', { name: 'Shreveport, 2 clubs' }))
    const card = await screen.findByRole('dialog', { name: 'Clubs in Shreveport' })
    expect(within(card).queryByRole('button', { name: 'Street map' })).toBeNull()
    expect(screen.queryByText(/There is no map on this page/)).toBeNull()
  })

  it('lists a town\'s clubs on a press, with the focus on the first, and Escape gives it back to the pin', async () => {
    draw()
    const pin = within(await map()).getByRole('button', { name: 'Shreveport, 2 clubs' })
    fireEvent.click(pin)
    const card = await screen.findByRole('dialog', { name: 'Clubs in Shreveport' })
    const first = within(card).getByRole('button', { name: 'Example Anvil Club Sat 10 AM Wed 6 PM' })
    expect(within(card).getByRole('button', { name: 'Example Bishops Club Ask for times' })).toBeTruthy()
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Shreveport, 2 clubs'))
  })

  it('goes to the club\'s row when it is picked from the card', async () => {
    draw()
    fireEvent.click(within(await map()).getByRole('button', { name: 'Shreveport, 2 clubs' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Clubs in Shreveport' })).getByRole('button', { name: /Example Bishops Club/ }))
    await waitFor(() => expect(document.querySelector('[data-card="c-b"]')!.getAttribute('data-selected')).toBe('true'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens the street map from a town, and All of Louisiana goes back to the state with the focus on the map', async () => {
    draw()
    fireEvent.click(within(await map()).getByRole('button', { name: 'Shreveport, 2 clubs' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Clubs in Shreveport' })).getByRole('button', { name: 'Street map' }))
    const street = await map()
    expect(street.getAttribute('data-map')).toBe('stand-in')
    // The key under the map is the one for the pins it draws.
    expect(screen.getByText(/^Solid pin: meeting times listed/)).toBeTruthy()
    fireEvent.click(within(street).getByRole('button', { name: 'All of Louisiana' }))
    const own = await map()
    expect(own.closest('[data-map="own"]')).not.toBeNull()
    await waitFor(() => expect(own.contains(document.activeElement)).toBe(true))
    expect(screen.getByText(/^Each number is how many clubs/)).toBeTruthy()
  })

  it('off, draws the map it drew before', async () => {
    flags.clubsOwnMap = false
    draw()
    expect((await map()).getAttribute('data-map')).toBe('stand-in')
    expect(screen.getByText(/^Solid pin: meeting times listed/)).toBeTruthy()
  })
})

describe('townPins', () => {
  it('makes one pin per town, at the town where the table has it and in the middle of its clubs where it does not', () => {
    const towns = townPins(pinsInOrder([...CLUBS, club('c-x', 'Example Exiles Club', 'Nowhere Example', [30, -92], null), club('c-y', 'Example Yard Club', 'Nowhere Example', [31, -90], null)]))
    expect(towns.map((t) => [t.town.name, t.events.length])).toEqual([['Monroe', 1], ['Nowhere Example', 2], ['Shreveport', 2]])
    expect(towns[1].town).toMatchObject({ lat: 30.5, lng: -91 })
  })

  it('names a joined pin for its first town and how many are near it', () => {
    const near = townPins(pinsInOrder([CLUBS[0], club('c-z', 'Example Zugzwang Club', 'Bossier City', [32.516, -93.73], null)]))
    const [mark] = clusterPins(near, { k: 0.01, tx: 0, ty: 0 }, 40)
    expect(clubMarkName(mark)).toMatch(/^(Shreveport|Bossier City) and 1 nearby town, 2 clubs$/)
  })
})
