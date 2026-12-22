// domain/contracts/adminHome.ts
// The contracts of the admin home (WS08, adminHome): GET /api/admin/queue (the merged Needs attention queue),
// GET /api/admin/automations (the health of the scheduled jobs), POST /api/admin/automations/:id/seen (mark a failed
// run seen) and GET /api/admin/summary (the counts WS13's Admin row reads).
//
// Response schemas are strict, like the other contracts; the request is loose, as every request schema is.
import { z } from 'zod'
import { storedTimestampSchema } from './common'

/** The sources of a queue row (functions/utils/admin/queue.ts QUEUE_KINDS). */
export const QUEUE_KIND_VALUES = [
  'automation_failure',
  'email_failure',
  'approval',
  'support',
  'board_ticket',
  'club_report',
  'rep_request',
  'listing_report',
  'event_report',
  'payout_request',
  'payment_review',
] as const

export const queueKindSchema = z.enum(QUEUE_KIND_VALUES)

export const queueItemSchema = z.strictObject({
  kind: queueKindSchema,
  id: z.string().min(1),
  source: z.string().min(1),
  title: z.string().min(1),
  detail: z.string().nullable(),
  since: storedTimestampSchema,
  href: z.string().startsWith('/'),
})

/** GET /api/admin/queue: every row, oldest first, and how many each source holds. */
export const queueResponseSchema = z.strictObject({
  items: z.array(queueItemSchema),
  total: z.number().int().min(0),
  counts: z.strictObject(Object.fromEntries(QUEUE_KIND_VALUES.map((k) => [k, z.number().int().min(0)])) as Record<(typeof QUEUE_KIND_VALUES)[number], z.ZodNumber>),
})

export const automationRowSchema = z.strictObject({
  job: z.string().min(1),
  label: z.string().min(1),
  runId: z.number().int(),
  lastRunAt: storedTimestampSchema,
  outcome: z.enum(['ok', 'partial', 'failed', 'missed']),
  sentCount: z.number().int().min(0).nullable(),
  failedCount: z.number().int().min(0).nullable(),
  detail: z.string().nullable(),
  seen: z.boolean(),
  needsLook: z.boolean(),
})

/** GET /api/admin/automations: one row per job that has recorded a run, those needing a look first. */
export const automationsResponseSchema = z.strictObject({
  jobs: z.array(automationRowSchema),
  needLook: z.number().int().min(0),
})

/** POST /api/admin/automations/:id/seen's body: none is read. */
export const automationSeenRequestSchema = z.looseObject({})

/** POST /api/admin/automations/:id/seen: the run marked seen. */
export const automationSeenResponseSchema = z.strictObject({ runId: z.number().int(), seen: z.literal(true) })

/** GET /api/admin/summary: the counts WS13's Admin row shows. */
export const adminSummaryResponseSchema = z.strictObject({
  needsAttention: z.number().int().min(0),
  automationsNeedLook: z.number().int().min(0),
})

/** GET and PUT /api/admin/queue/recipients: who gets the morning Needs attention email besides every LCA admin. */
export const queueRecipientsResponseSchema = z.strictObject({
  /** LCA admins with an address: always included, never listed by name or address, and not removable. */
  admins: z.number().int().min(0),
  /** How many people the email goes to now, LCA admins included. */
  people: z.number().int().min(0),
  roles: z.array(z.strictObject({ value: z.string().min(1), label: z.string().min(1) })),
  seats: z.array(z.strictObject({ slug: z.string().min(1), label: z.string().min(1) })),
  members: z.array(z.strictObject({ id: z.string().min(1), name: z.string() })),
  options: z.strictObject({
    roles: z.array(z.strictObject({ value: z.string().min(1), label: z.string().min(1) })),
    seats: z.array(z.strictObject({ slug: z.string().min(1), label: z.string().min(1) })),
  }),
})

/** PUT /api/admin/queue/recipients: the extras as they should be (the whole list, not a change). */
export const queueRecipientsRequestSchema = z.looseObject({
  roles: z.array(z.string()).optional(),
  seats: z.array(z.string()).optional(),
  members: z.array(z.string()).optional(),
})

export type QueueRecipientsResponse = z.infer<typeof queueRecipientsResponseSchema>
export type QueueItemShape = z.infer<typeof queueItemSchema>
export type QueueResponse = z.infer<typeof queueResponseSchema>
export type AutomationRowShape = z.infer<typeof automationRowSchema>
export type AutomationsResponse = z.infer<typeof automationsResponseSchema>
export type AdminSummaryResponse = z.infer<typeof adminSummaryResponseSchema>
export type AutomationSeenResponse = z.infer<typeof automationSeenResponseSchema>
