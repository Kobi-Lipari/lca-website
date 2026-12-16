// @vitest-environment jsdom
//
// The navigation bar with mailOnePage on (part A of the one mail page), for
// every person in test/unit/fixtures/navPersonas.ts:
//
// - today's header: the account links Admin panel, Workspace, Board inbox,
//   Group email, Newsletter and My region's clubs leave the More menu and
//   the drawer, and the header's own link to /dashboard, "Profile" today,
//   reads "My LCA", in the bar and in the drawer, so there is one link to
//   My LCA and no second one under More
// - the new header's My LCA menu and the Menu sheet: the role rows and the
//   Admin row leave, and My LCA and Log out stay
// - with the switch off, today's header gives each person today's links, as
//   the list pins them, and the link to /dashboard reads "Profile"
//
// No call leaves the test: fetch is answered here.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { resolveRole } from '@/areas/admin/roles'
import { FEATURES } from '@/lib/features'
import { myLcaRows, navSheet } from '@/lib/nav'
import { TODAYS_ACCOUNT_LINKS, navPersonas, type NavPersona } from './fixtures/navPersonas'

const flags = vi.hoisted(() => ({ mailOnePage: true, newNav: false, newLook: false }))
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
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-your-tools-nav' } } }) } },
}))

const { Navbar } = await import('@/components/layout/Navbar')

/** Friday, October 23, 2026 at noon UTC: the day the persona list is worked out for here. */
const TODAY = new Date(Date.UTC(2026, 9, 23, 12))
const SIGNED_IN = navPersonas(TODAY).filter((p) => p.answers !== null)

/** The More menu's own association links, which come before any account link. */
const MORE = ['Governance', 'Scanner', 'State champions', 'Support']
/** Every account link today's header can show, the two mail links included. */
const TOOL_LINKS = [...TODAYS_ACCOUNT_LINKS, 'Group email', 'Newsletter']

beforeEach(() => {
  flags.mailOnePage = true
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = url.split('?')[0]
    // Nobody here holds the Media manager seat.
    if (path === '/api/me/media-manager') return new Response(JSON.stringify({ mediaManager: false, secondFactor: false }), { status: 200 })
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function authOf(person: NavPersona): AuthContextValue {
  const { me, mySeats } = person.answers!
  return {
    user: { id: person.user!.id, email: person.user!.email } as User,
    member: me.member,
    session: null,
    role: resolveRole(me.member.role),
    seats: mySeats.seats,
    managedClubs: mySeats.managedClubs,
    isBoardMember: person.holds!.isBoardMember,
    assuranceLevel: person.aal,
    mfaRequired: false,
    directedTournaments: me.directedTournaments,
    directedTournamentIds: me.directedTournaments.map((t) => t.id),
    loading: false,
    memberLoading: false,
    signOut: async () => {},
  } as unknown as AuthContextValue
}

/** The links to /dashboard in the bar and in the drawer, as "words href". */
type DashboardLinks = { bar: string[]; drawer: string[] }

/** The More menu's rows, the drawer's rows after its "More" label, and the links to /dashboard, today's header drawn for the person. */
function drawnLinks(person: NavPersona): { menu: string[]; drawer: string[]; dashboard: DashboardLinks } {
  render(
    <AuthContext.Provider value={authOf(person)}>
      <MemoryRouter initialEntries={['/']}><Navbar /></MemoryRouter>
    </AuthContext.Provider>,
  )
  const header = screen.getByRole('banner')
  const toDashboard = (root: Element) => [...root.querySelectorAll('a')].filter((a) => a.getAttribute('href') === '/dashboard' || a.getAttribute('href')?.startsWith('/dashboard?')).map((a) => `${a.textContent?.trim()} ${a.getAttribute('href')}`)
  const barLinks = toDashboard(header)
  fireEvent.click(within(header).getByRole('button', { name: 'More' }))
  const menu = within(within(header).getByRole('menu')).getAllByRole('menuitem').map((a) => a.textContent ?? '')
  fireEvent.click(within(header).getByRole('button', { name: 'Open menu' }))
  const drawerNav = header.querySelectorAll('nav')[1] as HTMLElement
  const drawer = [...drawerNav.querySelectorAll('a')].map((a) => a.textContent?.trim() ?? '')
  const links = { menu, drawer: drawer.slice(drawer.indexOf('Governance'), drawer.indexOf('Facebook')), dashboard: { bar: barLinks, drawer: toDashboard(drawerNav) } }
  cleanup()
  return links
}

describe('today\'s header with mailOnePage on', () => {
  it.each(SIGNED_IN.map((p) => [p.title, p] as const))('gives %s no tool link under More, and one link to My LCA in the bar and in the drawer', (_title, person) => {
    const { menu, drawer, dashboard } = drawnLinks(person)
    expect(menu).toEqual(MORE)
    expect(drawer).toEqual(MORE)
    for (const link of [...TOOL_LINKS, 'My LCA', 'Profile']) expect(menu, link).not.toContain(link)
    // The bar's link, before the drawer opens, is the one in the bar alone; the drawer's is its own.
    expect(dashboard.bar).toEqual(['My LCA /dashboard'])
    expect(dashboard.drawer).toEqual(['My LCA /dashboard'])
  })
})

describe('today\'s header with mailOnePage off', () => {
  it.each(SIGNED_IN.map((p) => [p.title, p] as const))('gives %s today\'s account links, as the list pins them', (_title, person) => {
    flags.mailOnePage = false
    const { menu, dashboard } = drawnLinks(person)
    expect(menu.filter((l) => (TODAYS_ACCOUNT_LINKS as readonly string[]).includes(l))).toEqual([...person.todaysRoleLinks])
    expect(menu).not.toContain('My LCA')
    expect(dashboard.bar).toEqual(['Profile /dashboard'])
    // Today's My region's clubs link goes to My LCA as well, to the clubs card on its roles tab with dashboardTabs on.
    const region = person.todaysRoleLinks.includes('My region\u2019s clubs') ? ['My region\u2019s clubs /dashboard?tab=roles#region-clubs'] : []
    expect(dashboard.drawer).toEqual([...region, 'Profile /dashboard'])
  })
})

describe('the new header\'s My LCA menu and the Menu sheet with mailOnePage on', () => {
  it('keep My LCA and Log out, and drop the role rows and the Admin row, for every person', () => {
    const on = { ...FEATURES, mailOnePage: true }
    for (const person of SIGNED_IN) {
      const rows = myLcaRows(person.holds!, on)
      const labels = rows.map((r) => r.label).filter((l) => l !== 'Family' && l !== 'Membership card')
      expect(labels, person.key).toEqual(['My LCA', 'Log out'])
      expect(rows.find((r) => r.id === 'myLca')?.href, person.key).toBe('/dashboard')
      const sheet = navSheet({ pathname: '/', signedIn: true, person: person.holds }, on)
      expect(sheet.roles, person.key).toEqual([])
      expect(sheet.logOut, person.key).toEqual(['logOut'])
    }
  })

  /** The rows the My LCA menu had before the one Email page was switched on, by person: the role rows sat between My LCA and Log out. */
  const ROWS_WITH_SWITCH_OFF: Record<string, readonly string[]> = {
    director: ['My LCA', 'Workspace', 'Log out'],
    'club-rep': ['My LCA', 'Workspace', 'Log out'],
    'regional-rep': ['My LCA', 'Board inbox', 'My region\u2019s clubs', 'Log out'],
    officer: ['My LCA', 'Board inbox', 'Admin (view only)', 'Log out'],
    president: ['My LCA', 'Board inbox', 'Admin (view only)', 'Log out'],
    admin: ['My LCA', 'Board inbox', 'Admin', 'Log out'],
    everything: ['My LCA', 'Board inbox', 'Admin', 'Log out'],
  }

  it('are as the persona fixtures say with the switch on, which the app now ships', () => {
    const on = { ...FEATURES, mailOnePage: true, myLcaRail: false, newMembership: false }
    for (const person of SIGNED_IN) {
      const labels = myLcaRows(person.holds!, on).map((r) => r.label).filter((l) => l !== 'Family')
      expect(labels, person.key).toEqual([...person.myLcaMenuRows])
    }
  })

  it('are as they were with the switch off: the role rows and the Admin row between My LCA and Log out', () => {
    const off = { ...FEATURES, mailOnePage: false, myLcaRail: false, newMembership: false }
    for (const person of SIGNED_IN) {
      const labels = myLcaRows(person.holds!, off).map((r) => r.label).filter((l) => l !== 'Family')
      expect(labels, person.key).toEqual([...(ROWS_WITH_SWITCH_OFF[person.key] ?? ['My LCA', 'Log out'])])
    }
  })
})
