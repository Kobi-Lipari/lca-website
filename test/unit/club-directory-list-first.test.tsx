// @vitest-environment jsdom
//
// The Clubs directory with the clubsListFirst switch (src/areas/clubs/components/ClubDirectory.tsx), below 640 pixels: it
// opens on the list, with one row of the field and Near me and one row of List, Map and the menu of the order and the
// filters; Map shows the map under the same controls; the line "Press Near me, or type a place" shows only while Nearest is
// chosen and no place is set. With the switch off, or from 640 pixels up, the page is as it was. Every club here is made up.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiClubDirectoryItem } from '@/areas/clubs/api'
import { STAND_IN_FLAG } from '@/areas/clubs/directoryPins'

const flags = vi.hoisted(() => ({ clubsListFirst: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, { get: (target, key) => (key === 'clubsListFirst' ? flags.clubsListFirst : Reflect.get(target, key)) }),
  }
})

const { ClubDirectory } = await import('@/areas/clubs/components/ClubDirectory')

const club = (id: string, name: string, city: string, point: [number, number]): ApiClubDirectoryItem => ({
  id, name, city, meeting_schedule: 'Tuesdays at 7:00 PM.', color: '#1f4e79', image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
  slug: `${id}-slug`, statement: 'Tuesdays at 7:00 PM.', description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
})
const CLUBS = [club('c-a', 'Example Anvil Club', 'Example Village', [32.5, -92.1]), club('c-b', 'Example Bishops Club', 'Example City', [30.45, -91.18])]

/** A window of the given width, as the browser's media queries answer it (largest widths and smallest). */
function windowOf(width: number) {
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query)
    return { matches: max ? width <= Number(max[1]) : false, media: query, addEventListener() {}, removeEventListener() {} }
  }) as unknown as typeof window.matchMedia
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '')
  vi.stubEnv('MODE', 'a11y')
  ;(window as unknown as Record<string, unknown>)[STAND_IN_FLAG] = true
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  delete (window as unknown as Record<string, unknown>)[STAND_IN_FLAG]
  flags.clubsListFirst = false
})

const HINT = 'Press Near me, or type a place'
const draw = (path = '/clubs') => render(<MemoryRouter initialEntries={[path]}><ClubDirectory clubs={CLUBS} /></MemoryRouter>)

describe('clubsListFirst on, below 640 pixels', () => {
  beforeEach(() => {
    flags.clubsListFirst = true
    windowOf(390)
  })

  it('opens on the list with the field, Near me, List, Map and one menu', () => {
    const { container } = draw()
    expect(container.querySelector('[data-layout="list-first"]')!.getAttribute('data-view')).toBe('list')
    expect(screen.getByRole('textbox', { name: 'City, ZIP or club name' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Near me' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Map' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: 'A to Z · Filters' })).toBeTruthy()
    // The list is there, the map is not drawn, and neither is the sheet, "Show the list" or the old order row.
    expect(screen.getByRole('list', { name: 'Clubs, A to Z' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Map of the clubs' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Show the list' })).toBeNull()
    expect(screen.queryByText(HINT)).toBeNull()
  })

  it('shows the map under the same controls when Map is chosen, and the list again on List', async () => {
    const { container } = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Map' }))
    expect(container.querySelector('[data-layout="list-first"]')!.getAttribute('data-view')).toBe('map')
    expect(await screen.findByRole('group', { name: 'Map of the clubs' })).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Clubs, A to Z' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Near me' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'A to Z · Filters' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'List' }))
    expect(screen.getByRole('list', { name: 'Clubs, A to Z' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Map of the clubs' })).toBeNull()
  })

  it('goes back to the list at the club\'s card when a pin is pressed', async () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Map' }))
    fireEvent.click(within(await screen.findByRole('group', { name: 'Map of the clubs' })).getByRole('button', { name: 'Example Anvil Club, Example Village' }))
    expect(screen.getByRole('list', { name: 'Clubs, A to Z' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('link', { name: /Example Anvil Club/ }))
  })

  it('opens on the map when the address asks for it (#map)', async () => {
    draw('/clubs#map')
    expect(await screen.findByRole('group', { name: 'Map of the clubs' })).toBeTruthy()
  })

  it('says what to press only while Nearest is chosen and no place is set', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'A to Z · Filters' }))
    const sheet = screen.getByRole('dialog', { name: 'Order and filters' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Nearest' }))
    expect(screen.getByText(HINT)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nearest · Filters' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Nearest · Filters' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Order and filters' })).getByRole('button', { name: 'A to Z' }))
    expect(screen.queryByText(HINT)).toBeNull()
  })

  it('holds the order and the filters in the one menu', async () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'A to Z · Filters' }))
    const sheet = screen.getByRole('dialog', { name: 'Order and filters' })
    expect(within(sheet).getByRole('button', { name: 'A to Z' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(sheet).getByRole('button', { name: 'Nearest' })).toBeTruthy()
    expect(within(sheet).getByText('Region')).toBeTruthy()
    // The field's Help sentence, which the one-row field has no mark for, is in the menu.
    expect(within(sheet).getByText(/never leaves it/)).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: /North Louisiana/ }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('button', { name: 'A to Z · Filters · 1 on' })).toBeTruthy()
  })
})

describe('clubsListFirst off, or from 640 pixels up', () => {
  it('off, the phone keeps its sheet and its order row', () => {
    windowOf(390)
    const { container } = draw()
    expect(container.querySelector('[data-layout="list-first"]')).toBeNull()
    expect(container.querySelector('[data-layout="phone"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Show the list' })).toBeTruthy()
  })

  it('on, from 640 pixels up the page is as it was', () => {
    flags.clubsListFirst = true
    windowOf(700)
    const { container } = draw()
    expect(container.querySelector('[data-layout="list-first"]')).toBeNull()
    expect(container.querySelector('[data-layout="phone"]')).not.toBeNull()
  })
})
