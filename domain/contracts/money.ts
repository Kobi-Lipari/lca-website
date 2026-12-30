// domain/contracts/money.ts
// The contract of the Money page: GET /api/admin/money, read from the stored
// payment records. Every amount is a whole number of cents. No answer carries
// card data, an email address or anything of Stripe's.
import { z } from 'zod'

const moneyKindSchema = z.enum(['entry', 'membership', 'donation', 'extra', 'other'])

/** 'paid' and 'refunded' are money the site recorded as received; 'unpaid' and 'failed' are not. */
const moneyStatusSchema = z.enum(['paid', 'refunded', 'unpaid', 'failed'])

export const moneyPaymentSchema = z.strictObject({
  id: z.string().min(1),
  /** Louisiana's calendar day of the stored time, "2026-12-10". */
  day: z.string().min(1),
  kind: moneyKindSchema,
  /** What it was for, in words. */
  what: z.string().min(1),
  /** Who it was for or from, by name. */
  who: z.string().min(1),
  /** Whole cents, above 0. */
  amountCents: z.number().int().positive(),
  status: moneyStatusSchema,
  /** How much of it went back: all of it when the status is 'refunded', part of it or 0 otherwise. */
  refundedCents: z.number().int().nonnegative(),
  /** False when the site holds no card payment for it: cash or another payment marked by hand. */
  card: z.boolean(),
  /** Something to know about it, or null. */
  note: z.string().nullable(),
})

/** received is all money recorded as received; refunded is the part of it that went back; net is the difference. */
const sum = {
  count: z.number().int().nonnegative(),
  receivedCents: z.number().int().nonnegative(),
  refundedCents: z.number().int().nonnegative(),
  netCents: z.number().int().nonnegative(),
}

const totals = { ...sum, byKind: z.array(z.strictObject({ ...sum, kind: moneyKindSchema })) }

const problemGroupSchema = z.strictObject({
  key: z.enum(['held', 'refundsNeeded', 'extraCharges', 'paidAfterWithdrawal', 'unconfirmed']),
  rows: z.array(z.strictObject({
    id: z.string().min(1),
    who: z.string(),
    what: z.string(),
    amountCents: z.number().int().nonnegative(),
    /** The stored time, UTC. */
    since: z.string(),
  })),
})

export const moneyResponseSchema = z.strictObject({
  /** The month the list and `totals` cover, "2026-12", or 'all'. */
  month: z.string().min(1),
  /** Every month with a payment record, newest first, with its totals. */
  months: z.array(z.strictObject({ ...totals, month: z.string().min(1) })),
  totals: z.strictObject(totals),
  /** Newest first. Received money only, unless unpaid and failed records were asked for. */
  payments: z.array(moneyPaymentSchema),
  /** How many unpaid and failed records the month holds. */
  notReceived: z.number().int().nonnegative(),
  /** Held and problem card payments, whatever the month. Only groups that have rows. */
  problems: z.array(problemGroupSchema),
})

export type MoneyResponse = z.infer<typeof moneyResponseSchema>
export type MoneyPayment = z.infer<typeof moneyPaymentSchema>
export type MoneyKind = z.infer<typeof moneyKindSchema>
export type MoneyStatus = z.infer<typeof moneyStatusSchema>
export type MoneyTotals = MoneyResponse['totals']
export type MoneySum = Omit<MoneyTotals, 'byKind'>
export type MoneyProblemGroup = z.infer<typeof problemGroupSchema>
export type MoneyProblem = MoneyProblemGroup['rows'][number]
