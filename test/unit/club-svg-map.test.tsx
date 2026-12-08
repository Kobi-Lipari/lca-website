// @vitest-environment jsdom
// test/unit/club-svg-map.test.tsx
//
// The Clubs page's map (decision 120), drawn on the Tournaments map's own base
// map with no maps key and no map service:
// - the Clubs page draws it and no longer asks for the Google script, with
//   or without a maps key;
// - each club with a point is a button named for its club and town, 44
//   pixels, in the list's order; a club with no point is under "Not shown on
//   the map", each a button that selects it;
// - pressing a pin selects its club and a card opens with its name, town,
//   meeting times, a link to its page and directions; Escape or Close closes
//   it, deselects the club and gives the focus back to the pin; a club picked
//   from outside (the list beside the map) opens the same card;
// - the selected pin is pressed in the page's own marks (gold, larger), the
//   club under the pointer is lifted, and "Show all clubs" appears while one
//   is selected;
// - clubs too close to tell apart are one stack with a count, whose press
//   opens no card, and a stack that cannot come apart lists its clubs;
// - "You are here" is drawn once the visitor's place is known.
// Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ClubSvgMap } from '@/areas/clubs/components/ClubSvgMap'
import type { MapClub } from '@/areas/clubs/components/LCAMap'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const CLUBS: MapClub[] = [
  { id: 'c-br', name: 'Fixture Baton Rouge Chess Club', city: 'Baton Rouge', color: '#3366aa', meeting_schedule: 'Tuesdays at 6 PM', latitude: 30.4515, longitude: -91.1871 },
  { id: 'c-mo', name: 'Fixture Monroe Knights', city: 'Monroe', color: '#aa3366', meeting_schedule: 'Saturdays at 10 AM', latitude: 32.5093, longitude: -92.1193 },
  { id: 'c-b2', name: 'Fixture Baton Rouge Rooks', city: 'Baton Rouge', color: null, meeting_schedule: null, latitude: 30.4516, longitude: -91.1872 },
  { id: 'c-none', name: 'Fixture Nowhere Chess', city: 'Nowhere', color: null, meeting_schedule: 'Sundays', latitude: null, longitude: null },
]

function draw(over: Partial<React.ComponentProps<typeof ClubSvgMap>> = {}) {
  const onSelect = vi.fn()
  const view = render(<MemoryRouter><ClubSvgMap clubs={CLUBS} onSelect={onSelect} frame="state" {...over} /></MemoryRouter>)
  return { onSelect, view }
}
const map = () => screen.getByRole('group', { name: 'Club map' })
const pins = () => within(map()).getAllByRole('button').filter((b) => b.hasAttribute('data-pin'))
const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

describe('what the Clubs page asks for', () => {
  it('draws its map from the shared base map and asks for no maps script', () => {
    const page = read('src/pages/ClubsPage.tsx')
    expect(page).toContain("import('@/areas/clubs/components/ClubSvgMap')")
    expect(page).not.toMatch(/LCAMap|loadMapsScript|VITE_GOOGLE_MAPS/)
    const mapFile = read('src/areas/clubs/components/ClubSvgMap.tsx')
    expect(mapFile).toContain("from '@/components/map/MapSurface'")
    expect(mapFile).not.toMatch(/loadMapsScript|maps\.googleapis|VITE_GOOGLE_MAPS/)
    expect(read('src/areas/events/components/TournamentMap.tsx')).toContain("from '@/components/map/MapSurface'")
  })

  it('draws no Google script, and no key hint, with no maps key', () => {
    draw()
    expect(document.querySelector('script[data-lca-maps]')).toBeNull()
    expect(screen.queryByText(/VITE_GOOGLE_MAPS_API_KEY/)).toBeNull()
  })
})

describe('the pins', () => {
  it('draws a button for each club with a point, named for its club and town, 44 pixels', () => {
    draw({ clubs: CLUBS.slice(0, 2), frame: 'clubs' })
    expect(pins().map((p) => p.getAttribute('aria-label')).sort()).toEqual([
      'Fixture Baton Rouge Chess Club, Baton Rouge',
      'Fixture Monroe Knights, Monroe',
    ])
    expect(pins().every((p) => p.style.width === '44px' && p.style.height === '44px' && p.getAttribute('aria-haspopup') === 'dialog')).toBe(true)
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeTruthy()
  })

  it('lists a club with no point under "Not shown on the map", each a button that selects it', () => {
    const { onSelect } = draw()
    const note = screen.getByText('Not shown on the map').parentElement as HTMLElement
    const button = within(note).getByRole('button', { name: 'Fixture Nowhere Chess (Nowhere)' })
    fireEvent.click(button)
    expect(onSelect).toHaveBeenCalledWith('c-none')
  })

  it('says nothing about a missing list when every club has a point', () => {
    draw({ clubs: CLUBS.slice(0, 2) })
    expect(screen.queryByText('Not shown on the map')).toBeNull()
  })
})

describe('a pin\'s card', () => {
  it('selects the club from its pin, and a card shows its name, town, meeting times, page and directions', () => {
    const { onSelect, view } = draw({ clubs: CLUBS.slice(0, 2), frame: 'clubs' })
    fireEvent.click(screen.getByRole('button', { name: 'Fixture Monroe Knights, Monroe' }))
    expect(onSelect).toHaveBeenCalledWith('c-mo')
    // The page answers by passing the selection back.
    view.rerender(<MemoryRouter><ClubSvgMap clubs={CLUBS.slice(0, 2)} selectedId="c-mo" onSelect={onSelect} frame="clubs" /></MemoryRouter>)
    const card = screen.getByRole('dialog', { name: 'Fixture Monroe Knights' })
    expect(within(card).getByRole('heading', { name: 'Fixture Monroe Knights' })).toBeTruthy()
    expect(within(card).getByText('Monroe, LA')).toBeTruthy()
    expect(within(card).getByText('Saturdays at 10 AM')).toBeTruthy()
    expect(within(card).getByRole('link', { name: /View club page/ }).getAttribute('href')).toBe('/clubs/c-mo')
    expect(within(card).getByRole('link', { name: /Directions/ }).getAttribute('href')).toContain('destination=32.5093,-92.1193')
    expect(screen.getByRole('button', { name: 'Fixture Monroe Knights, Monroe' }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: /Show all clubs/ })).toBeTruthy()
  })

  it('closes on Escape, deselecting the club and giving the focus back to its pin, and from Close too', async () => {
    const { onSelect } = draw({ clubs: CLUBS.slice(0, 2), selectedId: 'c-mo', frame: 'clubs' })
    const pin = screen.getByRole('button', { name: 'Fixture Monroe Knights, Monroe' })
    const card = screen.getByRole('dialog')
    fireEvent.keyDown(within(card).getByRole('link', { name: /View club page/ }), { key: 'Escape' })
    expect(onSelect).toHaveBeenLastCalledWith(null)
    await waitFor(() => expect(document.activeElement).toBe(pin))
    fireEvent.click(within(card).getByRole('button', { name: 'Close' }))
    expect(onSelect).toHaveBeenCalledTimes(2)
  })

  it('opens the same card for a club picked from the list beside the map, with no card before', () => {
    const { view } = draw({ clubs: CLUBS.slice(0, 2), frame: 'clubs' })
    expect(screen.queryByRole('dialog')).toBeNull()
    view.rerender(<MemoryRouter><ClubSvgMap clubs={CLUBS.slice(0, 2)} selectedId="c-br" frame="clubs" /></MemoryRouter>)
    expect(screen.getByRole('dialog', { name: 'Fixture Baton Rouge Chess Club' })).toBeTruthy()
  })

  it('shows a club with no meeting times without a gap, and the club under the pointer lifted', () => {
    draw({ clubs: [CLUBS[2]], selectedId: 'c-b2', hoveredId: 'c-b2', frame: 'clubs' })
    const card = screen.getByRole('dialog')
    expect(within(card).queryByText(/AM|PM/)).toBeNull()
    expect(within(card).getByRole('link', { name: /View club page/ })).toBeTruthy()
  })

  it('joins two clubs a street apart into one stack with a count, whose list picks either club since it cannot come apart', () => {
    const { onSelect } = draw({ frame: 'state' })
    const stack = pins().find((p) => /nearby club/.test(p.getAttribute('aria-label') ?? ''))!
    expect(stack.getAttribute('aria-label')).toBe('Fixture Baton Rouge Chess Club, Baton Rouge and 1 nearby club, 2 clubs')
    fireEvent.click(stack)
    const list = screen.getByRole('dialog', { name: 'Clubs close together' })
    expect(within(list).getByRole('heading', { name: '2 clubs close together' })).toBeTruthy()
    fireEvent.click(within(list).getByRole('button', { name: /Fixture Baton Rouge Rooks/ }))
    expect(onSelect).toHaveBeenCalledWith('c-b2')
  })
})

describe('the visitor\'s place', () => {
  it('draws "You are here" once the place is known, and not before', () => {
    const { view } = draw({ frame: 'clubs' })
    expect(screen.queryByRole('img', { name: 'You are here' })).toBeNull()
    view.rerender(<MemoryRouter><ClubSvgMap clubs={CLUBS} userLocation={{ lat: 30.2, lng: -91.0 }} frame="clubs" /></MemoryRouter>)
    expect(screen.getByRole('img', { name: 'You are here' })).toBeTruthy()
  })
})
