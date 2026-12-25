// @vitest-environment jsdom
//
// The membership choice after a payment that was left (TierChoice in
// src/pages/MembershipPage.tsx). The payment page's Back comes to
// /membership?payment=cancelled&tier=<the membership> (functions/api/membership/checkout.ts), and:
//
// - a line says nothing was charged, as a status, and the membership that
//   checkout was for is the one chosen, whatever the record would start on;
// - the line above the cards says why that one is chosen;
// - the member can still choose another;
// - a tier the price list does not hold is ignored, and without the mark the
//   page is as it always was;
// - after a checkout starts, the button stays waiting, so a second press
//   cannot make a second checkout while the payment page loads; a failure
//   gives it back, and so does coming back to a page kept in memory.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiMember } from '@/lib/api'

const api = vi.hoisted(() => ({ createMembershipCheckout: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { LEFT_PAYMENT, TierChoice } = await import('@/pages/MembershipPage')

const MEMBER = {
  id: 'fx-left-1', email: 'left@example.org', full_name: 'Riley Fixture', uscf_id: null, uscf_rating: null, uscf_rating_updated_at: null,
  membership_status: 'none', membership_expiry: null, membership_type: null, guardian_id: null, role: 'member', club_id: null,
  created_at: '2026-10-24 12:00:00',
} as unknown as ApiMember

const draw = (address: string) => render(<MemoryRouter initialEntries={[address]}><TierChoice member={MEMBER} /></MemoryRouter>)
const group = () => screen.getByRole('group', { name: 'Choose your membership' })
const chosen = () => (within(group()).getAllByRole('radio') as HTMLInputElement[]).find((r) => r.checked)!.value
const button = () => screen.getByRole('button', { name: /^Join as |^Starting checkout…$/ }) as HTMLButtonElement

beforeEach(() => {
  api.createMembershipCheckout.mockReset()
  sessionStorage.clear()
})
afterEach(cleanup)

describe('the membership choice after a payment that was left', () => {
  it('says nothing was charged and keeps the membership that checkout was for', () => {
    draw('/membership?payment=cancelled&tier=family')
    expect(screen.getByRole('status').textContent).toBe(LEFT_PAYMENT)
    expect(LEFT_PAYMENT).toContain('nothing was charged')
    expect(chosen()).toBe('family')
    expect(button().textContent).toContain('Join as Family')
    expect(group().textContent).toContain('Family is chosen, the membership you were about to pay for')
  })

  it('still lets the member choose another', () => {
    draw('/membership?payment=cancelled&tier=family')
    fireEvent.click(within(group()).getByRole('radio', { name: /^LCA Adult Membership / }))
    expect(chosen()).toBe('adult')
    expect(button().textContent).toContain('Join as Adult')
  })

  it('ignores a membership the price list does not hold', () => {
    draw('/membership?payment=cancelled&tier=lifetime')
    expect(screen.getByRole('status').textContent).toBe(LEFT_PAYMENT)
    expect(chosen()).toBe('adult')
    expect(group().textContent).toContain('Adult is chosen to start')
  })

  it('is as it always was without the mark, even when the address names a membership', () => {
    draw('/membership?tier=family')
    expect(screen.queryByRole('status')).toBeNull()
    expect(chosen()).toBe('adult')
  })
})

describe('the button after a checkout starts', () => {
  it('stays waiting once the browser is sent to the payment page, and comes back when the page is shown again from memory', async () => {
    const to = `${window.location.href.split('#')[0]}#fx-left-checkout`
    api.createMembershipCheckout.mockResolvedValue({ paymentId: 'fx-pay-left-1', tier: 'adult', amount: 15, paymentUrl: to, successUrl: '' })
    draw('/membership')
    fireEvent.click(button())
    await waitFor(() => expect(window.location.href).toBe(to))
    expect(button().disabled).toBe(true)
    expect(button().textContent).toBe('Starting checkout…')
    fireEvent.click(button())
    expect(api.createMembershipCheckout).toHaveBeenCalledTimes(1)

    const shown = new Event('pageshow') as PageTransitionEvent
    Object.defineProperty(shown, 'persisted', { value: true })
    fireEvent(window, shown)
    await waitFor(() => expect(button().disabled).toBe(false))
  })

  it('comes back after a failure', async () => {
    api.createMembershipCheckout.mockRejectedValueOnce(new Error('The payment service did not answer.'))
    draw('/membership')
    fireEvent.click(button())
    expect((await screen.findByRole('alert')).textContent).toBe('The payment service did not answer.')
    expect(button().disabled).toBe(false)
  })
})
