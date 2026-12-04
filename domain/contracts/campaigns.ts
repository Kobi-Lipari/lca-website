// domain/contracts/campaigns.ts
// The contracts of Group email's letter to chosen people, behind
// requireMailer:
// - GET /api/admin/campaigns, the last 50 sends, each with its time, who
//   gave it by name and why it was not sent at it, since a letter to chosen
//   people may be sent later (migration 0084);
// - POST /api/admin/campaigns, a letter to the people picked by hand
//   (decision 107), sent now, or, with sendAt, kept for its time;
// - PUT and DELETE /api/admin/campaigns/:id/schedule, a waiting letter's time
//   changed, or the letter stopped before it goes.
// Response schemas are strict, like the other contracts. The requests are
// loose, as every request schema is, so a key a page sends beside the ones
// named here passes through and is ignored.
import { z } from 'zod'
import { idSchema, storedTimestampSchema } from './common'

/**
 * Where a send stands: 'sending' until every row is tried, then 'completed', or 'failed' when nothing went (a stopped
 * or held letter too); and 'scheduled' for a letter to chosen people waiting for its time.
 */
export const campaignStatusSchema = z.enum(['sending', 'completed', 'failed', 'scheduled'])

const countSchema = z.number().int().min(0)

/** One send as GET /api/admin/campaigns lists it. Its time, the name of who gave it and why it was not sent at it are empty for a send made at once. */
export const campaignSummarySchema = z.strictObject({
  id: idSchema,
  subject: z.string(),
  total_recipients: countSchema,
  sent_count: countSchema,
  failed_count: countSchema,
  status: campaignStatusSchema,
  created_at: storedTimestampSchema,
  completed_at: storedTimestampSchema.nullable(),
  /** The time it is or was to go, in UTC as the table keeps its times; the page reads it in Central. */
  send_at: storedTimestampSchema.nullable(),
  /** Who gave or last changed that time, by name; null once that account is gone. */
  scheduled_by_name: z.string().nullable(),
  /** Why a letter given a time was not sent at it, in words, as the worker or a stop wrote it. */
  held_reason: z.string().nullable(),
})

/** GET /api/admin/campaigns: the last 50 sends, newest first. */
export const campaignsResponseSchema = z.strictObject({
  campaigns: z.array(campaignSummarySchema),
})

/** The words for a time that is not text. */
const SEND_AT_WORDS = 'Pick a day and a time.'

/**
 * POST /api/admin/campaigns: the subject and the letter, the members picked by hand by id and the addresses typed in,
 * with onlySelected true (decision 107; filter and excludeMemberIds are never read), and sendAt, when it is to go
 * later: send_at's own text, UTC "YYYY-MM-DD HH:MM:00", as centralInstant in domain/mail/sendLater.ts gives it for a
 * Central day and time. The server refuses a time in words when it cannot be read, is not a whole minute, is not more
 * than 10 minutes ahead or is more than a year ahead, and any time while sending later is switched off.
 */
export const createCampaignRequestSchema = z.looseObject({
  subject: z.string(),
  bodyHtml: z.string(),
  filter: z.unknown().optional(),
  excludeMemberIds: z.array(z.string()).optional(),
  includeMemberIds: z.array(z.string()).optional(),
  onlySelected: z.boolean().optional(),
  extraEmails: z.array(z.string()).optional(),
  sendAt: z.string({ error: SEND_AT_WORDS }).optional(),
})

/** The 201 of POST /api/admin/campaigns: a send started now, or a letter kept for its time, with that time. */
export const createCampaignResponseSchema = z.discriminatedUnion('status', [
  z.strictObject({ campaignId: idSchema, totalRecipients: countSchema, status: z.literal('sending') }),
  z.strictObject({ campaignId: idSchema, totalRecipients: countSchema, status: z.literal('scheduled'), sendAt: storedTimestampSchema }),
])

/** PUT /api/admin/campaigns/:id/schedule: the new time, in the form POST takes it. */
export const campaignScheduleRequestSchema = z.looseObject({
  sendAt: z.string({ error: SEND_AT_WORDS }).max(40, SEND_AT_WORDS),
})

/** A waiting letter's time, as the answers give it. */
export const campaignScheduleSchema = z.strictObject({
  sendAt: storedTimestampSchema,
  /** Who gave or last changed the time, by name; null once that account is gone. */
  scheduledBy: z.string().nullable(),
  scheduledAt: storedTimestampSchema,
})

/** The 200 of PUT .../schedule: the letter's time as it now stands, and whether this request changed it. */
export const campaignScheduleResponseSchema = z.strictObject({
  campaignId: idSchema,
  status: z.literal('scheduled'),
  changed: z.boolean(),
  schedule: campaignScheduleSchema,
})

/** The 200 of DELETE .../schedule, "Stop it": the letter ended, nothing sent, and how many people it was not sent to. */
export const campaignStoppedResponseSchema = z.strictObject({
  campaignId: idSchema,
  status: z.literal('failed'),
  heldReason: z.string(),
  notSent: countSchema,
})

export type CampaignStatus = z.infer<typeof campaignStatusSchema>
export type CampaignSummary = z.infer<typeof campaignSummarySchema>
export type CampaignsResponse = z.infer<typeof campaignsResponseSchema>
export type CreateCampaignRequest = z.infer<typeof createCampaignRequestSchema>
export type CreateCampaignResponse = z.infer<typeof createCampaignResponseSchema>
export type CampaignScheduleRequest = z.infer<typeof campaignScheduleRequestSchema>
export type CampaignSchedule = z.infer<typeof campaignScheduleSchema>
export type CampaignScheduleResponse = z.infer<typeof campaignScheduleResponseSchema>
export type CampaignStoppedResponse = z.infer<typeof campaignStoppedResponseSchema>
