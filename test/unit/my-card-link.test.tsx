// @vitest-environment jsdom
//
// The way to /dashboard/card from My LCA (eventDayCard): the first control under the title, for anyone who holds or has
// held an LCA membership, and gone with the switch, with Admin's Site settings, and for an account with no membership.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ eventDayCard: true, siteSettings: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})

const { RailPage } = await import('@/components/dashboard/rail/RailPage')
const { resetSiteSettingsForTests } = await import('@/lib/siteSettings')
type Props = Parameters<typeof RailPage>[0]

const SETTINGS = {
  repEvents: false, memberImport: false, feedStaleNote: false, instagram: false, tournamentResults: false,
  eventDayCard: { value: 'all', events: [] as string[] }, live: { value: 'off', events: [] },
}
let settings: typeof SETTINGS

beforeEach(() => {
  Object.assign(flags, { eventDayCard: true, siteSettings: true })
  settings = SETTINGS
  resetSiteSettingsForTests()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(settings), { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const draw = (status: string, phone = false) => {
  const props = {
    person: { role: 'member', accountRole: 'member', childAccount: false, seats: 0, directedTournaments: 0, clubId: null },
    facts: { member: null, registrations: [], children: [] },
    current: 'support', displayName: 'Sample Person', registrations: [], children: [], loading: true, error: null, onRetry: () => {},
    member: { membership_status: status, membership_expiry: '2099-03-14' },
    family: { planActive: false, openToAll: false, hadFamilyPlan: false, setup: false, onChildrenChange: () => {} },
    roles: {}, directed: [], account: { profile: null, security: null, support: null }, phone,
  } as unknown as Props
  return render(<MemoryRouter><RailPage {...props} /></MemoryRouter>)
}
const link = () => screen.queryByRole('link', { name: 'Show my card' })

describe('Show my card on My LCA', () => {
  it.each(['active', 'expired'])('is drawn for an %s membership, 48 pixels tall on a phone, and opens the card', async (status) => {
    draw(status, true)
    const a = link()!
    expect(a.getAttribute('href')).toBe('/dashboard/card')
    expect(a.className).toContain('min-h-12')
    expect(a.className).toContain('w-full')
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/site-settings'))
    expect(link()).toBeTruthy()
  })

  it('is not drawn for an account with no LCA membership', () => {
    draw('none')
    expect(link()).toBeNull()
  })

  it('is not drawn with the switch off', () => {
    flags.eventDayCard = false
    draw('active')
    expect(link()).toBeNull()
    expect(screen.getByText(/LCA member through/)).toBeTruthy()
  })

  it('goes when Admin turns the card off', async () => {
    settings = { ...SETTINGS, eventDayCard: { value: 'off', events: [] } }
    draw('active')
    await waitFor(() => expect(link()).toBeNull())
  })
})
