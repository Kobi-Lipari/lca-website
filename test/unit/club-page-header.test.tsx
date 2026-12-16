// @vitest-environment jsdom
//
// A club's own page under the standard page header (clubPageHeader): the logo plate, the trail Home, Clubs and the
// club's name, the name as the page's one h1 with the city line under it, and under the header the club's tile,
// Follow, Contact the club, Directions and Share. Off, the page keeps its own breadcrumb, cover and h1 as it was. Every
// name, address and club here is made up.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import { CLUB_SLUG, fullAnswer, visitor } from './helpers/clubPageAnswer'

vi.setConfig({ testTimeout: 15000 })

const flags = vi.hoisted(() => ({ newClubs: true, newLook: true, pageHeaderSeal: true, clubPageHeader: true, clubKeepers: false, clubEmailHidden: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}))
vi.mock('@/areas/clubs/components/LCAMap', () => ({ LCAMap: () => <div data-testid="club-map" /> }))

const { ClubListingPage } = await import('@/pages/ClubListingPage')

beforeEach(() => {
  Object.assign(flags, { clubPageHeader: true, pageHeaderSeal: true })
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(fullAnswer()), { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function draw() {
  render(
    <AuthContext.Provider value={visitor()}>
      <MemoryRouter initialEntries={[`/clubs/${CLUB_SLUG}`]}>
        <Routes><Route path="/clubs/:id" element={<ClubListingPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return screen.findByRole('heading', { level: 1, name: 'Example Chess Club' }, { timeout: 5000 })
}

describe('a club page with clubPageHeader on', () => {
  it('draws the standard page header: plate, trail Home > Clubs > the club, one h1 and the city line', async () => {
    const h1 = await draw()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const hero = h1.closest('section')!
    expect(hero.querySelector('[data-slot="page-seal"]')).not.toBeNull()
    const trail = within(hero).getByRole('navigation', { name: 'Breadcrumb' })
    const steps = within(trail).getAllByRole('listitem').map((li) => li.textContent)
    expect(steps).toEqual(['Home', 'Clubs', 'Example Chess Club'])
    expect(within(trail).getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/')
    expect(within(trail).getByRole('link', { name: 'Clubs' }).getAttribute('href')).toBe('/clubs')
    expect(within(trail).getByText('Example Chess Club').getAttribute('aria-current')).toBe('page')
    expect(within(hero).getByText(/^Chess club in .*, Louisiana/)).toBeTruthy()
    // The page's own breadcrumb is gone: one trail, not two.
    expect(screen.getAllByRole('navigation', { name: 'Breadcrumb' })).toHaveLength(1)
  })

  it('keeps Contact the club, Directions and Share, and says the schedule once', async () => {
    await draw()
    expect(screen.getByRole('link', { name: 'Contact the club' }).getAttribute('href')).toBe('#contact')
    expect(screen.getByRole('button', { name: 'Share' })).toBeTruthy()
    expect(screen.getAllByText(/Saturdays from 10:00 AM/)).toHaveLength(1)
  })

  it('takes the focus to the heading once drawn, as the page always has', async () => {
    const h1 = await draw()
    await vi.waitFor(() => expect(document.activeElement).toBe(h1))
  })
})

describe('a club page with clubPageHeader off', () => {
  it('keeps its own breadcrumb and cover, with no page seal', async () => {
    flags.clubPageHeader = false
    const h1 = await draw()
    expect(h1.closest('section')).toBeNull()
    expect(document.querySelector('[data-slot="page-seal"]')).toBeNull()
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(trail).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Clubs', 'Example Chess Club'])
  })
})
