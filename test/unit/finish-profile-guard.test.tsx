// @vitest-environment jsdom
//
// The route guard for "Finish your profile" (decision 103):
// src/components/auth/profileStep.ts, which ProtectedRoute and
// RoleProtectedRoute share, and the two routes themselves, drawn in a memory
// router with the sign-in context stood in for. An account made ahead by
// Admin's "Add past members" carries the placeholder name; with memberImport
// on, such a member is sent to /finish-profile from any protected page, and
// never with the switch off, while impersonating, or for anyone else. Every
// person here is made up.
import './holdLookOff'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PAST_MEMBER_NAME, needsProfile } from '@domain/members/pastMember'

const flags = vi.hoisted(() => ({ memberImport: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'memberImport' ? flags.memberImport : Reflect.get(target, key)),
    }),
  }
})

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', () => ({ updateMe: vi.fn() }))
vi.mock('@/areas/membership/components/UscfSearchInput', () => ({ default: () => null }))

interface StandInMember {
  id: string
  full_name: string
  role: string
  guardian_id?: string | null
  club_id?: string | null
}
const auth = vi.hoisted(() => ({
  value: {} as Record<string, unknown>,
}))
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => auth.value }))

const { profileStep, returnPath, FINISH_PROFILE_PATH } = await import('@/components/auth/profileStep')
const { ProtectedRoute } = await import('@/components/auth/ProtectedRoute')
const { RoleProtectedRoute } = await import('@/components/auth/RoleProtectedRoute')
const { FinishProfilePage } = await import('@/pages/FinishProfilePage')

const IMPORTED: StandInMember = { id: 'fx-imported', full_name: PAST_MEMBER_NAME, role: 'member' }
const NAMED: StandInMember = { id: 'fx-named', full_name: 'Player One', role: 'member' }

function signedIn(member: StandInMember | null, over: Record<string, unknown> = {}) {
  auth.value = {
    user: { id: member?.id ?? 'fx-user' },
    member,
    role: member?.role ?? 'member',
    loading: false,
    memberLoading: false,
    impersonating: null,
    directedTournamentIds: [],
    managedClubs: [],
    seats: [],
    mfaRequired: false,
    refreshMember: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    ...over,
  }
}

beforeEach(() => {
  flags.memberImport = true
})
afterEach(() => {
  cleanup()
})

describe('needsProfile', () => {
  it('is true only for the placeholder name', () => {
    expect(needsProfile({ full_name: PAST_MEMBER_NAME })).toBe(true)
    expect(needsProfile({ full_name: 'Player One' })).toBe(false)
    expect(needsProfile({ full_name: '' })).toBe(false)
    expect(needsProfile({ full_name: PAST_MEMBER_NAME.toLowerCase() })).toBe(false)
    expect(needsProfile({ full_name: ` ${PAST_MEMBER_NAME}` })).toBe(false)
  })

  it('is false with no member', () => {
    expect(needsProfile(null)).toBe(false)
    expect(needsProfile(undefined)).toBe(false)
  })
})

describe('profileStep', () => {
  const state = (member: StandInMember | null, over: { memberLoading?: boolean; impersonating?: unknown } = {}) => ({
    member,
    memberLoading: false,
    impersonating: null,
    ...over,
  })

  it('goes on with the switch off, whatever the member', () => {
    flags.memberImport = false
    expect(profileStep(state(IMPORTED))).toBe('go-on')
    expect(profileStep(state(NAMED))).toBe('go-on')
    expect(profileStep(state(null))).toBe('go-on')
    expect(profileStep(state(null, { memberLoading: true }))).toBe('go-on')
  })

  it('waits with the switch on while the record is on its way and there is no member', () => {
    expect(profileStep(state(null, { memberLoading: true }))).toBe('wait')
  })

  it('goes on with no member and nothing loading', () => {
    expect(profileStep(state(null))).toBe('go-on')
  })

  it('sends a member with the placeholder name, role member and no guardian to finish', () => {
    expect(profileStep(state(IMPORTED))).toBe('finish')
    expect(profileStep(state({ ...IMPORTED, guardian_id: null }))).toBe('finish')
  })

  it('decides on a record in hand while it is read again', () => {
    expect(profileStep(state(IMPORTED, { memberLoading: true }))).toBe('finish')
    expect(profileStep(state(NAMED, { memberLoading: true }))).toBe('go-on')
  })

  it('goes on while impersonating', () => {
    expect(profileStep(state(IMPORTED, { impersonating: { id: 'fx-other' } }))).toBe('go-on')
    expect(profileStep(state(null, { memberLoading: true, impersonating: { id: 'fx-other' } }))).toBe('go-on')
  })

  it('goes on while an impersonation is starting: the stash is written before the session changes hands', () => {
    sessionStorage.setItem('lca_impersonation_target', JSON.stringify({ id: 'fx-other' }))
    try {
      expect(profileStep(state(IMPORTED))).toBe('go-on')
    } finally {
      sessionStorage.removeItem('lca_impersonation_target')
    }
    expect(profileStep(state(IMPORTED))).toBe('finish')
    // The key is the one the sign-in context writes.
    expect(readFileSync(join(__dirname, '../../src/contexts/AuthContext.tsx'), 'utf8')).toContain("const IMPERSONATION_TARGET_KEY = 'lca_impersonation_target'")
  })

  it('goes on for any other role', () => {
    for (const role of ['club_rep', 'lca_admin', 'tournament_director', 'guest']) {
      expect(profileStep(state({ ...IMPORTED, role }))).toBe('go-on')
    }
  })

  it('goes on for a child, who has a guardian', () => {
    expect(profileStep(state({ ...IMPORTED, guardian_id: 'fx-guardian' }))).toBe('go-on')
  })

  it('goes on for a real name', () => {
    expect(profileStep(state(NAMED))).toBe('go-on')
  })
})

describe('returnPath', () => {
  it('keeps a path on this site, with its query', () => {
    expect(returnPath('/tournaments/x?y=1')).toBe('/tournaments/x?y=1')
    expect(returnPath('/dashboard')).toBe('/dashboard')
  })

  it('refuses a protocol-relative address', () => {
    expect(returnPath('//evil.example')).toBe('/dashboard')
  })

  it('refuses an absolute address', () => {
    expect(returnPath('https://x')).toBe('/dashboard')
    expect(returnPath('javascript:alert(1)')).toBe('/dashboard')
  })

  it('refuses a slash and a backslash, which a browser reads as two slashes', () => {
    expect(returnPath('/\\x')).toBe('/dashboard')
  })

  it('refuses the step itself, with a query or below it', () => {
    expect(returnPath('/finish-profile')).toBe('/dashboard')
    expect(returnPath('/finish-profile?a=1')).toBe('/dashboard')
    expect(returnPath('/finish-profile/more')).toBe('/dashboard')
    expect(returnPath(FINISH_PROFILE_PATH)).toBe('/dashboard')
  })

  it('keeps a path that only starts with the same letters', () => {
    expect(returnPath('/finish-profiles')).toBe('/finish-profiles')
  })

  it('refuses what is not a string, or has no leading slash', () => {
    expect(returnPath(undefined)).toBe('/dashboard')
    expect(returnPath(null)).toBe('/dashboard')
    expect(returnPath(42)).toBe('/dashboard')
    expect(returnPath('')).toBe('/dashboard')
    expect(returnPath('dashboard')).toBe('/dashboard')
  })
})

/** Writes out where the page is and what it was handed. */
function Where({ name }: { name: string }) {
  const location = useLocation()
  const from = (location.state as { from?: unknown } | null)?.from
  return (
    <div>
      <p data-testid="page">{name}</p>
      <output data-testid="where">{`${location.pathname}${location.search}`}</output>
      <output data-testid="from">{typeof from === 'string' ? from : ''}</output>
    </div>
  )
}

const page = () => screen.getByTestId('page').textContent
const where = () => screen.getByTestId('where').textContent
const from = () => screen.getByTestId('from').textContent

function drawProtected(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/dashboard" element={<ProtectedRoute><Where name="Dashboard" /></ProtectedRoute>} />
        <Route path="/tournaments/:id" element={<ProtectedRoute><Where name="Tournament" /></ProtectedRoute>} />
        <Route path="/finish-profile" element={<ProtectedRoute finishingProfile><Where name="Finish" /></ProtectedRoute>} />
        <Route path="/login" element={<Where name="Login" />} />
      </Routes>
    </MemoryRouter>,
  )
}

function drawRoles(path: string, roles: string[] = ['member', 'lca_admin']) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/dashboard" element={<RoleProtectedRoute roles={roles as never}><Where name="Dashboard" /></RoleProtectedRoute>} />
        <Route path="/finish-profile" element={<Where name="Finish" />} />
        <Route path="/login" element={<Where name="Login" />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  it('sends an imported member from /dashboard to /finish-profile, handing on where they were going', () => {
    signedIn(IMPORTED)
    drawProtected('/dashboard')
    expect(page()).toBe('Finish')
    expect(where()).toBe('/finish-profile')
    expect(from()).toBe('/dashboard')
  })

  it('hands on the query of the page too', () => {
    signedIn(IMPORTED)
    drawProtected('/tournaments/x?y=1')
    expect(where()).toBe('/finish-profile')
    expect(from()).toBe('/tournaments/x?y=1')
  })

  it('shows the page with the switch off', () => {
    flags.memberImport = false
    signedIn(IMPORTED)
    drawProtected('/dashboard')
    expect(page()).toBe('Dashboard')
  })

  it('shows the page to a member with a real name', () => {
    signedIn(NAMED)
    drawProtected('/dashboard')
    expect(page()).toBe('Dashboard')
  })

  it('shows the loading line, and sends nobody anywhere, while the record is on its way', () => {
    signedIn(null, { memberLoading: true })
    drawProtected('/dashboard')
    expect(screen.getByText('Loading...')).toBeTruthy()
    expect(screen.queryByTestId('page')).toBeNull()
  })

  it('never sends a person away while impersonating', () => {
    signedIn(IMPORTED, { impersonating: { id: 'fx-imp' } })
    drawProtected('/dashboard')
    expect(page()).toBe('Dashboard')
  })

  it('leaves a club rep, an admin and a child where they are', () => {
    for (const member of [
      { ...IMPORTED, role: 'club_rep' },
      { ...IMPORTED, role: 'lca_admin' },
      { ...IMPORTED, guardian_id: 'fx-guardian' },
    ]) {
      signedIn(member)
      const { unmount } = drawProtected('/dashboard')
      expect(page()).toBe('Dashboard')
      unmount()
    }
  })

  it('still sends a signed-out visitor to log in', () => {
    signedIn(null, { user: null })
    drawProtected('/dashboard')
    expect(page()).toBe('Login')
    expect(from()).toBe('/dashboard')
  })

  it('draws the step itself for the imported member, with no redirect from it', () => {
    signedIn(IMPORTED)
    drawProtected('/finish-profile')
    expect(page()).toBe('Finish')
    expect(where()).toBe('/finish-profile')
  })
})

describe('RoleProtectedRoute', () => {
  it('sends an imported member to /finish-profile, handing on where they were going', () => {
    signedIn(IMPORTED)
    drawRoles('/dashboard')
    expect(page()).toBe('Finish')
    expect(where()).toBe('/finish-profile')
    expect(from()).toBe('/dashboard')
  })

  it('shows the page with the switch off', () => {
    flags.memberImport = false
    signedIn(IMPORTED)
    drawRoles('/dashboard')
    expect(page()).toBe('Dashboard')
  })

  it('shows the page to a member with a real name', () => {
    signedIn(NAMED)
    drawRoles('/dashboard')
    expect(page()).toBe('Dashboard')
  })

  it('shows the loading line while the record is on its way', () => {
    signedIn(null, { memberLoading: true })
    drawRoles('/dashboard')
    expect(screen.getByText('Loading...')).toBeTruthy()
    expect(screen.queryByTestId('page')).toBeNull()
  })

  it('never sends a person away while impersonating', () => {
    signedIn(IMPORTED, { impersonating: { id: 'fx-imp' } })
    drawRoles('/dashboard')
    expect(page()).toBe('Dashboard')
  })

  it('leaves a club rep, an admin and a child where the roles rule puts them, never at the step', () => {
    for (const member of [
      { ...IMPORTED, role: 'club_rep' },
      { ...IMPORTED, role: 'lca_admin' },
      { ...IMPORTED, guardian_id: 'fx-guardian' },
    ]) {
      signedIn(member)
      const { unmount } = drawRoles('/dashboard', ['member', 'club_rep', 'lca_admin'])
      expect(page()).toBe('Dashboard')
      unmount()
    }
  })
})

describe('no loop', () => {
  /** The guarded dashboard and the real step, as App.tsx draws them. */
  function drawBoth(path: string | { pathname: string; state?: unknown }) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/dashboard" element={<ProtectedRoute><Where name="Dashboard" /></ProtectedRoute>} />
          <Route path="/tournaments/:id" element={<ProtectedRoute><Where name="Tournament" /></ProtectedRoute>} />
          <Route path="/finish-profile" element={<ProtectedRoute finishingProfile><FinishProfilePage /></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('keeps a member who needs the step on the step', () => {
    signedIn(IMPORTED)
    drawBoth({ pathname: '/finish-profile', state: { from: '/dashboard' } })
    expect(screen.getByRole('heading', { name: 'Finish your profile' })).toBeTruthy()
  })

  it('lands an imported member on the step, once, from a protected page', () => {
    signedIn(IMPORTED)
    drawBoth('/dashboard')
    expect(screen.getByRole('heading', { name: 'Finish your profile' })).toBeTruthy()
  })

  it('sends a member who does not need it on to the page they were going to', () => {
    signedIn(NAMED)
    drawBoth({ pathname: '/finish-profile', state: { from: '/tournaments/x?y=1' } })
    expect(page()).toBe('Tournament')
    expect(where()).toBe('/tournaments/x?y=1')
  })

  it('sends a member who does not need it to the dashboard when nothing says where', () => {
    signedIn(NAMED)
    drawBoth('/finish-profile')
    expect(page()).toBe('Dashboard')
    expect(where()).toBe('/dashboard')
  })

  it('sends a member on to the dashboard rather than to an address off this site', () => {
    signedIn(NAMED)
    drawBoth({ pathname: '/finish-profile', state: { from: '//evil.example' } })
    expect(where()).toBe('/dashboard')
  })

  it('sends a member on to the dashboard rather than back to the step itself', () => {
    signedIn(NAMED)
    drawBoth({ pathname: '/finish-profile', state: { from: '/finish-profile' } })
    expect(where()).toBe('/dashboard')
  })

  it('sends a member with the switch off on, since nobody needs the step then', () => {
    flags.memberImport = false
    signedIn(IMPORTED)
    drawBoth({ pathname: '/finish-profile', state: { from: '/dashboard' } })
    expect(page()).toBe('Dashboard')
  })
})
