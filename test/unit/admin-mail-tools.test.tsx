// @vitest-environment jsdom
//
// Admin's page with the mail tools' switch, mailTools (decision 107), off and
// on, drawn alone under the two routes src/App.tsx gives it, with the
// signed-in person given to the auth context, the Media manager seat's answer
// handed down as the route hands it, and every call answered by a stand-in for
// fetch. mailLists is on, as it ships; mailTools is flipped through a getter
// on the mocked FEATURES, so both sides are drawn from the same code.
//
// - Off: the seat's holder whose role Admin does not let in has Group email
//   alone and is sent there from News posts; an LCA Observer who holds the
//   seat reads "View only, except the newsletter" and sees no New post or
//   Add banner, as before.
// - On: the seat's holder whose role Admin does not let in has News posts,
//   Group email and Site banners, and writes posts and banners; an LCA
//   Observer who holds the seat reads "View only, except the newsletter, News
//   posts and site banners" and writes posts and banners, with every other
//   section still view only; an LCA Observer without the seat and an LCA
//   admin see what they saw before.
// Every name and title here is made up but the seat's own, "Media manager".
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberRole } from '@/areas/admin/roles'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ mailTools: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      // mailOnePage and mailRequestsTab ship on; this file holds the pages and header as they are with them off.
      mailOnePage: false,
      mailRequestsTab: false,
      // Held off here since the switch-on of the mail archive: these cases are Admin's pages and tools without its row and link.
      // The archive's own reach is in test/unit/mail-archive-config.test.ts and the Your tools tests.
      mailArchive: false,
      // Held off here as the archive is: these cases are Admin's pages and tools without the Sponsors row. Who is shown it is in
      // test/unit/sponsor-managers-ui.test.tsx, and who may use it in test/integration/contracts/sponsor-managers.test.ts.
      sponsors: false,
      mailLists: true,
      get mailTools() {
        return flags.mailTools
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return {
    RichTextEditor: ({ content, onChange }: { content: string; onChange: (html: string) => void }) =>
      createElement('textarea', { 'aria-label': 'Message', value: content, onChange: (e: { target: { value: string } }) => onChange(e.target.value) }),
  }
})

const { AuthContext } = await import('@/contexts/auth-context')
const { AdminPage } = await import('@/pages/AdminPage')
const { MediaManagerAnswerContext } = await import('@/areas/admin/mediaManagerAnswer')

const MEDIA_MANAGER = 'media-manager'
const POST = {
  id: 'post-sample-1', slug: 'sample-post', title: 'Sample post', summary: 'Example words.', image_url: null, link_url: null, link_label: null,
  status: 'draft', pinned: 0, published_at: null, created_at: '2026-12-01 12:00:00', updated_at: '2026-12-01 12:00:00',
}
const BANNER = {
  id: 'ann-sample-1', enabled: 1, message: 'Sample banner words.', link_url: null, link_label: null, tone: 'gold', size: 'default',
  sort_order: 0, starts_at: null, ends_at: null, updated_at: '2026-12-01 12:00:00',
}

let seq = 0
function person(role: MemberRole, seats: string[] = []): AuthContextValue {
  const id = `member-sample-${++seq}`
  const held = seats.map((slug, i) => ({ id: `seat-sample-${seq}-${i}`, slug, role: slug === 'president' ? 'President' : 'Media manager', category: 'officer' as const, started_at: '2026-11-02 15:00:00' }))
  return {
    user: { id, email: `${id}@example.org`, user_metadata: { role } },
    session: { access_token: 'sample-token' },
    member: { id, email: `${id}@example.org`, full_name: 'Player One', role, club_id: null, membership_status: 'active' },
    role, seats: held, managedClubs: [], isBoardMember: held.length > 0,
    assuranceLevel: 'aal2', mfaRequired: false, refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [],
    loading: false, memberLoading: false, signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
  } as unknown as AuthContextValue
}

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>
}

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

async function admin(path: string, who: AuthContextValue, mediaManager: boolean) {
  await act(async () => {
    const page = (
      <MediaManagerAnswerContext.Provider value={{ asking: false, mediaManager, secondFactor: true }}>
        <AdminPage />
      </MediaManagerAnswerContext.Provider>
    )
    render(
      <AuthContext.Provider value={who}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/admin" element={page} />
            <Route path="/admin/:section" element={page} />
          </Routes>
          <Where />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  for (let i = 0; i < 5; i++) await settle()
}

const where = () => screen.getByTestId('where').textContent
const sections = () => within(screen.getByRole('navigation', { name: 'Admin sections' })).getAllByRole('link').map((l) => l.textContent?.trim())
/** Whether a button is drawn and can be pressed: not disabled itself nor inside a disabled fieldset. */
function pressable(name: string): boolean | null {
  const button = screen.queryByRole('button', { name }) as HTMLButtonElement | null
  if (!button) return null
  return !button.disabled && !button.closest('fieldset[disabled]')
}

beforeEach(() => {
  flags.mailTools = false
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.startsWith('/api/admin/posts')) return new Response(JSON.stringify({ posts: [POST] }), { status: 200 })
    if (url.startsWith('/api/admin/announcement')) return new Response(JSON.stringify({ announcements: [BANNER] }), { status: 200 })
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('with mailTools off, Admin is as before', () => {
  it('gives the seat\'s holder whose role Admin does not let in Group email alone, and sends them there from News posts', async () => {
    await admin('/admin/news', person('member', [MEDIA_MANAGER]), true)
    expect(where()).toBe('/admin/email')
    expect(sections()).toEqual(['Group email', 'Newsletter'])
  })

  it('reads "View only, except the newsletter" for an LCA Observer who holds the seat, with no New post or Add banner to press', async () => {
    const who = person('lca_observer', [MEDIA_MANAGER])
    await admin('/admin/news', who, true)
    expect(screen.getByText('View only, except the newsletter')).toBeTruthy()
    expect(pressable('New post')).toBeNull()
    cleanup()
    await admin('/admin/announcements', who, true)
    expect(pressable('Add banner')).toBe(false)
  })
})

describe('with mailTools on', () => {
  beforeEach(() => {
    flags.mailTools = true
  })

  it('gives the seat\'s holder whose role Admin does not let in News posts, Group email and Site banners, and lets them write each', async () => {
    const who = person('member', [MEDIA_MANAGER])
    await admin('/admin/news', who, true)
    expect(where()).toBe('/admin/news')
    expect(sections()).toEqual(['News posts', 'Group email', 'Newsletter', 'Site banners', 'Annual meeting'])
    expect(pressable('New post')).toBe(true)
    expect(screen.getByText('Sample post')).toBeTruthy()
    cleanup()
    await admin('/admin/announcements', who, true)
    expect(where()).toBe('/admin/announcements')
    expect(pressable('Add banner')).toBe(true)
    expect(screen.queryByText(/View only: you can see everything here/)).toBeNull()
    cleanup()
    await admin('/admin/members', who, true)
    expect(where()).toBe('/admin/email')
  })

  it('reads the longer badge for an LCA Observer who holds the seat, who writes posts and banners and nothing else', async () => {
    const who = person('lca_observer', [MEDIA_MANAGER])
    await admin('/admin/news', who, true)
    expect(screen.getByText('View only, except the newsletter, News posts and site banners')).toBeTruthy()
    expect(screen.getByText(/You can send the LCA newsletter, write News posts and site banners/)).toBeTruthy()
    expect(pressable('New post')).toBe(true)
    cleanup()
    await admin('/admin/announcements', who, true)
    expect(pressable('Add banner')).toBe(true)
    cleanup()
    await admin('/admin/board-seats', who, true)
    expect(screen.getByText(/View only: you can see everything here/)).toBeTruthy()
  })

  it('gives a member who holds the President seat and the Media manager seat News posts and Site banners beside Group email', async () => {
    await admin('/admin/news', person('member', ['president', MEDIA_MANAGER]), true)
    expect(where()).toBe('/admin/news')
    expect(sections()).toEqual(['News posts', 'Group email', 'Newsletter', 'Site banners', 'Annual meeting'])
    expect(pressable('New post')).toBe(true)
  })

  it('keeps an LCA Observer without the seat view only, and an LCA admin as before', async () => {
    await admin('/admin/news', person('lca_observer'), false)
    expect(screen.getByText('View only')).toBeTruthy()
    expect(pressable('New post')).toBeNull()
    cleanup()
    await admin('/admin/news', person('lca_admin'), false)
    expect(pressable('New post')).toBe(true)
    expect(screen.queryByText(/^View only/)).toBeNull()
  })
})
