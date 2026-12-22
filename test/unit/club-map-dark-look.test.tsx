// @vitest-environment jsdom
//
// The Clubs maps on the provider's map, with its script stood in for: while the site is in dark mode the map is made in
// the dark style, and a change of Appearance while the page is open styles the same map again rather than making a new
// one. Covers a club's own map and the directory's. No request leaves the test; every club here is made up.
import './holdLookOff'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiClubDirectoryItem } from '@/areas/clubs/api'
import { MAP_STYLES, MAP_STYLES_DARK } from '@/areas/clubs/clubMap'
import { PIN_RING, PIN_RING_DARK, STAND_IN_FLAG } from '@/areas/clubs/directoryPins'

const look = vi.hoisted(() => ({ dark: false }))
vi.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: () => ({ appearance: look.dark ? 'dark' : 'light', dark: look.dark, setAppearance: () => {} }),
}))

const made: Array<{ styles: unknown }> = []
const restyled: unknown[] = []
class FakeMap {
  constructor(_el: unknown, options: { styles: unknown }) { made.push({ styles: options.styles }) }
  setOptions(options: { styles: unknown }) { restyled.push(options.styles) }
  addListener() { return { remove() {} } }
  fitBounds() {}
  panTo() {}
  getZoom() { return 7 }
  setZoom() {}
}
class FakeMarker {
  constructor(public options: unknown) {}
  setMap() {}
  addListener() {}
  setIcon() {}
  setZIndex() {}
  getPosition() { return { lat: 0, lng: 0 } }
}
class FakeOverlay {
  draw() {}
  setMap() { this.draw() }
  getProjection() { return { fromLatLngToContainerPixel: () => ({ x: 100, y: 100 }) } }
}

const { LCAMap } = await import('@/areas/clubs/components/LCAMap')
const { ClubDirectory } = await import('@/areas/clubs/components/ClubDirectory')

beforeEach(() => {
  look.dark = false
  made.length = 0
  restyled.length = 0
  Element.prototype.scrollIntoView = () => {}
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  const maps = {
    Map: FakeMap, Marker: FakeMarker, OverlayView: FakeOverlay, LatLng: class { constructor(public lat: number, public lng: number) {} },
    LatLngBounds: class { extend() {} getCenter() { return { lat: 0, lng: 0 } } },
    InfoWindow: class { addListener() {} close() {} setContent() {} open() {} },
    Size: class { constructor(public w: number, public h: number) {} }, Point: class { constructor(public x: number, public y: number) {} },
    event: { addListenerOnce: () => ({ remove: () => {} }) },
  }
  window.google = { maps } as never
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'example-key')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  delete window.google
})

describe('a club\'s own map', () => {
  const draw = () => <LCAMap mode="single" clubName="Example Chess Club" location={{ lat: 30.1, lng: -91.2 }} height={200} />

  it('is made in the light style in the light look, and is not styled again while the look stays', () => {
    const view = render(draw())
    view.rerender(draw())
    expect(made.map((m) => m.styles)).toEqual([MAP_STYLES])
    expect(restyled).toEqual([])
  })

  it('is made in the dark style in dark mode', () => {
    look.dark = true
    render(draw())
    expect(made.map((m) => m.styles)).toEqual([MAP_STYLES_DARK])
  })

  it('is styled again, not made again, when Appearance changes while the page is open', () => {
    const view = render(draw())
    look.dark = true
    view.rerender(draw())
    look.dark = false
    view.rerender(draw())
    expect(made).toHaveLength(1)
    expect(restyled).toEqual([MAP_STYLES_DARK, MAP_STYLES])
  })
})

describe('the directory\'s map', () => {
  const club = (id: string, name: string, city: string, point: [number, number]): ApiClubDirectoryItem => ({
    id, name, city, meeting_schedule: 'Mondays at 7:00 PM.', color: null, image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
    slug: `${id}-slug`, statement: 'Mondays at 7:00 PM.', description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
  })
  const draw = () => <MemoryRouter initialEntries={['/clubs']}><ClubDirectory clubs={[club('c-a', 'Example Anvil Club', 'Example Village', [32.5, -92.1])]} /></MemoryRouter>

  it('is made in the dark style in dark mode, and styled again when Appearance changes', async () => {
    look.dark = true
    const view = render(draw())
    await screen.findByRole('group', { name: 'Map of the clubs' })
    await waitFor(() => expect(made).toHaveLength(1))
    expect(made.map((m) => m.styles)).toEqual([MAP_STYLES_DARK])
    look.dark = false
    await act(async () => { view.rerender(draw()) })
    expect(made).toHaveLength(1)
    expect(restyled).toEqual([MAP_STYLES])
  })
})

describe('the stand-in sheet and the selected pin\'s ring', () => {
  beforeEach(() => {
    delete window.google
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '')
    vi.stubEnv('MODE', 'a11y')
    ;(window as unknown as Record<string, unknown>)[STAND_IN_FLAG] = true
  })
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>)[STAND_IN_FLAG]
  })
  const club = (id: string, name: string, city: string, point: [number, number]): ApiClubDirectoryItem => ({
    id, name, city, meeting_schedule: 'Mondays at 7:00 PM.', color: null, image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
    slug: `${id}-slug`, statement: 'Mondays at 7:00 PM.', description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
  })
  const draw = () => <MemoryRouter initialEntries={['/clubs']}><ClubDirectory clubs={[club('c-a', 'Example Anvil Club', 'Example Village', [32.5, -92.1])]} /></MemoryRouter>

  it.each([
    [false, '#f2efe6', PIN_RING],
    [true, '#1f2c4a', PIN_RING_DARK],
  ] as const)('with dark %s the sheet is %s and the selected ring is %s', async (dark, paper, ring) => {
    look.dark = dark
    render(draw())
    const map = await screen.findByRole('group', { name: 'Map of the clubs' })
    expect(map.querySelector('[data-map-paper]')!.getAttribute('fill')).toBe(paper)
    fireEvent.click(within(map).getByRole('button', { name: 'Example Anvil Club, Example Village' }))
    expect(map.querySelector('[data-ring]')!.getAttribute('stroke')).toBe(ring)
  })
  it.each([
    [false, ['#1a2744', '#ffffff'], ['#ffffff', '#1a2744']],
    [true, ['#ffffff', '#1a2744'], ['none', '#ffffff']],
  ] as const)('with dark %s a pin that states its times is drawn %j and one that does not %j, so solid still reads as solid', async (dark, [solidFill, solidStroke], [hollowFill, hollowStroke]) => {
    look.dark = dark
    const rows = [
      club('c-a', 'Example Anvil Club', 'Example Village', [32.5, -92.1]),
      { ...club('c-b', 'Example Bishops Club', 'Example Port', [30.45, -91.18]), statement: null, description: 'A made-up club.' },
    ]
    render(<MemoryRouter initialEntries={['/clubs']}><ClubDirectory clubs={rows} /></MemoryRouter>)
    const map = await screen.findByRole('group', { name: 'Map of the clubs' })
    const solid = map.querySelector('[data-pin="c-a"] path')!
    const hollow = map.querySelector('[data-pin="c-b"] path')!
    expect([solid.getAttribute('fill'), solid.getAttribute('stroke')]).toEqual([solidFill, solidStroke])
    expect([hollow.getAttribute('fill'), hollow.getAttribute('stroke')]).toEqual([hollowFill, hollowStroke])
  })
})
