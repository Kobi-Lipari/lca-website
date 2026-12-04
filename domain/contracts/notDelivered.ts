// domain/contracts/notDelivered.ts
// The contracts of the Not delivered list (decision 107): GET /api/admin/mail/not-delivered and
// POST /api/admin/mail/not-delivered/clear. Both answer 404 while the mail tools' switch is unset, and only an LCA
// admin with a second factor, the President seat's holder and the Media manager seat's holder are let in. The list
// starts at NOT_DELIVERED_SINCE (domain/mail/notDelivered.ts), the cutover to Amazon SES.
//
// Response schemas are strict, like the other contracts; the request is loose, as every request schema is.
import { z } from 'zod'
import { NOT_DELIVERED_REASONS } from '../mail/notDelivered'
import { storedTimestampSchema } from './common'

/** One address on the list: the whole address, why mail no longer goes to it, Amazon's word for a bounce, and when. */
export const notDeliveredAddressSchema = z.strictObject({
  address: z.string().min(1),
  reason: z.enum(NOT_DELIVERED_REASONS),
  detail: z.string().nullable(),
  at: storedTimestampSchema,
  /** Whether Clear may take it off: a bounce or an LCA admin's stop, never a spam report. */
  clearable: z.boolean(),
})

/**
 * GET /api/admin/mail/not-delivered: the list since `since`, newest first, at most `limit` rows, with `more` true
 * when there were more; and the bounce rate Amazon watches, from what the site records since then: the permanent
 * bounces of addresses a list or group message went to (Amazon's own suppressions left out, those cleared since kept)
 * over those messages; percent null before any went.
 */
export const notDeliveredResponseSchema = z.strictObject({
  since: storedTimestampSchema,
  addresses: z.array(notDeliveredAddressSchema),
  more: z.boolean(),
  bounceRate: z.strictObject({
    bounces: z.number().int().min(0),
    sent: z.number().int().min(0),
    percent: z.number().min(0).nullable(),
  }),
})

/** POST /api/admin/mail/not-delivered/clear's body: the address to clear, as the list gave it. */
export const notDeliveredClearRequestSchema = z.looseObject({
  address: z.string({ error: 'Name the address to clear.' }).trim().min(1, 'Name the address to clear.').max(320, 'That address is too long.'),
})

/** POST /api/admin/mail/not-delivered/clear: the address cleared and why it had been stopped. */
export const notDeliveredClearResponseSchema = z.strictObject({
  cleared: z.strictObject({ address: z.string().min(1), reason: z.enum(['bounce', 'admin']) }),
})

export type NotDeliveredAddress = z.infer<typeof notDeliveredAddressSchema>
export type NotDeliveredResponse = z.infer<typeof notDeliveredResponseSchema>
export type NotDeliveredClearResponse = z.infer<typeof notDeliveredClearResponseSchema>
