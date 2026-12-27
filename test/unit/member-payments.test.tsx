// @vitest-environment jsdom
//
// My LCA's Payments list and its receipts (memberPayments): the words in
// src/areas/membership/paymentWords.ts, the Payments item of the rail and who
// has it, the list (PaymentsPanel) and the receipt (ReceiptView). Every
// person, event and amount is made up, and no request leaves the test.
//
// - The item is there only with the switch on: under Account, before Support,
//   for every person; with the switch off the rail is as it was.
// - ?tab=payments opens it only for a person who has it; otherwise Home.
// - The list says what was paid, for whom, the day and the amount, links each
//   row to its receipt, marks a refunded entry and says what the mark means.
// - Loading, empty and failed are each said in words; Try again reads again.
// - 20 rows at a time; Show more moves the focus to the first new row.
// - The receipt says the amount, what for, for whom, the day in Central time,
//   the account and the reference; a refusal shows the server's own words.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MemberPaymentAnswer } from '@/areas/membership/paymentsApi'
import { forWords, methodWords, moneyWords, paidDayShort, paidDayWords, PAYMENTS_PATH, receiptPath, REFUNDED_NOTE } from '@/areas/membership/paymentWords'
import { PAYMENTS_FAILED, PAYMENTS_PAGE_SIZE, PaymentsPanel } from '@/components/dashboard/rail/PaymentsPanel'
import { RECEIPT_FAILED } from '@/components/dashboard/rail/ReceiptView'
import { RAIL_ITEM_IDS, railItemFromAddress, searchForItem } from '@/components/dashboard/rail/railAddress'
import { railDrawn } from '@/components/dashboard/rail/railDrawn'
import { RAIL_ITEM_LABELS, railCounts, railGroups, railItemIds } from '@/components/dashboard/rail/railModel'
import { NOW, RAIL_PERSONA_KEYS, railCase } from './fixtures/railPersonas'

const api = vi.hoisted(() => ({ getMyPayments: vi.fn(), getMyPayment: vi.fn() }))
vi.mock('@/areas/membership/paymentsApi', () => api)

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
})

const payment = (over: Partial<MemberPaymentAnswer> = {}): MemberPaymentAnswer => ({
  id: 'pay-made-up-1', kind: 'entry', what: 'Entry: Example Fall Scholastic, K-5', forName: 'Child One', forSelf: false,
  amountCents: 2000, paidAt: '2026-11-03 16:30:00', method: 'card', refunded: false, eventId: 't1', ...over,
})

function draw(address = PAYMENTS_PATH) {
  return render(
    <MemoryRouter initialEntries={[address]}>
      <Routes><Route path="/dashboard" element={<PaymentsPanel />} /></Routes>
    </MemoryRouter>,
  )
}

describe('the words', () => {
  it('writes an amount in dollars, with cents only when there are some', () => {
    expect(moneyWords(2000)).toBe('$20')
    expect(moneyWords(1250)).toBe('$12.50')
    expect(moneyWords(125000)).toBe('$1,250')
    expect(moneyWords(5)).toBe('$0.05')
  })

  it('writes the day in Central time with its weekday, whatever zone the reader is in', () => {
    // 4:30 PM UTC on Tuesday, November 3 is 10:30 AM Central the same day.
    expect(paidDayWords('2026-11-03 16:30:00')).toBe('Tuesday, November 3, 2026')
    expect(paidDayShort('2026-11-03 16:30:00')).toBe('Tue, Nov 3, 2026')
    // 3:00 AM UTC on Wednesday is still Tuesday evening in Louisiana.
    expect(paidDayWords('2026-11-04 03:00:00')).toBe('Tuesday, November 3, 2026')
    // A stamp that carries its own zone is read as it says.
    expect(paidDayWords('2026-11-04T03:00:00Z')).toBe('Tuesday, November 3, 2026')
  })

  it('says so when a date cannot be read, and never "Invalid Date"', () => {
    for (const bad of ['', 'soon', 'null']) {
      expect(paidDayWords(bad)).toBe('Date not recorded')
      expect(paidDayShort(bad)).toBe('Date not recorded')
    }
  })

  it('says how it was paid and who it was for', () => {
    expect(methodWords({ method: 'card' })).toBe('Paid by card on this site')
    expect(methodWords({ method: 'recorded' })).toBe('Recorded as paid by the organizers')
    expect(forWords({ forSelf: true, forName: 'Parent One' })).toBe('For you')
    expect(forWords({ forSelf: false, forName: 'Child One' })).toBe('For Child One')
  })

  it('keeps a receipt\'s address inside the Payments item, with the id made safe', () => {
    expect(receiptPath('pay-made-up-1')).toBe('/dashboard?tab=payments&receipt=pay-made-up-1')
    expect(receiptPath('a b&c=d')).toBe('/dashboard?tab=payments&receipt=a%20b%26c%3Dd')
  })
})

describe('the Payments item of the rail', () => {
  it('is named, drawn by the rail, and placed under Account before Support', () => {
    expect(RAIL_ITEM_IDS).toContain('payments')
    expect(RAIL_ITEM_LABELS.payments).toBe('Payments')
    expect(railDrawn('payments')).toBe(true)
    const groups = railGroups({ ...railCase('member').person, payments: true })
    expect(groups.at(-1)).toEqual({ id: 'account', label: 'Account', items: [
      { id: 'profile', label: 'Profile' }, { id: 'security', label: 'Security' }, { id: 'payments', label: 'Payments' }, { id: 'support', label: 'Support' },
    ] })
  })

  it.each(RAIL_PERSONA_KEYS)('is there for %s with the switch on, and not with it off or left out', (key) => {
    const person = railCase(key).person
    expect(railItemIds({ ...person, payments: true })).toContain('payments')
    expect(railItemIds({ ...person, payments: false })).not.toContain('payments')
    expect(railItemIds(person)).not.toContain('payments')
    // With it off the rail is exactly the rail of before.
    expect(railGroups({ ...person, payments: false })).toEqual(railGroups(person))
    // On, it adds the one item and changes nothing else.
    expect(railItemIds({ ...person, payments: true }).filter((id) => id !== 'payments')).toEqual(railItemIds(person))
  })

  it('carries no count: nothing waits on it', () => {
    const c = railCase('parent-pending')
    expect(railCounts({ ...c.person, payments: true }, c.facts, NOW, c.directed).payments).toBeNull()
  })

  it('opens from ?tab=payments only for a person who has it', () => {
    const withIt = railItemIds({ ...railCase('member').person, payments: true })
    const without = railItemIds(railCase('member').person)
    expect(railItemFromAddress('?tab=payments', '', withIt)).toBe('payments')
    expect(railItemFromAddress('?tab=payments&receipt=pay-made-up-1', '', withIt)).toBe('payments')
    expect(railItemFromAddress('?tab=payments', '', without)).toBe('home')
    expect(searchForItem('', 'payments')).toBe('?tab=payments')
  })
})

describe('the list', () => {
  it('says it is loading, then lists each payment with who it was for, the day, the amount and its receipt', async () => {
    api.getMyPayments.mockResolvedValue({ more: false, payments: [
      payment(),
      payment({ id: 'pay-made-up-2', kind: 'membership', what: 'Family membership', forName: 'Parent One', forSelf: true, amountCents: 2500, paidAt: '2026-10-01 14:00:00', eventId: null }),
    ] })
    draw()
    expect(screen.getByRole('status').textContent).toBe('Loading your payments…')
    const rows = within(await screen.findByRole('list', { name: 'Payments' })).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      'Entry: Example Fall Scholastic, K-5For Child One · Tue, Nov 3, 2026$20Receipt',
      'Family membershipFor you · Thu, Oct 1, 2026$25Receipt',
    ])
    expect(screen.getByText('2 payments')).toBeTruthy()
    const receipt = within(rows[0]).getByRole('link', { name: 'Receipt, $20, Entry: Example Fall Scholastic, K-5, for Child One' })
    expect(receipt.getAttribute('href')).toBe('/dashboard?tab=payments&receipt=pay-made-up-1')
    expect(receipt.className).toContain('min-h-11')
    expect(within(rows[1]).getByRole('link', { name: 'Receipt, $25, Family membership, for you' })).toBeTruthy()
    expect(api.getMyPayments).toHaveBeenCalledTimes(1)
    // Nothing is marked refunded, so the note about the mark is not drawn.
    expect(screen.queryByText(REFUNDED_NOTE)).toBeNull()
  })

  it('says "1 payment" for one', async () => {
    api.getMyPayments.mockResolvedValue({ more: false, payments: [payment()] })
    draw()
    expect(await screen.findByText('1 payment')).toBeTruthy()
  })

  it('marks a refunded entry in words and says what the mark means', async () => {
    api.getMyPayments.mockResolvedValue({ more: false, payments: [payment({ refunded: true })] })
    draw()
    const row = within(await screen.findByRole('list', { name: 'Payments' })).getByRole('listitem')
    expect(row.textContent).toContain('Marked refunded')
    expect(screen.getByText(REFUNDED_NOTE)).toBeTruthy()
  })

  it('says there are no payments yet, and offers the tournaments', async () => {
    api.getMyPayments.mockResolvedValue({ more: false, payments: [] })
    draw()
    expect(await screen.findByText('No payments yet. A payment shows here once it has gone through.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Browse tournaments' }).getAttribute('href')).toBe('/tournaments')
    expect(screen.queryByRole('list', { name: 'Payments' })).toBeNull()
  })

  it('says the list could not be loaded, in plain words, and reads again on Try again', async () => {
    api.getMyPayments.mockRejectedValueOnce(new Error('Request failed (500)'))
    draw()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(PAYMENTS_FAILED)
    expect(alert.textContent).not.toContain('500')
    api.getMyPayments.mockResolvedValue({ more: false, payments: [payment()] })
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('list', { name: 'Payments' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(api.getMyPayments).toHaveBeenCalledTimes(2)
  })

  it('shows 20 at a time, and Show more moves the focus to the first new row', async () => {
    const many = Array.from({ length: 45 }, (_, i) => payment({ id: `pay-made-up-${i + 1}`, what: `Entry: Example Event ${i + 1}, Open` }))
    api.getMyPayments.mockResolvedValue({ more: false, payments: many })
    draw()
    const list = await screen.findByRole('list', { name: 'Payments' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(PAYMENTS_PAGE_SIZE)
    fireEvent.click(screen.getByRole('button', { name: 'Show more (20 of 25 left)' }))
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(40))
    expect(document.activeElement?.getAttribute('href')).toBe('/dashboard?tab=payments&receipt=pay-made-up-21')
    fireEvent.click(screen.getByRole('button', { name: 'Show more (5 of 5 left)' }))
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(45))
    expect(screen.queryByRole('button', { name: /Show more/ })).toBeNull()
  })

  it('says the list is the most recent ones when the server holds more', async () => {
    api.getMyPayments.mockResolvedValue({ more: true, payments: [payment(), payment({ id: 'pay-made-up-2' })] })
    draw()
    expect(await screen.findByText('Your 2 most recent payments')).toBeTruthy()
  })

  it('points an entry that still needs paying at Registrations', async () => {
    api.getMyPayments.mockResolvedValue({ more: false, payments: [payment()] })
    draw()
    await screen.findByRole('list', { name: 'Payments' })
    expect(screen.getByRole('link', { name: 'Registrations' }).getAttribute('href')).toBe('/dashboard?tab=registrations')
  })
})

describe('the receipt', () => {
  const open = () => draw(receiptPath('pay-made-up-1'))

  it('reads the one payment the address names, and not the list', async () => {
    api.getMyPayment.mockResolvedValue({ payment: payment(), accountName: 'Parent One' })
    open()
    expect(screen.getByRole('status').textContent).toBe('Loading the receipt…')
    await screen.findByRole('heading', { name: 'Payment receipt' })
    expect(api.getMyPayment).toHaveBeenCalledTimes(1)
    expect(api.getMyPayment).toHaveBeenCalledWith('pay-made-up-1')
    expect(api.getMyPayments).not.toHaveBeenCalled()
  })

  it('says the amount, how it was paid, what for, for whom, the day, the account and the reference', async () => {
    api.getMyPayment.mockResolvedValue({ payment: payment(), accountName: 'Parent One' })
    open()
    const heading = await screen.findByRole('heading', { name: 'Payment receipt' })
    const receipt = heading.closest('article')!
    expect(receipt.textContent).toContain('Louisiana Chess Association')
    expect(receipt.textContent).toContain('$20')
    expect(receipt.textContent).toContain('Paid by card on this site')
    const lines = Array.from(receipt.querySelectorAll('dl > div')).map((d) => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent])
    expect(lines).toEqual([
      ['What for', 'Entry: Example Fall Scholastic, K-5'],
      ['For', 'Child One'],
      ['Date', 'Tuesday, November 3, 2026'],
      ['Account', 'Parent One'],
      ['Reference', 'pay-made-up-1'],
    ])
    expect(receipt.textContent).not.toContain(REFUNDED_NOTE)
    // The focus is on the receipt's heading, since the list it replaced is gone.
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('offers Print, the event and the way back, each 44 pixels tall', async () => {
    api.getMyPayment.mockResolvedValue({ payment: payment(), accountName: 'Parent One' })
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    open()
    await screen.findByRole('heading', { name: 'Payment receipt' })
    const button = screen.getByRole('button', { name: 'Print or save as PDF' })
    expect(button.className).toContain('min-h-11')
    fireEvent.click(button)
    expect(print).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'View the event' }).getAttribute('href')).toBe('/tournaments/t1')
    const back = screen.getByRole('link', { name: 'All payments' })
    expect(back.getAttribute('href')).toBe(PAYMENTS_PATH)
    expect(back.className).toContain('min-h-11')
    print.mockRestore()
  })

  it('has no event link for a membership or a donation', async () => {
    api.getMyPayment.mockResolvedValue({ payment: payment({ kind: 'donation', what: 'Donation', eventId: null, forSelf: true, forName: 'Parent One' }), accountName: 'Parent One' })
    open()
    await screen.findByRole('heading', { name: 'Payment receipt' })
    expect(screen.queryByRole('link', { name: 'View the event' })).toBeNull()
  })

  it('says what the refunded mark means, and how a hand-recorded payment was made', async () => {
    api.getMyPayment.mockResolvedValue({ payment: payment({ refunded: true, method: 'recorded' }), accountName: 'Parent One' })
    open()
    const receipt = (await screen.findByRole('heading', { name: 'Payment receipt' })).closest('article')!
    expect(receipt.textContent).toContain(REFUNDED_NOTE)
    expect(receipt.textContent).toContain('Recorded as paid by the organizers')
  })

  it('shows the server\'s own words for a payment that is not the reader\'s, with the way back', async () => {
    api.getMyPayment.mockRejectedValueOnce(new Error('We could not find that payment on your account.'))
    open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('We could not find that payment on your account.')
    expect(screen.queryByRole('heading', { name: 'Payment receipt' })).toBeNull()
    expect(screen.getByRole('link', { name: 'All payments' })).toBeTruthy()
    api.getMyPayment.mockResolvedValue({ payment: payment(), accountName: 'Parent One' })
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Payment receipt' })).toBeTruthy()
  })

  it('has words of its own when the failure has none', async () => {
    api.getMyPayment.mockRejectedValueOnce('down')
    open()
    expect((await screen.findByRole('alert')).textContent).toContain(RECEIPT_FAILED)
  })
})
