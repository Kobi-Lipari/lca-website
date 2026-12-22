// @vitest-environment jsdom
//
// The full colour logo's two places on the site's pages with quietHeader on, when no page header carries it: the foot of
// every page, at 128 pixels (88 on a phone, beside the name in words), and About LCA, at 160 pixels beside "Who we are".
// With quietHeader off neither is drawn: the footer keeps its 180 and 64 pixel logo, and About its plate in the header.
import { act, cleanup, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ quietHeader: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      newNav: true,
      newLook: true,
      navyFamily: true,
      pageHeaderSeal: true,
      get quietHeader() { return flags.quietHeader },
    },
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/events/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/events/api')>()),
  getChampions: async () => ({ champions: [] }),
}))

const { Footer } = await import('@/components/layout/Footer')
const { AboutPage } = await import('@/pages/AboutPage')

const visitor = {
  user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: null, mfaRequired: false, directedTournaments: [], directedTournamentIds: [], loading: false,
  memberLoading: false, registrations: [], signOut: async () => {},
} as unknown as AuthContextValue

/** A window of the given width, as the browser's media queries answer it. */
function windowOf(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    return {
      matches: min ? width >= Number(min[1]) : false, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }
  })
}

async function draw(node: ReactNode, path: string): Promise<HTMLElement> {
  let container!: HTMLElement
  await act(async () => {
    container = render(<AuthContext.Provider value={visitor}><MemoryRouter initialEntries={[path]}>{node}</MemoryRouter></AuthContext.Provider>).container
  })
  return container
}

const size = (img: Element | null) => [img?.getAttribute('width'), img?.getAttribute('height')]

beforeEach(() => {
  flags.quietHeader = true
  windowOf(1280)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the footer', () => {
  it('has the full logo at 128 pixels on a wide window, and at 88 beside the name on a phone', async () => {
    const wide = (await draw(<Footer />, '/')).querySelector('[data-slot="footer-logo"]')!
    expect(size(wide.querySelector('img[data-slot="lca-logo"]'))).toEqual(['128', '128'])
    expect(wide.textContent).toBe('')
    cleanup()
    windowOf(390)
    const phone = (await draw(<Footer />, '/')).querySelector('[data-slot="footer-logo"]')!
    expect(size(phone.querySelector('img[data-slot="lca-logo"]'))).toEqual(['88', '88'])
    expect(phone.textContent).toBe('Louisiana Chess Association')
  })

  it('keeps the size it has today with quietHeader off', async () => {
    flags.quietHeader = false
    expect(size((await draw(<Footer />, '/')).querySelector('[data-slot="footer-logo"] img'))).toEqual(['180', '180'])
  })
})

describe('About LCA', () => {
  it('has the full logo once, beside "Who we are", and none in its header', async () => {
    const page = await draw(<AboutPage />, '/about')
    const logos = page.querySelectorAll('img[data-slot="lca-logo"]')
    expect(logos).toHaveLength(1)
    expect(size(logos[0])).toEqual(['160', '160'])
    expect(logos[0].getAttribute('alt')).toBe('Louisiana Chess Association')
    const mat = logos[0].closest('[data-slot="lca-logo-mat"]')!
    expect(mat.parentElement!.nextElementSibling?.querySelector('h2')?.textContent).toBe('Who we are')
    expect(page.querySelector('[data-slot="page-seal"]')).toBeNull()
  })

  it('has it on the plate in the header alone with quietHeader off', async () => {
    flags.quietHeader = false
    const page = await draw(<AboutPage />, '/about')
    expect(page.querySelectorAll('[data-slot="page-seal"] img')).toHaveLength(1)
    expect(page.querySelector('[data-slot="lca-logo-mat"]')).toBeNull()
  })
})
