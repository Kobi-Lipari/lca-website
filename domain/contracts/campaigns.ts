// domain/contracts/campaigns.ts
// The contracts of Group email's letter to chosen people, behind
// requireMailer:
// - GET /api/admin/campaigns, the last 50 sends and, since a letter to chosen
//   people may be sent later (migration 0090), the letters waiting for their
//   time or held, each with its time, who gave it by name and why it was not
//   sent;
// - POST /api/admin/campaigns, a letter to the people picked by hand
//   (decision 107), sent now, or, with sendAt, kept for its time as a row of
//   email_campaign_schedules;
// - PUT and DELETE /api/admin/campaigns/:id/schedule, a waiting letter's time
//   changed, or the letter stopped before it goes.
// Response schemas are strict, like the other contracts. The requests are
// loose, as every request schema is, so a key a page sends beside the ones
// named here passes through and is ignored.
import { z } from 'zod'
import { idSchema, storedTimestampSchema } from './common'

/**
 * Where a row of Sent stands. A send: 'sending' until every row is tried, then 'completed', or 'failed' when nothing
 * went. A letter to chosen people given a time: 'scheduled' while it waits, and 'held' when the worker held it, or once
 * it is more than 6 hours past its time.
 */
export const campaignStatusSchema = z.enum(['sending', 'completed', 'failed', 'scheduled', 'held'])

const countSchema = z.number().int().min(0)

/**
 * One row of Sent as GET /api/admin/campaigns lists it: a send ('campaign'), or a letter given a time that has not gone
 * ('schedule'), whose id is the one PUT and DELETE .../schedule take. A send made at once has no time and no name of who
 * gave it; a letter's counts of sent and failed are 0, and completed_at is when it was held.
 */
export const campaignSummarySchema = z.strictObject({
  kind: z.enum(['campaign', 'schedule']),
  id: idSchema,
  subject: z.string(),
  total_recipients: countSchema,
  sent_count: countSchema,
  failed_count: countSchema,
  status: campaignStatusSchema,
  created_at: storedTimestampSchema,
  completed_at: storedTimestampSchema.nullable(),
  /** The list a newsletter's send went on; null for a Group email send, which the page may stop while it sends, and for a letter. */
  list_id: z.string().nullable(),
  /** The time it is or was to go, in UTC as the table keeps its times; the page reads it in Central. */
  send_at: storedTimestampSchema.nullable(),
  /** Who gave or last changed that time, by name; null once that account is gone. */
  scheduled_by_name: z.string().nullable(),
  /** Why a letter given a time was not sent, in words, as the worker wrote it; empty for a send. */
  held_reason: z.string().nullable(),
})

/** GET /api/admin/campaigns: every letter still waiting, earliest time first; then the last 50 sends and held letters, newest first. */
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

/**
 * The 201 of POST /api/admin/campaigns: a send started now, by its campaign id; or a letter kept for its time, by the
 * id PUT and DELETE .../schedule take, with that time and how many it would go to now.
 */
export const createCampaignResponseSchema = z.discriminatedUnion('status', [
  z.strictObject({ campaignId: idSchema, totalRecipients: countSchema, status: z.literal('sending') }),
  z.strictObject({ scheduleId: idSchema, totalRecipients: countSchema, status: z.literal('scheduled'), sendAt: storedTimestampSchema }),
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
  scheduleId: idSchema,
  status: z.literal('scheduled'),
  changed: z.boolean(),
  schedule: campaignScheduleSchema,
})

/** The 200 of DELETE .../schedule, "Stop it": the letter stopped, nothing sent, and how many people it would have gone to. */
export const campaignStoppedResponseSchema = z.strictObject({
  scheduleId: idSchema,
  status: z.literal('stopped'),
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
