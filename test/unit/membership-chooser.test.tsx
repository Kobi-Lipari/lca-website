// @vitest-environment jsdom
//
// Membership as one chooser and one button (membershipChooser, work list entry W23):
// src/pages/MembershipPage.tsx (TierChooser) and src/pages/JoinPathPage.tsx.
//
// With the switch on, signed out:
// - the four memberships are one group of radio buttons, Adult chosen to start, with no
//   Join button in any of them;
// - one gold link under them names the choice and its price ("Join as Adult, $15") and
//   follows the choice; it opens step 1 of the join form for that tier;
// - under it, what to have ready and "Already a member? Renew";
// - "Member benefits" and "How membership works" follow, as they were.
// /join?tier=adult opens step 1 ("About you") as well, and says there what the start page
// said; the start page's own address goes to step 1; /join with no tier keeps its chooser;
// step 1's Back is the Membership page. A signed-in member's choice is the same as without
// the switch. With the switch off nothing here changes (membership-renew.test.tsx and
// join-path.test.tsx hold the page as it was).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember } from '@/lib/api'
import { MEMBERSHIP_TIER_PRICES as P } from '@domain/membership/tiers'

const flags = vi.hoisted(() => ({ membershipChooser: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { MembershipPage } = await import('@/pages/MembershipPage')
const { JoinPage } = await import('@/pages/JoinPathPage')

const MEMBER: ApiMember = {
  id: 'fx-chooser-1',
  email: 'chooser@example.com',
  full_name: 'Riley Fixture',
  uscf_id: null,
  uscf_rating: null,
  uscf_rating_updated_at: null,
  membership_status: 'none',
  membership_expiry: null,
  membership_type: null,
  guardian_id: null,
  role: 'member',
  club_id: null,
  created_at: '2025-10-24 12:00:00',
}

function auth(who: ApiMember | null) {
  return {
    user: who ? { id: who.id } : null,
    member: who,
    session: null,
    role: who?.role ?? null,
    loading: false,
    memberLoading: false,
    signUp: vi.fn(),
    syncMember: vi.fn(async () => {}),
  } as unknown as AuthContextValue
}

function renderMembership(who: ApiMember | null = null) {
  return render(
    <AuthContext.Provider value={auth(who)}>
      <MemoryRouter initialEntries={['/membership']}>
        <MembershipPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function renderJoin(path: string) {
  return render(
    <AuthContext.Provider value={auth(null)}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/join" element={<JoinPage />} />
          <Route path="/membership" element={<p>Membership page stand-in</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  sessionStorage.clear()
  flags.membershipChooser = true
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const TIERS = [
  { id: 'adult', short: 'Adult' },
  { id: 'scholastic', short: 'Scholastic' },
  { id: 'senior', short: 'Senior' },
  { id: 'family', short: 'Family' },
] as const

const joinButton = () => screen.getByRole('link', { name: /^Join as / })

describe('the Membership page with the chooser on, signed out', () => {
  it('draws the four memberships as one radio group with Adult chosen, in the home page order', () => {
    renderMembership()
    const group = screen.getByRole('group', { name: 'Choose your membership' })
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[]
    expect(radios.map((r) => r.value)).toEqual(['adult', 'scholastic', 'senior', 'family'])
    expect(radios.map((r) => r.checked)).toEqual([true, false, false, false])
  })

  it('reads every price from the one price list, a year, in each row', () => {
    renderMembership()
    for (const tier of TIERS) {
      const row = screen.getByTestId(`tier-${tier.id}`)
      expect(within(row).getByText(`$${P[tier.id]}`)).toBeTruthy()
      expect(row.textContent).toContain('a year')
    }
  })

  it('has no Join now button in any row, and exactly one Join link on the page body', () => {
    renderMembership()
    expect(screen.queryByRole('link', { name: /join now/i })).toBeNull()
    expect(screen.getAllByRole('link', { name: /^Join as / })).toHaveLength(1)
  })

  it('names the choice and its price on the one button, opening step 1 of the join form for it', () => {
    renderMembership()
    expect(joinButton().textContent).toBe(`Join as Adult, $${P.adult}`)
    expect(joinButton().getAttribute('href')).toBe('/join?tier=adult&step=about')
  })

  it('has the button follow the choice, for every tier', () => {
    renderMembership()
    for (const tier of TIERS) {
      const row = screen.getByTestId(`tier-${tier.id}`)
      fireEvent.click(within(row).getByRole('radio'))
      expect(joinButton().textContent).toBe(`Join as ${tier.short}, $${P[tier.id]}`)
      expect(joinButton().getAttribute('href')).toBe(`/join?tier=${tier.id}&step=about`)
    }
  })

  it('says what to have ready and offers Renew under the button', () => {
    renderMembership()
    expect(screen.getByText('About 2 minutes. Have your US Chess ID ready if you have one.')).toBeTruthy()
    const renewals = screen.getAllByRole('link', { name: 'Renew' })
    expect(renewals).toHaveLength(1)
    expect(renewals[0].getAttribute('href')).toBe('/renew')
    expect(renewals[0].closest('p')?.textContent).toBe('Already a member? Renew')
  })

  it('keeps Member benefits and How membership works after the chooser', () => {
    renderMembership()
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(['Membership tiers', 'Member benefits', 'How membership works'])
  })

  it('writes no dash inside a sentence of the chooser, and says US Chess, not USCF', () => {
    renderMembership()
    const text = screen.getByRole('group', { name: 'Choose your membership' }).parentElement?.textContent ?? ''
    expect(text).not.toMatch(/[\u2013\u2014]/)
    expect(text).not.toMatch(/USCF/)
  })

  it('leaves today\'s four cards alone while the switch is off', () => {
    flags.membershipChooser = false
    renderMembership()
    expect(screen.queryByRole('group', { name: 'Choose your membership' })).toBeNull()
    expect(screen.getAllByRole('link', { name: /join now/i })).toHaveLength(4)
  })
})

describe('the Membership page with the chooser on, signed in', () => {
  it('keeps the signed-in choice as it is, with its own one button', () => {
    renderMembership(MEMBER)
    expect(screen.getByRole('group', { name: 'Choose your membership' })).toBeTruthy()
    expect(screen.getByRole('button', { name: `Join as Adult, $${P.adult} a year` })).toBeTruthy()
    expect(screen.queryByTestId('tier-adult')).toBeNull()
  })
})

describe('the join path with the chooser on', () => {
  it('opens step 1 for /join?tier=adult, with the start page\'s facts under the membership line', () => {
    renderJoin('/join?tier=adult')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('About you')
    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
    expect(screen.getByText(/For anyone 18 and up\. About 2 minutes\. Have your US Chess ID ready if you have one\./)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Start' })).toBeNull()
  })

  it('opens step 1 for the tier named in the address, every tier', () => {
    for (const tier of TIERS) {
      const view = renderJoin(`/join?tier=${tier.id}&step=about`)
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('About you')
      expect(screen.getByText(`$${P[tier.id]} a year`, { exact: false })).toBeTruthy()
      view.unmount()
    }
  })

  it('sends the start page\'s own address to step 1', () => {
    renderJoin('/join?tier=senior&step=start')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('About you')
    expect(screen.getByText('Senior', { selector: 'span.font-semibold' })).toBeTruthy()
  })

  it('keeps the chooser for /join with no tier, and goes to step 1 on a pick', () => {
    renderJoin('/join')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Which membership?')
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^Scholastic, \\$${P.scholastic} a year`) }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('About you')
  })

  it('adds the family sentence on step 1 for Family only', () => {
    const view = renderJoin('/join?tier=family')
    expect(screen.getByText(/After you pay, add your children in My LCA and they are covered\./)).toBeTruthy()
    view.unmount()
    renderJoin('/join?tier=adult')
    expect(screen.queryByText(/After you pay, add your children/)).toBeNull()
  })

  it('makes step 1\'s Back the Membership page', () => {
    renderJoin('/join?tier=adult')
    fireEvent.click(screen.getByRole('link', { name: /Back/ }))
    expect(screen.getByText('Membership page stand-in')).toBeTruthy()
  })

  it('keeps the start page while the switch is off', () => {
    flags.membershipChooser = false
    renderJoin('/join?tier=adult')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Join as Adult')
    expect(screen.getByRole('link', { name: 'Start' }).getAttribute('href')).toBe('/join?tier=adult&step=about')
  })
})
