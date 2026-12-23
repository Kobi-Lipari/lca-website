// @vitest-environment jsdom
//
// The household checkout page asks everything the server will: a grade box for a section with a grade limit, a US Chess
// ID for a rated event, the rounds to sit out. It locks whoever is already entered and offers the way back to an order
// begun earlier and not paid. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ start: vi.fn(), info: { membershipRequiredForAll: false, openOrderId: null as string | null }, mine: null as unknown, uscf: '12345678' as string | null, signedIn: true }))
const section = (name: string, over = {}) => ({ id: name, name, entryFee: 20, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { regular: 20, early: null, late: null }, ...over })
const child = (n: number, registration: unknown = null) => ({ id: `c${n}`, full_name: `Kid ${n} Sample`, uscf_id: `1000000${n}`, uscf_rating: 700, membership_status: 'active', membership_expiry: '2099-01-01', membership_type: 'scholastic', created_at: `2026-01-0${n}`, registration })

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ member: !calls.signedIn ? null : { id: 'p', full_name: 'Pat Sample', uscf_id: calls.uscf, uscf_rating: 1500, membership_status: 'active', membership_expiry: '2099-01-01', membership_type: 'adult' } }) }))
vi.mock('@/lib/api', async (original) => ({
  ...(await original<object>()),
  getTournament: async () => ({
    tournament: { id: 't', name: 'Sample Open', date: '2027-03-06', club_id: null, requires_lca_membership: 1, is_rated: 1, rounds: 3, entry_fee: 20, early_deadline: null, early_discount: null, late_after: null, late_fee: null, sections: [section('Open'), section('K-8', { gradeMin: 0, gradeMax: 8 })] },
    myRegistration: calls.mine,
  }),
  getMyChildren: async () => { if (!calls.signedIn) throw new Error('Unauthorized'); return [child(1), child(2, { section: 'Open', payment_status: 'pending', withdrawn_at: null, waitlisted_at: null })] },
}))
vi.mock('@/areas/registration/api', async (original) => ({ ...(await original<object>()), startHouseholdCheckout: calls.start, getHouseholdCheckoutInfo: async () => calls.info }))

import { HouseholdCheckoutPage } from '@/pages/HouseholdCheckoutPage'

const draw = async () => {
  render(<MemoryRouter initialEntries={['/tournaments/t/register']}><Routes><Route path="/tournaments/:id/register" element={<HouseholdCheckoutPage />} /></Routes></MemoryRouter>)
  await screen.findByRole('group', { name: /Who.s playing/ })
}
beforeEach(() => { calls.start.mockReset().mockResolvedValue({ orderId: 'o1', paymentUrl: null }); calls.info = { membershipRequiredForAll: false, openOrderId: null }; calls.mine = null; calls.uscf = '12345678'; calls.signedIn = true })
afterEach(cleanup)

describe('HouseholdCheckoutPage', () => {
  it('asks a visitor who is not signed in to sign in, and never says the event could not be loaded', async () => {
    calls.signedIn = false
    render(<MemoryRouter initialEntries={['/tournaments/t/register']}><Routes><Route path="/tournaments/:id/register" element={<HouseholdCheckoutPage />} /></Routes></MemoryRouter>)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain('/login?redirect=')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('asks for the grade before a child can be paid for, and sends it with the byes', async () => {
    await draw()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Kid 1 Sample' }))
    fireEvent.change(screen.getByLabelText('Section for Kid 1 Sample'), { target: { value: 'K-8' } })
    expect((screen.getByRole('button', { name: 'Confirm the grades above' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: /Kid 1 Sample is in/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Round 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pay $20.00' }))
    await waitFor(() => expect(calls.start).toHaveBeenCalledTimes(1))
    expect(calls.start.mock.calls[0][0].players).toEqual([{ memberId: 'c1', section: 'K-8', byeRounds: [2], gradeRange: '0-8', senior: undefined }])
  })

  it('asks again when the section changes', async () => {
    await draw()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Kid 1 Sample' }))
    const pick = (value: string) => fireEvent.change(screen.getByLabelText('Section for Kid 1 Sample'), { target: { value } })
    pick('K-8')
    fireEvent.click(screen.getByRole('checkbox', { name: /this school year/ }))
    pick('Open')
    pick('K-8')
    expect((screen.getByRole('checkbox', { name: /this school year/ }) as HTMLInputElement).checked).toBe(false)
  })

  it('says who needs a US Chess ID and takes no payment until they have one', async () => {
    calls.uscf = null
    await draw()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pat Sample (me)' }))
    expect(screen.getByText(/Pat Sample needs a US Chess ID/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Pay $20.00' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('locks whoever is entered, the payer too, and leads back to an unpaid order', async () => {
    calls.mine = { section: 'Open', payment_status: 'paid', withdrawn_at: null, waitlisted_at: null }
    calls.info = { membershipRequiredForAll: false, openOrderId: 'ord-1' }
    await draw()
    expect(screen.getByText('Already registered for Open')).toBeTruthy()
    expect(screen.getByText('Entered in Open, not paid yet')).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /Pat Sample/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Pay for it or cancel it' }).getAttribute('href')).toBe('/tournaments/t/register?order=ord-1')
  })
})
