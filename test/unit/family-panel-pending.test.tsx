// @vitest-environment jsdom
//
// A parent who closes the payment page has children's entries waiting for payment. The family panel on the event page
// lists them, and says where they are paid.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiChild, ApiTournamentDetail } from '@/lib/api'

const api = vi.hoisted(() => ({ getMyChildren: vi.fn(), createBatchRegistration: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { FamilyRegistrationPanel } = await import('@/areas/households/components/FamilyRegistrationPanel')

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const tournament = { id: 't1', rounds: 4, is_rated: 0, sections: [], date: '2026-10-24' } as unknown as ApiTournamentDetail
const child = (registration: Record<string, unknown>) =>
  ({ id: 'c1', full_name: 'Child One', uscf_id: null, uscf_rating: null, registration: { section: 'Open', withdrawn_at: null, waitlisted_at: null, ...registration } }) as unknown as ApiChild

async function draw(registration: Record<string, unknown>) {
  api.getMyChildren.mockResolvedValue([child(registration)])
  render(<MemoryRouter><FamilyRegistrationPanel tournament={tournament} selfName="Parent" selfUscfId={null} selfRegistered /></MemoryRouter>)
  await screen.findByText(/Child One/)
}
const way = () => screen.queryByRole('link', { name: 'go to My LCA' })

describe('a child\'s entry on the family panel', () => {
  it('says where to pay while it waits for payment', async () => {
    await draw({ payment_status: 'pending' })
    expect(way()?.getAttribute('href')).toBe('/dashboard')
  })

  it.each([
    ['paid', { payment_status: 'paid' }],
    ['refunded', { payment_status: 'refunded' }],
    ['withdrawn', { payment_status: 'pending', withdrawn_at: '2026-10-01' }],
    ['on the waitlist', { payment_status: 'pending', waitlisted_at: '2026-10-01' }],
  ])('says nothing about paying when it is %s', async (_name, registration) => {
    await draw(registration)
    expect(way()).toBeNull()
  })
})
