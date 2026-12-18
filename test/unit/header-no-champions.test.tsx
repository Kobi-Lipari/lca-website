// @vitest-environment jsdom
//
// The navy header's bar with the headerNoChampions switch: Tournaments, Clubs, Scholastic, News, Membership and About,
// with no Champions link, on every page and on the home page's tall size. The champions page stays reachable from the
// footer and the Menu sheet, and on its own pages the bar marks About, the section the page is in. Off, the bar is as it was.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ headerNoChampions: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      newNav: true,
      newLook: true,
      navyFamily: true,
      get headerNoChampions() {
        return flags.headerNoChampions
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { Navbar } = await import('@/components/layout/Navbar')
const { Footer } = await import('@/components/layout/Footer')
const { DECLARED_SWITCHES } = await import('@/lib/features')

const visitor = {
  user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: null, mfaRequired: false, directedTournaments: [], directedTournamentIds: [], loading: false,
  memberLoading: false, registrations: [], signOut: async () => {},
} as unknown as AuthContextValue

function draw(node: React.ReactNode, path = '/tournaments') {
  return render(
    <AuthContext.Provider value={visitor}>
      <MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>
    </AuthContext.Provider>,
  )
}

function windowOf(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    return { matches: min ? width >= Number(min[1]) : false, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false }
  })
}

const rowWords = (header: HTMLElement): string[] =>
  [...within(header).getByRole('navigation', { name: 'Main' }).querySelectorAll('a, button')].map((el) => el.textContent?.trim() ?? '')

beforeEach(() => {
  flags.headerNoChampions = false
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('headerNoChampions', () => {
  it('ships off', () => {
    expect(DECLARED_SWITCHES.headerNoChampions).toBe(false)
  })

  it('off, the bar lists Champions after News', () => {
    windowOf(1280)
    const { container } = draw(<Navbar />)
    expect(rowWords(container.querySelector<HTMLElement>('[data-slot="family-header"]')!)).toEqual(['Tournaments', 'Clubs', 'Scholastic', 'News', 'Champions', 'Membership', 'About'])
  })

  describe('on', () => {
    beforeEach(() => {
      flags.headerNoChampions = true
    })

    it.each([1024, 1280, 1440, 1536])('the bar has the other six sections in order at %s pixels', (width) => {
      windowOf(width)
      const { container } = draw(<Navbar />)
      const header = container.querySelector<HTMLElement>('[data-slot="family-header"]')!
      expect(rowWords(header)).toEqual(['Tournaments', 'Clubs', 'Scholastic', 'News', 'Membership', 'About'])
      expect(within(header).queryByRole('link', { name: 'State champions' })).toBeNull()
      expect(within(header).getByRole('link', { name: 'Log in' })).toBeTruthy()
      expect(within(header).getByRole('link', { name: /^Join/ })).toBeTruthy()
    })

    it('the home page\'s tall size leaves Champions out too, so the bar reads the same everywhere', () => {
      windowOf(1280)
      const { container } = draw(<Navbar />, '/')
      const header = container.querySelector<HTMLElement>('[data-slot="family-header"]')!
      expect(header.getAttribute('data-size')).toBe('tall')
      expect(rowWords(header)).toEqual(['Tournaments', 'Clubs', 'Scholastic', 'News', 'Membership', 'About'])
    })

    it.each(['/champions', '/about/champions'])('on %s the bar marks About, the section the page is in', (path) => {
      windowOf(1280)
      draw(<Navbar />, path)
      expect(screen.getByRole('button', { name: 'About' }).getAttribute('aria-current')).toBe('page')
    })

    it('the footer still links to the champions page', () => {
      windowOf(1280)
      const { container } = draw(<Footer />)
      expect(container.querySelector('a[href="/champions"], a[href="/about/champions"]')).not.toBeNull()
    })
  })
})
