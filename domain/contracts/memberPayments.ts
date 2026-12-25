// domain/contracts/memberPayments.ts
// The contracts of My LCA's Payments list and its receipts (memberPayments):
// GET /api/me/payments, the signed-in member's payments and their
// children's, and GET /api/me/payments/:id, one of them for its receipt.
// Each answer names the member, their children, and nobody else. No answer
// carries a card number, an email address or anything of Stripe's.
import { z } from 'zod'

export const memberPaymentSchema = z.strictObject({
  /** The payment's id on the site, which the receipt shows as its reference. */
  id: z.string().min(1),
  /** An entry, a membership, a donation, or a charge that did not settle an entry. */
  kind: z.enum(['entry', 'membership', 'donation', 'extra']),
  /** What was paid for, in words. */
  what: z.string().min(1),
  /** Who it was for, by name. */
  forName: z.string().min(1),
  /** True when it was for the member reading it, false for one of their children. */
  forSelf: z.boolean(),
  /** Whole cents, above 0. */
  amountCents: z.number().int().positive(),
  /** The payment's date as stored, UTC, "2026-11-02 15:04:05". */
  paidAt: z.string().min(1),
  /** A card checkout, or the organizers' own mark on the entry (cash at the event). */
  method: z.enum(['card', 'recorded']),
  /** The organizers marked the entry refunded. */
  refunded: z.boolean(),
  /** The event of an entry, or null. */
  eventId: z.string().nullable(),
})

export const memberPaymentsResponseSchema = z.strictObject({
  payments: z.array(memberPaymentSchema),
  /** True when there are more than the answer lists. */
  more: z.boolean(),
})

export const memberPaymentReceiptResponseSchema = z.strictObject({
  payment: memberPaymentSchema,
  /** The name on the account that is reading the receipt. */
  accountName: z.string(),
})

export type MemberPaymentAnswer = z.infer<typeof memberPaymentSchema>
export type MemberPaymentsResponse = z.infer<typeof memberPaymentsResponseSchema>
export type MemberPaymentReceiptResponse = z.infer<typeof memberPaymentReceiptResponseSchema>
