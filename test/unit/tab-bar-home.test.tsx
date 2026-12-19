// @vitest-environment jsdom
//
// The phone's tab bar with Home and Scholastic (tabBarHome, W07): the model's tabs and the
// bar that draws them, with the switch off (four tabs as before) and on (five: Home, Tournaments, Clubs, Scholastic or
// My LCA, Menu). Log in is then not a tab, and the Menu sheet still opens with it.
import { cleanup, render, within } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ tabBarHome: false, newLook: true, newNav: true, navyFamily: false, siteSearch: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const switched = Object.fromEntries(Object.keys(flags).map((name) => [name, { get: () => flags[name as keyof typeof flags], enumerable: true }]))
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES }, switched) }
})
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } } }))

const { BottomTabs } = await import('@/components/layout/BottomTabs')
const { FEATURES } = await import('@/lib/features')
const { currentTab, navEntry, navTabs, searchPages } = await import('@/lib/nav')

const ON = { ...FEATURES, tabBarHome: true }
const OFF = { ...FEATURES, tabBarHome: false }

function visitor(signedIn: boolean): AuthContextValue {
  return { user: signedIn ? ({ id: 'fx-tabs' } as User) : null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false, assuranceLevel: null, mfaRequired: false, directedTournaments: [], directedTournamentIds: [], loading: false, memberLoading: false, signOut: async () => {} } as unknown as AuthContextValue
}

function draw(path: string, signedIn = false) {
  return render(
    <AuthContext.Provider value={visitor(signedIn)}>
      <MemoryRouter initialEntries={[path]}>
        <BottomTabs />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const bar = () => document.querySelector<HTMLElement>('[data-slot="tab-bar"]')!
const words = () => [...bar().querySelectorAll('li')].map((li) => (li.textContent ?? '').trim())
const links = () => [...bar().querySelectorAll('a')].map((a) => [a.textContent?.trim(), a.getAttribute('href')])

afterEach(() => {
  cleanup()
  flags.tabBarHome = false
})

describe('the model\'s tabs', () => {
  it('keeps four tabs with the switch off: Tournaments, Clubs, Log in (My LCA signed in), Menu', () => {
    expect(navTabs(false, OFF).map((t) => t.id)).toEqual(['tournaments', 'clubs', 'account', 'menu'])
    expect(navTabs(false, OFF).map((t) => navEntry(t.entry, OFF).label)).toEqual(['Tournaments', 'Clubs', 'Log in', 'Menu'])
    expect(navTabs(true, OFF).map((t) => navEntry(t.entry, OFF).label)).toEqual(['Tournaments', 'Clubs', 'My LCA', 'Menu'])
  })

  it('has five with the switch on: Home, Tournaments, Clubs, Scholastic, Menu signed out, and My LCA in Scholastic\'s place signed in', () => {
    expect(navTabs(false, ON).map((t) => navEntry(t.entry, ON).label)).toEqual(['Home', 'Tournaments', 'Clubs', 'Scholastic', 'Menu'])
    expect(navTabs(true, ON).map((t) => navEntry(t.entry, ON).label)).toEqual(['Home', 'Tournaments', 'Clubs', 'My LCA', 'Menu'])
    expect(navTabs(false, ON).map((t) => t.icon)).toEqual(['house', 'trophy', 'users', 'graduation-cap', 'menu'])
    // Log in is no tab, either way.
    for (const signedIn of [false, true]) expect(navTabs(signedIn, ON).map((t) => navEntry(t.entry, ON).label)).not.toContain('Log in')
  })

  it('says which tab is current: Home on the front page only, Scholastic on its pages signed out, Menu for the other sections', () => {
    expect(currentTab('/', false, ON)).toBe('home')
    expect(currentTab('/tournaments/abc', false, ON)).toBe('tournaments')
    expect(currentTab('/clubs', false, ON)).toBe('clubs')
    expect(currentTab('/scholastic', false, ON)).toBe('scholastic')
    // Signed in there is no Scholastic tab, so the page belongs to Menu.
    expect(currentTab('/scholastic', true, ON)).toBe('menu')
    expect(currentTab('/news', false, ON)).toBe('menu')
    expect(currentTab('/membership', false, ON)).toBe('menu')
    expect(currentTab('/dashboard', true, ON)).toBe('account')
    // Log in is in the sheet, so its page is no tab's; a visitor who is signed out has no My LCA tab.
    expect(currentTab('/login', false, ON)).toBeNull()
    expect(currentTab('/dashboard', false, ON)).toBeNull()
    expect(currentTab('/support', false, ON)).toBeNull()
    // With the switch off nothing moved: no Home tab, Log in's page is the third tab's.
    expect(currentTab('/', false, OFF)).toBeNull()
    expect(currentTab('/login', false, OFF)).toBe('account')
    expect(currentTab('/scholastic', false, OFF)).toBe('menu')
  })

  it('keeps Home out of search and gives it the front page', () => {
    expect(navEntry('home', ON)).toMatchObject({ href: '/', label: 'Home', live: true })
    expect(navEntry('home', OFF).live).toBe(false)
    expect(searchPages(ON)).not.toContain('home')
  })
})

describe('the bar', () => {
  it('draws four tabs with the switch off, as before', () => {
    draw('/clubs')
    expect(words()).toEqual(['Tournaments', 'Clubs', 'Log in', 'Menu'])
    expect(bar().querySelector('ul')!.className).toContain('grid-cols-4')
  })

  it('draws five tabs in fifths with the switch on, signed out, each a link but Menu', () => {
    flags.tabBarHome = true
    draw('/clubs')
    expect(words()).toEqual(['Home', 'Tournaments', 'Clubs', 'Scholastic', 'Menu'])
    expect(bar().querySelector('ul')!.className).toContain('grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)]')
    expect(links()).toEqual([['Home', '/'], ['Tournaments', '/tournaments'], ['Clubs', '/clubs'], ['Scholastic', '/scholastic']])
    expect(within(bar()).queryByText('Log in')).toBeNull()
    // Every tab is at least 44 pixels tall (2.75rem) and 44 pixels wide (written in pixels, so five fit at twice the text size) by its class.
    for (const tab of bar().querySelectorAll('a, button')) expect(tab.className).toMatch(/min-h-11[\s\S]*min-w-\[44px\]|min-w-\[44px\][\s\S]*min-h-11/)
  })

  it('draws My LCA in the fourth place once signed in', () => {
    flags.tabBarHome = true
    draw('/', true)
    expect(words()).toEqual(['Home', 'Tournaments', 'Clubs', 'My LCA', 'Menu'])
    expect(links()[3]).toEqual(['My LCA', '/dashboard'])
  })

  it('marks Home current on the front page and Scholastic on its page, one tab at a time', () => {
    flags.tabBarHome = true
    draw('/')
    expect([...bar().querySelectorAll('[aria-current="page"]')].map((el) => el.textContent?.trim())).toEqual(['Home'])
    cleanup()
    draw('/scholastic')
    expect([...bar().querySelectorAll('[aria-current="page"]')].map((el) => el.textContent?.trim())).toEqual(['Scholastic'])
  })
})
