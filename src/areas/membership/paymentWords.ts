// src/areas/membership/paymentWords.ts
//
// The words My LCA's Payments list and its receipts share (memberPayments):
// an amount, the day of a payment in Central time with its weekday, how it
// was paid and who it was for. Pure functions; nothing here reads a switch,
// calls the server or draws a thing.
import type { MemberPaymentAnswer } from '@domain/contracts/memberPayments'

/** The address of the Payments list in My LCA. */
export const PAYMENTS_PATH = '/dashboard?tab=payments'

/** The query parameter that names the payment whose receipt is open. */
export const RECEIPT_PARAM = 'receipt'

/** The address of a payment's receipt, inside the Payments item. */
export const receiptPath = (paymentId: string) => `${PAYMENTS_PATH}&${RECEIPT_PARAM}=${encodeURIComponent(paymentId)}`

/** Whole cents as dollars: "$25", "$12.50", "$1,250". */
export function moneyWords(amountCents: number): string {
  const whole = amountCents % 100 === 0
  return (amountCents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })
}

/** The instant a stored stamp stands for: UTC with no zone as the database writes it, or as it says when it carries one. Null when it cannot be read. */
function instantOf(stored: string): Date | null {
  const v = stored.trim()
  const ms = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(v) ? Date.parse(v) : Date.parse(`${v.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? new Date(ms) : null
}

/** "Monday, November 2, 2026" in Central time for a stored stamp; "Date not recorded" when it cannot be read. */
export function paidDayWords(paidAt: string): string {
  const at = instantOf(paidAt)
  if (!at) return 'Date not recorded'
  return at.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' })
}

/** "Mon, Nov 2, 2026" in Central time, for a row of the list. */
export function paidDayShort(paidAt: string): string {
  const at = instantOf(paidAt)
  if (!at) return 'Date not recorded'
  return at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' })
}

/** How the payment was made, in a sentence of the receipt. */
export function methodWords(payment: Pick<MemberPaymentAnswer, 'method'>): string {
  return payment.method === 'card' ? 'Paid by card on this site' : 'Recorded as paid by the organizers'
}

/** "For you" or "For Child One". */
export function forWords(payment: Pick<MemberPaymentAnswer, 'forSelf' | 'forName'>): string {
  return payment.forSelf ? 'For you' : `For ${payment.forName}`
}

/** What the "Marked refunded" tag means, said once under the list and on the receipt. */
export const REFUNDED_NOTE = 'Marked refunded by the organizers. Refunds are sent by the organizers, not by this page.'
