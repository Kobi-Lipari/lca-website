// @vitest-environment jsdom
//
// The addresses of the new Membership and Give pages (WS12) in src/App.tsx:
// with newMembership off, today's site: /membership is the old page,
// /donate/success is today's thank-you page, /give/thanks is not a route, and
// /give and /donate open the home page with the Donate dialog up; with it on, /membership is the new page, /give and
// /give/thanks are the Give pages, and /donate and /donate/success redirect
// to them, keeping the query so a payment's id survives.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ newMembership: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      newNav: false,
      newLook: false,
      get newMembership() {
        return flags.newMembership
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}))
vi.mock('@/pages/MembershipPage', () => ({ MembershipPage: () => <h1>The old membership page</h1> }))
vi.mock('@/pages/NewMembershipPage', () => ({ NewMembershipPage: () => <h1>The new membership page</h1> }))
vi.mock('@/pages/GivePage', () => ({ GivePage: () => <h1>The give page</h1> }))
vi.mock('@/pages/DonationSuccessPage', () => ({ DonationSuccessPage: () => <h1>The old thank-you page</h1> }))
vi.mock('@/components/DonateButton', () => ({
  DonateDialog: ({ open }: { open: boolean }) => (open ? <div role="dialog" aria-label="Support the Louisiana Chess Association" /> : null),
  DonateFromAddress: () => <div role="dialog" aria-label="Support the Louisiana Chess Association" />,
}))
vi.mock('@/pages/GiveThanksPage', () => ({
  GiveThanksPage: () => {
    const { search } = useLocation()
    return <h1>The give thank-you page {search}</h1>
  },
}))

const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')

const visitor = {
  user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: null, mfaRequired: false, loading: false, directedTournamentIds: [], signOut: async () => {},
  impersonating: null, exitImpersonation: async () => {},
} as unknown as AuthContextValue

async function at(path: string) {
  await act(async () => {
    render(
      <AuthContext.Provider value={visitor}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await act(async () => new Promise((r) => setTimeout(r, 30)))
}
const headings = () => screen.queryAllByRole('heading', { level: 1 }).map((h) => h.textContent)

afterEach(() => {
  cleanup()
  flags.newMembership = false
})

describe('with newMembership off, today\'s site', () => {
  it('draws the old Membership page and the old thank-you page', async () => {
    await at('/membership')
    expect(headings()).toEqual(['The old membership page'])
    cleanup()
    await at('/donate/success?paymentId=p1')
    expect(headings()).toEqual(['The old thank-you page'])
  })

  it('has no Give page and no Give thank-you page: /give and /donate draw the home page, /give/thanks nothing', async () => {
    for (const path of ['/give', '/donate']) {
      await at(path)
      expect(headings(), path).toEqual(['Play. Compete. Connect.'])
      cleanup()
    }
    await at('/give/thanks')
    expect(headings(), '/give/thanks').toEqual([])
  })

  it('opens the Donate dialog on the home page for /donate and /give, and not for the Give thank-you address', async () => {
    for (const path of ['/donate', '/give', '/donate?x=1']) {
      await at(path)
      expect(screen.queryByRole('dialog', { name: 'Support the Louisiana Chess Association' }), path).not.toBeNull()
      cleanup()
    }
    await at('/give/thanks')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens the dialog for /?donate=1 on the home page only', async () => {
    await at('/?donate=1')
    expect(screen.queryByRole('dialog')).not.toBeNull()
    cleanup()
    await at('/membership?donate=1')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('with newMembership on', () => {
  it('draws the new Membership page and the Give pages', async () => {
    flags.newMembership = true
    await at('/membership')
    expect(headings()).toEqual(['The new membership page'])
    cleanup()
    await at('/give')
    expect(headings()).toEqual(['The give page'])
    cleanup()
    await at('/give/thanks?paymentId=p1')
    expect(headings()).toEqual(['The give thank-you page ?paymentId=p1'])
  })

  it('sends /donate to /give and /donate/success to /give/thanks, keeping the query', async () => {
    flags.newMembership = true
    await at('/donate')
    expect(headings()).toEqual(['The give page'])
    cleanup()
    await at('/donate/success?paymentId=p1')
    expect(headings()).toEqual(['The give thank-you page ?paymentId=p1'])
  })
})
