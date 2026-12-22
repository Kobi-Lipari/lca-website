// @vitest-environment jsdom
//
// The Clubs directory with the clubsStickyMap switch (src/areas/clubs/components/ClubDirectory.tsx): the page held to the
// same centered width as Tournaments, the list column 380 to 420 pixels, the map column sticky under the header and as
// tall as the window allows (never under 420 pixels), and a pin's press moving the focus to its club's card. With the
// switch off the page is as it was. Every club here is made up.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiClubDirectoryItem } from '@/areas/clubs/api'
import { STAND_IN_FLAG } from '@/areas/clubs/directoryPins'

const flags = vi.hoisted(() => ({ clubsStickyMap: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, { get: (target, key) => (key === 'clubsStickyMap' ? flags.clubsStickyMap : Reflect.get(target, key)) }),
  }
})

const { ClubDirectory } = await import('@/areas/clubs/components/ClubDirectory')

const club = (id: string, name: string, city: string, point: [number, number]): ApiClubDirectoryItem => ({
  id, name, city, meeting_schedule: 'Tuesdays at 7:00 PM.', color: '#1f4e79', image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
  slug: `${id}-slug`, statement: 'Tuesdays at 7:00 PM.', description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
})
const CLUBS = [club('c-a', 'Example Anvil Club', 'Example Village', [32.5, -92.1]), club('c-b', 'Example Bishops Club', 'Example City', [30.45, -91.18])]

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '')
  vi.stubEnv('MODE', 'a11y')
  ;(window as unknown as Record<string, unknown>)[STAND_IN_FLAG] = true
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  delete (window as unknown as Record<string, unknown>)[STAND_IN_FLAG]
  flags.clubsStickyMap = false
})

async function draw() {
  const view = render(<MemoryRouter initialEntries={['/clubs']}><ClubDirectory clubs={CLUBS} /></MemoryRouter>)
  const map = await screen.findByRole('group', { name: 'Map of the clubs' })
  return { view, map }
}

const layout = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-slot="club-directory"] > div:last-of-type')!
const grid = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-slot="club-directory"] [class*="grid-cols-1"][class*="gap-6"]')!

describe('clubsStickyMap on', () => {
  beforeEach(() => { flags.clubsStickyMap = true })

  it('holds the page to the width Tournaments has, centered', async () => {
    const { view } = await draw()
    expect(layout(view.container).className).toContain('max-w-6xl')
    expect(layout(view.container).className).not.toContain('1480')
  })

  it('gives the list column 380 to 420 pixels from 1024 pixels up', async () => {
    const { view } = await draw()
    expect(grid(view.container).className).toContain('lg:grid-cols-[minmax(380px,420px)_minmax(0,1fr)]')
  })

  it('keeps the map column sticky under the header, as tall as the window allows and never under 420 pixels, with the legend under it', async () => {
    const { view, map } = await draw()
    const sticky = map.parentElement!.parentElement!
    expect(sticky.className).toContain('lg:sticky')
    expect(sticky.className).toContain('lg:top-[calc(var(--header-h,4rem)+1rem)]')
    expect(map.parentElement!.className).toContain('lg:h-[max(420px,calc(100dvh-var(--header-h,4rem)-5rem))]')
    expect(map.parentElement!.className).toContain('h-[420px]')
    // The legend line stays in the sticky column, under the map.
    expect(within(sticky).getByText(/Solid pin: meeting times listed/)).toBeTruthy()
    expect(view.container.querySelector('#map')).toBeTruthy()
  })

  it('moves the focus to the club\'s card, as well as bringing it into view, when its pin is pressed', async () => {
    const { map } = await draw()
    fireEvent.click(within(map).getByRole('button', { name: 'Example Anvil Club, Example Village' }))
    const link = screen.getByRole('link', { name: /Example Anvil Club/ })
    expect(document.activeElement).toBe(link)
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('still lights a pin from its card\'s hover or focus', async () => {
    const { map } = await draw()
    const link = screen.getByRole('link', { name: /Example Bishops Club/ })
    fireEvent.mouseEnter(link)
    expect(map.querySelector('[data-pin="c-b"]')!.getAttribute('data-lifted')).toBe('true')
    fireEvent.mouseLeave(link)
    fireEvent.focus(link)
    expect(map.querySelector('[data-pin="c-b"]')!.getAttribute('data-lifted')).toBe('true')
  })
})

describe('clubsStickyMap off', () => {
  it('is the page as it was: the 1480 pixel width, the 460 pixel list column, the old sticky height and no move of the focus', async () => {
    const { view, map } = await draw()
    expect(layout(view.container).className).toContain('max-w-[1480px]')
    expect(grid(view.container).className).toContain('lg:grid-cols-[460px_minmax(0,1fr)]')
    expect(map.parentElement!.parentElement!.className).toContain('lg:top-20')
    expect(map.parentElement!.className).toContain('lg:h-[min(780px,calc(100vh-7rem))]')
    fireEvent.click(within(map).getByRole('button', { name: 'Example Anvil Club, Example Village' }))
    expect(document.activeElement).not.toBe(screen.getByRole('link', { name: /Example Anvil Club/ }))
  })
})
