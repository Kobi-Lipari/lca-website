// @vitest-environment jsdom
//
// The letter to chosen people's addresses as the site's own routes draw them (src/App.tsx): with mailOnePage on, its
// first address, /admin/mail/people, is sent on to the Email page's Write tab, where the letter is drawn; with the
// switch off, neither that address nor the Email page draws anything of the letter, and Group email is reached as
// before. The site's chrome is stood in for, as in club-confirm-page.test.tsx. Calls are answered through a stand-in for
// fetch. Every name and address here is made up.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ mailOnePage: true }))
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
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
vi.mock('@/components/layout/Navbar', () => ({ Navbar: () => null }))
vi.mock('@/components/layout/Footer', () => ({ Footer: () => null }))
vi.mock('@/components/AnnouncementBanner', () => ({ AnnouncementBanner: () => null }))
vi.mock('@/components/ImpersonationBanner', () => ({ ImpersonationBanner: () => null }))
vi.mock('@/components/auth/PasswordRecoveryRedirect', () => ({ PasswordRecoveryRedirect: () => null }))
// The letter's editor is the Newsletter page's, tested there; here a plain box stands in for it.
vi.mock('@/areas/admin/newsletter/LetterEditor', async () => {
  const { createElement } = await import('react')
  return { LetterEditor: () => createElement('textarea', { 'aria-label': 'The letter' }) }
})

const { default: App } = await import('@/App')

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 50)))

function Where() {
  const at = useLocation()
  return <p data-testid="where">{`${at.pathname}${at.search}`}</p>
}

const ADMIN = {
  user: { id: 'member-sample' }, session: null, role: 'lca_admin',
  member: { id: 'member-sample', role: 'lca_admin', club_id: null, full_name: 'Player One', email: 'player.one@example.org' },
  loading: false, memberLoading: false, seats: [], managedClubs: [], isBoardMember: false, assuranceLevel: 'aal2', mfaRequired: false,
  directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
} as unknown as AuthContextValue

function open(path: string) {
  render(
    <AuthContext.Provider value={ADMIN}>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <Where />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  flags.mailOnePage = true
  window.sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/admin/members') return new Response(JSON.stringify({ members: [] }), { status: 200 })
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('with mailOnePage on', () => {
  it('sends the letter\'s first address on to the Write tab, where the letter is drawn', async () => {
    open('/admin/mail/people')
    expect(await screen.findByRole('heading', { level: 2, name: 'A letter to chosen people' }, { timeout: 5000 })).toBeTruthy()
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail?tab=write&kind=people')
  })
})

describe('with mailOnePage off', () => {
  it('draws nothing of the letter at its first address, nor at the Write tab\'s', async () => {
    flags.mailOnePage = false
    for (const path of ['/admin/mail/people', '/admin/mail?tab=write&kind=people']) {
      open(path)
      await settle()
      await settle()
      expect(screen.queryByRole('heading', { name: 'A letter to chosen people' })).toBeNull()
      expect(screen.queryByRole('navigation', { name: 'Email' })).toBeNull()
      // The old address is not sent on to the letter.
      if (path === '/admin/mail/people') expect(screen.getByTestId('where').textContent).not.toContain('kind=people')
      cleanup()
    }
  })
})
