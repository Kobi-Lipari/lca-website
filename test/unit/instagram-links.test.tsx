// @vitest-environment jsdom
//
// LCA's Instagram links, behind the instagram switch: with it on, an
// Instagram link sits beside every Facebook link (today's header icon and
// phone menu, today's footer button, the About menu, the Menu sheet and the
// new footer's Community column), each to the account, in a new tab; with it
// off, none is drawn and the model leaves the entry out. The words a person
// reads say Instagram and LCA, as the Facebook links say Facebook.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { Features } from '@/lib/features'

const flags = vi.hoisted(() => ({ instagram: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      // On since decision 117; held off here, so the header and the footer are today's chrome.
      newNav: false,
      get instagram() {
        return flags.instagram
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { Navbar } = await import('@/components/layout/Navbar')
const { Footer } = await import('@/components/layout/Footer')
const { AboutMenu } = await import('@/components/layout/AboutMenu')
const { FEATURES } = await import('@/lib/features')
const { INSTAGRAM_URL, FACEBOOK_URL, aboutMenu, footerColumns, navEntry, navSheet } = await import('@/lib/nav')

const visitor = {
  user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: null, mfaRequired: false, directedTournaments: [], directedTournamentIds: [], loading: false,
  memberLoading: false, signOut: async () => {},
} as unknown as AuthContextValue

function draw(node: React.ReactNode) {
  return render(
    <AuthContext.Provider value={visitor}>
      <MemoryRouter initialEntries={['/']}>{node}</MemoryRouter>
    </AuthContext.Provider>,
  )
}

const instagramLinks = () => screen.queryAllByRole('link').filter((a) => a.getAttribute('href') === INSTAGRAM_URL)
const opensOutside = (a: HTMLElement) => {
  expect(a.getAttribute('target')).toBe('_blank')
  expect(a.getAttribute('rel')).toBe('noopener noreferrer')
}
const withSwitch = (on: boolean): Features => ({ ...FEATURES, instagram: on })

beforeEach(() => {
  flags.instagram = true
})
afterEach(() => cleanup())

describe('the Instagram account', () => {
  it('is LCA\'s account at instagram.com, over https', () => {
    expect(INSTAGRAM_URL).toBe('https://www.instagram.com/chesslouisiana/')
  })
})

describe('the navigation model with the instagram switch', () => {
  it('names LCA on Instagram as an entry that leaves the site in a new tab, live only with the switch on', () => {
    const on = navEntry('instagram', withSwitch(true))
    expect([on.label, on.kind, on.href, on.leavesSite, on.newTab, on.live, on.liveWith]).toEqual(['LCA on Instagram ↗', 'instagram', INSTAGRAM_URL, true, true, true, 'instagram'])
    expect(navEntry('instagram', withSwitch(false)).live).toBe(false)
  })

  it('puts it under LCA on Facebook in the About menu, the Menu sheet and the footer\'s Community column, with the switch on only', () => {
    expect(aboutMenu(withSwitch(true)).footerRows).toEqual(['facebook', 'instagram'])
    expect(aboutMenu(withSwitch(false)).footerRows).toEqual(['facebook'])
    // In the sheet's More card since decision 118, after Donate, Become a sponsor (W05), Contact and Website help.
    expect(navSheet({ pathname: '/', signedIn: false }, withSwitch(true)).more).toEqual(['donate', 'becomeSponsor', 'contact', 'websiteHelp', 'facebook', 'instagram'])
    expect(navSheet({ pathname: '/', signedIn: false }, withSwitch(false)).more).toEqual(['donate', 'becomeSponsor', 'contact', 'websiteHelp', 'facebook'])
    const community = (f: Features) => footerColumns(f).find((c) => c.title === 'Community')!.links
    expect(community(withSwitch(true)).slice(-2)).toEqual(['facebook', 'instagram'])
    expect(community(withSwitch(false))).not.toContain('instagram')
  })
})

describe('today\'s header with the instagram switch', () => {
  it('draws the Instagram icon beside the Facebook one, named for people who cannot see it, and an Instagram row in the phone menu', () => {
    draw(<Navbar />)
    const icon = screen.getByRole('link', { name: 'Follow LCA on Instagram' })
    expect(icon.getAttribute('href')).toBe(INSTAGRAM_URL)
    opensOutside(icon)
    const facebook = screen.getByRole('link', { name: 'Follow LCA on Facebook' })
    expect(facebook.nextElementSibling).toBe(icon)

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    const row = screen.getByRole('link', { name: 'Instagram' })
    expect(row.getAttribute('href')).toBe(INSTAGRAM_URL)
    opensOutside(row)
    expect(screen.getByRole('link', { name: 'Facebook' }).nextElementSibling).toBe(row)
  })

  it('draws no Instagram link with the switch off', () => {
    flags.instagram = false
    draw(<Navbar />)
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    expect(instagramLinks()).toEqual([])
  })
})

describe('today\'s footer with the instagram switch', () => {
  it('draws "Follow us on Instagram" right after "Follow us on Facebook"', () => {
    draw(<Footer />)
    const facebook = screen.getByRole('link', { name: 'Follow us on Facebook' })
    const instagram = screen.getByRole('link', { name: 'Follow us on Instagram' })
    expect(facebook.getAttribute('href')).toBe(FACEBOOK_URL)
    expect(instagram.getAttribute('href')).toBe(INSTAGRAM_URL)
    opensOutside(instagram)
    expect(facebook.nextElementSibling).toBe(instagram)
  })

  it('draws no Instagram link with the switch off', () => {
    flags.instagram = false
    draw(<Footer />)
    expect(instagramLinks()).toEqual([])
  })
})

describe('the About menu with the instagram switch', () => {
  it('lists LCA on Instagram under LCA on Facebook, in the last group under Follow LCA', () => {
    draw(<AboutMenu current={false} buttonClassName="" onDonate={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /More/ }))
    const facebook = screen.getByRole('link', { name: 'LCA on Facebook ↗' })
    const instagram = screen.getByRole('link', { name: 'LCA on Instagram ↗' })
    expect(instagram.getAttribute('href')).toBe(INSTAGRAM_URL)
    opensOutside(instagram)
    const group = facebook.closest('ul')!
    expect(within(group).getAllByRole('link').map((a) => a.textContent)).toEqual(['LCA on Facebook ↗', 'LCA on Instagram ↗'])
    expect(screen.getByRole('list', { name: 'Follow LCA' })).toBe(group)
  })

  it('lists LCA on Facebook alone with the switch off', () => {
    flags.instagram = false
    draw(<AboutMenu current={false} buttonClassName="" onDonate={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /More/ }))
    expect(screen.getByRole('link', { name: 'LCA on Facebook ↗' })).toBeTruthy()
    expect(instagramLinks()).toEqual([])
  })
})
