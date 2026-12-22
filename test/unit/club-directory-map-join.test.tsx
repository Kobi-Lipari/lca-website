// @vitest-environment jsdom
//
// Marks that join on the directory's map (decision 18, choice 12 of pull
// request 159) as the visitor meets them, on the provider's map with its
// script stood in for and its projection held in the test, and on the
// stand-in with its sheet's size held in the test:
// - the focus is never dropped to the page when the mark that has it goes: a
//   pin let go that joins a circle hands it to the circle, a circle drawn
//   under a new key as it takes in an earlier club keeps it, and a circle
//   split as the map zooms in hands it to the pin of its first club;
// - a joined circle opened stays open as the map zooms in, and closes into
//   one circle again as the map zooms out, on both maps.
// Every club and name here is made up; the towns are real.
import './holdLookOff'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiClubDirectoryItem } from '@/areas/clubs/api'
import { STAND_IN_FLAG } from '@/areas/clubs/directoryPins'

const { ClubDirectory } = await import('@/areas/clubs/components/ClubDirectory')

function row(id: string, name: string, city: string, point: [number, number]): ApiClubDirectoryItem {
  return {
    id, name, city, meeting_schedule: 'Mondays at 7:00 PM.', color: null, image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
    slug: `${id}-slug`, statement: 'Mondays at 7:00 PM.', description: null, point: { latitude: point[0], longitude: point[1] },
    weekend_play: false, scholastic_friendly: false,
  }
}

const SHREVE = row('c-shreve', 'Example Chess Club of Shreveport', 'Shreveport', [32.52, -93.75])
const BOSSIER = row('c-bossier', 'Example Chess Club of Bossier City', 'Bossier City', [32.516, -93.73])
/** Seventeen hundredths of a degree north of Shreveport, and before Bossier City from A to Z. */
const BENTON = row('c-benton', 'Example Chess Club of Benton', 'Benton', [32.69, -93.74])
const LAFAYETTE = row('c-laf', 'Example Chess Club of Lafayette', 'Lafayette', [30.22, -92.02])

/** The pixels a degree is worth in the made-up projection, which the test turns up as the made-up map zooms in, and where the point of Shreveport sits. */
const view = { scale: 100, x: 500, y: 300 }

class FakeLatLng {
  constructor(public latitude: number, public longitude: number) {}
}
const overlays: Array<{ draw(): void }> = []
class FakeMap {
  addListener() { return { remove() {} } }
  fitBounds() {}
  panTo() {}
  getZoom() { return 7 }
  setZoom() {}
}
class FakeOverlay {
  constructor() { overlays.push(this) }
  draw() {}
  setMap() { this.draw() }
  getProjection() {
    return { fromLatLngToContainerPixel: (at: FakeLatLng) => ({ x: Math.round((at.longitude + 93.75) * view.scale + view.x), y: Math.round((32.52 - at.latitude) * view.scale + view.y) }) }
  }
}

beforeEach(() => {
  Object.assign(view, { scale: 100, x: 500, y: 300 })
  overlays.length = 0
  Element.prototype.scrollIntoView = () => {}
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1000)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => 780)
  window.google = { maps: { Map: FakeMap, OverlayView: FakeOverlay, LatLng: FakeLatLng, event: { addListenerOnce: () => ({ remove() {} }) } } } as never
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'example-key')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (window as { google?: unknown }).google
})

async function drawn(clubs: ApiClubDirectoryItem[]) {
  render(<MemoryRouter initialEntries={['/clubs']}><ClubDirectory clubs={clubs} /></MemoryRouter>)
  const map = await screen.findByRole('group', { name: 'Map of the clubs' })
  await screen.findByRole('button', { name: /Example Chess Club of Lafayette/ })
  return map
}
/** The map moves: the projection is read again, as on each zoom and each pan. */
function moved(scale: number) {
  view.scale = scale
  act(() => overlays.forEach((o) => o.draw()))
}
const focused = () => document.activeElement?.getAttribute('data-circle') ?? document.activeElement?.getAttribute('data-pin') ?? document.activeElement?.tagName
const pin = (map: HTMLElement, id: string) => map.querySelector<HTMLElement>(`[data-pin="${id}"]`)
const circle = (map: HTMLElement) => map.querySelector<HTMLElement>('[data-circle]:not([aria-label*="Lafayette"])')

describe('the focus, as marks join and split', () => {
  it('goes to the circle a pin joins once it is let go, never to the page', async () => {
    const map = await drawn([SHREVE, BOSSIER, LAFAYETTE])
    // Zoomed in, the two are pins; the pressed one stays a pin as the map zooms out, and joins once it is let go.
    moved(5000)
    act(() => pin(map, 'c-bossier')!.focus())
    fireEvent.click(pin(map, 'c-bossier')!)
    // With clubsStickyMap on, a pin's press puts the focus on its card's link; this case follows the focus a pin holds, so the pin takes it back.
    expect(focused()).toBe('A')
    act(() => pin(map, 'c-bossier')!.focus())
    moved(100)
    expect(pin(map, 'c-bossier')!.getAttribute('aria-pressed')).toBe('true')
    expect(focused()).toBe('c-bossier')
    fireEvent.click(pin(map, 'c-bossier')!)
    expect(pin(map, 'c-bossier')).toBeNull()
    expect(focused()).toBe('group:c-bossier')
  })

  it('stays on a circle drawn under a new key as it takes in a club that comes before its first', async () => {
    const map = await drawn([SHREVE, BOSSIER, BENTON, LAFAYETTE])
    // At 1000 pixels a degree Shreveport and Bossier City are one circle and Benton, 170 pixels north, its own pin.
    moved(1000)
    expect(circle(map)!.getAttribute('data-circle')).toBe('group:c-bossier')
    act(() => circle(map)!.focus())
    // Zoomed out, Benton joins, and the circle's key is Benton's, which comes first from A to Z.
    moved(100)
    expect(circle(map)!.getAttribute('aria-label')).toBe('3 clubs close together, show each')
    expect(focused()).toBe('group:c-benton')
  })

  it('goes to the pin of the circle\'s first club as the circle splits on a zoom in', async () => {
    const map = await drawn([SHREVE, BOSSIER, LAFAYETTE])
    act(() => circle(map)!.focus())
    expect(focused()).toBe('group:c-bossier')
    moved(5000)
    expect(circle(map)).toBeNull()
    expect(focused()).toBe('c-bossier')
  })
})

describe('an opened joined circle and the zoom', () => {
  it('on the provider\'s map: stays open as the map zooms in, and closes into one circle again as it zooms out', async () => {
    const map = await drawn([SHREVE, BOSSIER, LAFAYETTE])
    fireEvent.click(circle(map)!)
    expect(circle(map)).toBeNull()
    expect(pin(map, 'c-shreve')).not.toBeNull()
    // A little closer, where the two would still join: open still.
    moved(150)
    expect(circle(map)).toBeNull()
    expect(pin(map, 'c-bossier')).not.toBeNull()
    // Back out: the two would join again, so the circle closes.
    moved(100)
    expect(circle(map)!.getAttribute('aria-label')).toBe('2 clubs close together, show each')
    expect(pin(map, 'c-shreve')).toBeNull()
    // Opened again and zoomed far in and back out, it closes again.
    fireEvent.click(circle(map)!)
    moved(5000)
    moved(100)
    expect(circle(map)).not.toBeNull()
  })

  it('on the stand-in: stays open as the sheet grows, and closes into one circle again as it shrinks', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '')
    vi.stubEnv('MODE', 'a11y')
    ;(window as unknown as Record<string, unknown>)[STAND_IN_FLAG] = true
    // The sheet's size, which the test changes and then tells the page of, as a browser's resize does.
    const sheet = { width: 1000, height: 600 }
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => sheet.width)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => sheet.height)
    const watchers: Array<() => void> = []
    vi.stubGlobal('ResizeObserver', class { constructor(seen: () => void) { watchers.push(seen) } observe() {} disconnect() {} })
    const resized = (width: number) => {
      sheet.width = width
      act(() => watchers.forEach((seen) => seen()))
    }
    // Two made-up clubs a tenth of a degree apart: 20 pixels on a sheet 1000 wide, so their pins would touch.
    const pair = [row('c-one', 'Example East Club', 'Sample City', [31, -91.9]), row('c-two', 'Example West Club', 'Sample Town', [31, -92])]
    try {
      render(<MemoryRouter initialEntries={['/clubs']}><ClubDirectory clubs={pair} /></MemoryRouter>)
      const map = await screen.findByRole('group', { name: 'Map of the clubs' })
      expect(map.getAttribute('data-map')).toBe('stand-in')
      fireEvent.click(screen.getByRole('button', { name: '2 clubs close together, show each' }))
      expect(map.querySelectorAll('[data-pin]')).toHaveLength(2)
      expect(focused()).toBe('c-one')
      resized(1100)
      expect(map.querySelectorAll('[data-pin]')).toHaveLength(2)
      resized(1000)
      expect(map.querySelectorAll('[data-pin]')).toHaveLength(0)
      expect(screen.getByRole('button', { name: '2 clubs close together, show each' })).toBeTruthy()
    } finally {
      delete (window as unknown as Record<string, unknown>)[STAND_IN_FLAG]
    }
  })
})
