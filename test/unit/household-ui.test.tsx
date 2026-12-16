// @vitest-environment jsdom
// The household checkout's screens (WS06): the preview prices what the server prices, the picker is plain controls
// with a 44 pixel row, the summary says what Family covers, and an order held for review is never shown as success.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HouseholdOrderStatus, HouseholdPicker, HouseholdSummary, familySavingsCents, previewHousehold, type PreviewMember } from '@/areas/registration'
import { HeldOrdersList } from '@/areas/registration/components/HeldOrdersList'
import type { ApiHeldHouseholdOrder } from '@/areas/registration/api'
import type { ApiHouseholdOrder } from '@/areas/registration/api'
import { isRefusal, type CartResult } from '@domain/registration/householdCart'

afterEach(cleanup)

const TOURNAMENT = {
  date: '2027-03-06', club_id: null as string | null, requires_lca_membership: null, entry_fee: 30,
  early_deadline: null, early_discount: null, late_after: null, late_fee: null,
  sections: [{ name: 'Open', fees: { regular: 30, early: null, late: null } }, { name: 'Free', fees: { regular: 0, early: null, late: null } }],
}
const member = (id: string, isPayer: boolean, over: Partial<PreviewMember> = {}): PreviewMember => ({
  id, name: id, isPayer, membershipStatus: 'none', membershipExpiry: null, membershipType: null, createdAt: isPayer ? '' : `2025-01-0${id.slice(-1)} 10:00:00`, ...over,
})
const NOW = Date.UTC(2027, 0, 1)
const ok = (r: ReturnType<typeof previewHousehold>): CartResult => { if (isRefusal(r)) throw new Error(r.message); return r }

describe('previewHousehold', () => {
  const kids = ['c1', 'c2', 'c3', 'c4'].map((id) => member(id, false))
  const all = [member('g', true), ...kids]
  const pick = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { selected: true, section: 'Open' }]))

  it('prices a guardian and three children as one Family membership', () => {
    const cart = ok(previewHousehold(TOURNAMENT, all, pick(['g', 'c1', 'c2', 'c3']), NOW))
    expect(cart.plan.kind).toBe('family')
    expect(cart.totalCents).toBe(4 * 3000 + 2500)
    // Separate: Adult 15 + three Scholastic at 5 = 30, against Family 25.
    expect(familySavingsCents(cart)).toBe(500)
  })

  it('adds a Scholastic membership for the fourth child', () => {
    const cart = ok(previewHousehold(TOURNAMENT, all, pick(['g', 'c1', 'c2', 'c3', 'c4']), NOW))
    expect(cart.totalCents).toBe(5 * 3000 + 2500 + 500)
  })

  it('asks for no membership from someone who holds one for the event', () => {
    const held = [member('g', true, { membershipStatus: 'active', membershipExpiry: '2027-12-31' }), ...kids]
    const cart = ok(previewHousehold(TOURNAMENT, held, pick(['g']), NOW))
    expect(cart.membershipsCents).toBe(0)
  })

  it('covers a child free when the payer already holds a Family membership with a place left', () => {
    const held = [member('g', true, { membershipStatus: 'active', membershipExpiry: '2027-12-31', membershipType: 'family' }), ...kids]
    const cart = ok(previewHousehold(TOURNAMENT, held, pick(['c1']), NOW))
    expect(cart.membershipsCents).toBe(0)
    expect(cart.coveredIds).toEqual(['c1'])
  })

  it('refuses a cart with nobody chosen', () => {
    const none = previewHousehold(TOURNAMENT, all, {}, NOW)
    expect(isRefusal(none) && none.code).toBe('no_players')
  })

  it('takes a club event without the requirement as no membership', () => {
    const cart = ok(previewHousehold({ ...TOURNAMENT, club_id: 'club-1', requires_lca_membership: 0 }, all, pick(['g', 'c1']), NOW))
    expect(cart.membershipsCents).toBe(0)
  })

  it('takes the early discount from the price shown, never below zero', () => {
    const cart = ok(previewHousehold({ ...TOURNAMENT, early_deadline: '2099-01-01T00:00', early_discount: 50 }, all, pick(['g']), NOW))
    expect(cart.entriesCents).toBe(0)
  })
})

describe('HouseholdPicker', () => {
  const sections = [{ name: 'Open', priceCents: 3000 }, { name: 'Free', priceCents: 0 }]
  it('lists everyone as a checkbox, shows a section only once chosen, and locks an entered child', () => {
    const onChange = vi.fn()
    render(<HouseholdPicker members={[{ id: 'g', name: 'Guardian (me)' }, { id: 'c1', name: 'Kid One', locked: 'Already registered for Open' }]}
      sections={sections} choices={{}} onChange={onChange} />)
    expect(screen.getByRole('group', { name: /Who.s playing/ })).toBeTruthy()
    expect(screen.queryByLabelText(/Section for Guardian/)).toBeNull()
    expect(screen.getByText('Already registered for Open')).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: 'Kid One' })).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Guardian (me)' }))
    expect(onChange).toHaveBeenCalledWith('g', { selected: true, section: 'Open' })
  })
  it('shows each section with its price in dollars and cents, and says free', () => {
    render(<HouseholdPicker members={[{ id: 'g', name: 'Guardian' }]} sections={sections} choices={{ g: { selected: true, section: 'Open' } }} onChange={() => undefined} />)
    expect(screen.getByRole('option', { name: 'Open, $30.00' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Free, free' })).toBeTruthy()
  })
})

describe('HouseholdSummary', () => {
  it('shows one line per item, one total and what Family covers, with no card fee line', () => {
    const cart = ok(previewHousehold(TOURNAMENT, [member('g', true), member('c1', false), member('c2', false), member('c3', false)],
      Object.fromEntries(['g', 'c1', 'c2', 'c3'].map((id) => [id, { selected: true, section: 'Open' }])), NOW))
    render(<HouseholdSummary cart={cart} />)
    expect(screen.getByTestId('household-total').textContent).toBe('$145.00')
    expect(screen.getByText(/covers you and up to 3 children for \$25\.00 a year/)).toBeTruthy()
    expect(screen.queryByText(/card|processing/i)).toBeNull()
  })
})

describe('HouseholdOrderStatus', () => {
  const base: ApiHouseholdOrder = { orderId: 'o1', status: 'review', totalCents: 5500, paymentUrl: null, message: null, lines: [{ kind: 'entry', memberId: 'g', label: 'Guardian: Open', amountCents: 3000 }] }
  it('never reads a held order as success, and offers no way to pay again', () => {
    render(<HouseholdOrderStatus order={base} onCancel={() => undefined} onRefresh={() => undefined} />)
    expect(screen.getByText(/Your payment is being checked by LCA/)).toBeTruthy()
    expect(screen.queryByText(/registered/i)).toBeNull()
    expect(screen.queryByRole('link', { name: /Continue to payment/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Cancel this order/ })).toBeNull()
  })
  it('offers payment and cancel while pending, and says it is registered only once paid', () => {
    const { rerender } = render(<HouseholdOrderStatus order={{ ...base, status: 'pending', paymentUrl: 'https://pay.test/x' }} onCancel={() => undefined} />)
    expect(screen.getByRole('link', { name: 'Continue to payment' }).getAttribute('href')).toBe('https://pay.test/x')
    expect(screen.getByRole('button', { name: 'Cancel this order' })).toBeTruthy()
    expect(screen.queryByText(/registered/i)).toBeNull()
    rerender(<HouseholdOrderStatus order={{ ...base, status: 'paid' }} />)
    expect(screen.getByRole('heading', { name: /registered/i })).toBeTruthy()
  })
  it.each(['expired', 'cancelled'] as const)('says nothing was charged for an order that is %s', (status) => {
    render(<HouseholdOrderStatus order={{ ...base, status }} />)
    expect(screen.getByText(/Nothing was charged/)).toBeTruthy()
  })
})

describe('previewHousehold with the site asking a membership for every event', () => {
  it('prices a membership on a club event that does not ask one, so the total is the one Stripe charges', () => {
    const club = { ...TOURNAMENT, club_id: 'club-1', requires_lca_membership: 0 }
    const choices = { g: { selected: true, section: 'Open' } }
    expect(ok(previewHousehold(club, [member('g', true)], choices, NOW)).membershipsCents).toBe(0)
    expect(ok(previewHousehold(club, [member('g', true)], choices, NOW, { forceAll: true })).membershipsCents).toBe(1500)
  })
})

describe('HouseholdOrderStatus for a released order', () => {
  it('says LCA released it and the payment will be refunded, not that it is registered', () => {
    render(<HouseholdOrderStatus order={{ orderId: 'o', status: 'released', totalCents: 5500, paymentUrl: null, message: null, lines: [] }} />)
    expect(screen.getByRole('heading', { name: 'LCA released this order' })).toBeTruthy()
    expect(screen.getByText(/Your payment will be refunded/)).toBeTruthy()
    expect(screen.queryByText(/registered/i)).toBeNull()
  })
})

describe('HeldOrdersList', () => {
  const held: ApiHeldHouseholdOrder = {
    orderId: 'ord-1', reason: 'An entry was withdrawn.', totalCents: 5500, createdAt: '2027-01-02 10:00:00', payerName: 'Pat Payer',
    stripeSessionId: 'cs_test_1', stripePaymentIntent: null, entries: [{ kind: 'entry', label: 'Pat: Open', amountCents: 3000 }],
    refundsNeeded: [{ label: 'Refund needed: Kid', amountCents: 3000 }], canSettle: true, canRelease: true,
  }
  it('shows the reason, who paid, the lines and Stripe\'s session id as text', () => {
    render(<HeldOrdersList orders={[held]} onSettle={() => undefined} onRelease={() => undefined} />)
    expect(screen.getByText('An entry was withdrawn.')).toBeTruthy()
    expect(screen.getByText('Pat Payer')).toBeTruthy()
    expect(screen.getByText('cs_test_1')).toBeTruthy()
    expect(screen.getByText('Refund needed: Kid')).toBeTruthy()
  })
  it('asks before each action and only then calls it', () => {
    const onSettle = vi.fn()
    const onRelease = vi.fn()
    render(<HeldOrdersList orders={[held]} onSettle={onSettle} onRelease={onRelease} />)
    fireEvent.click(screen.getByRole('button', { name: 'Settle this order' }))
    expect(onSettle).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Not yet' }))
    fireEvent.click(screen.getByRole('button', { name: 'Release this order' }))
    expect(onRelease).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Yes, release it' }))
    expect(onRelease).toHaveBeenCalledWith('ord-1')
    expect(onSettle).not.toHaveBeenCalled()
  })
  it('cannot settle an order whose entry is gone, only release it', () => {
    render(<HeldOrdersList orders={[{ ...held, canSettle: false }]} onSettle={() => undefined} onRelease={() => undefined} />)
    expect((screen.getByRole('button', { name: 'Settle this order' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Release this order' }) as HTMLButtonElement).disabled).toBe(false)
  })
  it('hides Release for an order that already has a paid entry or membership, and says why', () => {
    render(<HeldOrdersList orders={[{ ...held, canRelease: false }]} onSettle={() => undefined} onRelease={() => undefined} />)
    expect(screen.queryByRole('button', { name: 'Release this order' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Settle this order' })).toBeTruthy()
    expect(screen.getByText(/already paid, so it cannot be released/)).toBeTruthy()
  })
  it('says when nothing is held', () => {
    render(<HeldOrdersList orders={[]} onSettle={() => undefined} onRelease={() => undefined} />)
    expect(screen.getByText('No household order is held for review.')).toBeTruthy()
  })
})
