// @vitest-environment jsdom
//
// /dashboard/card (WS13, eventDayCard): the page draws the membership card
// from the member My LCA holds and today's events from the endpoint, and with
// the switch off it sends the visitor to My LCA and asks the endpoint nothing.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = { eventDayCard: true }
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
const api = vi.hoisted(() => ({ getEventMode: vi.fn() }))
vi.mock('@/areas/eventday/eventDayApi', () => api)
const auth = vi.hoisted(() => ({ member: null as null | Record<string, unknown> }))
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ member: auth.member }) }))

const { MyCardPage } = await import('@/pages/MyCardPage')

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  flags.eventDayCard = true
  auth.member = null
})

const page = () => render(
  <MemoryRouter initialEntries={['/dashboard/card']}>
    <Routes>
      <Route path="/dashboard/card" element={<MyCardPage />} />
      <Route path="/dashboard" element={<p>My LCA home</p>} />
    </Routes>
  </MemoryRouter>,
)

describe('MyCardPage', () => {
  it('draws the card for the member, and Loading for the events until they answer', async () => {
    auth.member = { full_name: 'Maya Fontenot', membership_status: 'active', membership_expiry: '2027-03-14', uscf_id: '30188264', email: 'maya@example.com' }
    api.getEventMode.mockResolvedValue({ kind: 'none' })
    page()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My card')
    expect(screen.getByRole('heading', { level: 2, name: 'Membership card' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Today’s events' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Maya Fontenot' })).toBeTruthy()
    expect(screen.getByText('30188264')).toBeTruthy()
    expect(document.body.textContent).not.toContain('maya@example.com')
    expect(await screen.findByText(/You’re not in an event right now/)).toBeTruthy()
  })

  it('says Loading your card while the member is not there yet', () => {
    api.getEventMode.mockResolvedValue({ kind: 'none' })
    page()
    expect(screen.getByText('Loading your card…')).toBeTruthy()
  })

  it('with the switch off goes to My LCA and asks nothing', () => {
    flags.eventDayCard = false
    page()
    expect(screen.getByText('My LCA home')).toBeTruthy()
    expect(api.getEventMode).not.toHaveBeenCalled()
  })
})
