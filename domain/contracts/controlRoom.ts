// The contract of the control room's read (controlRoom): GET /api/admin/control-room, the health of the site's parts
// and the wellness of the association as numbers. Read only. Nothing here carries an address, and the one part that
// names people, who holds admin, is sent to an LCA admin alone.
//
// The response schema is strict, like the other contracts.
import { z } from 'zod'
import { PAUSE_SETTINGS } from '../settings/siteSettings'
import { storedTimestampSchema } from './common'

/** How a check reads. 'unknown' is a check this read cannot make, or whose data is not there yet. */
export const HEALTH_STATES = ['ok', 'warn', 'bad', 'unknown'] as const
export const healthStateSchema = z.enum(HEALTH_STATES)

/** The checks, in the order the page lists them. */
export const HEALTH_CHECK_IDS = ['database', 'jobs', 'facebook', 'instagram', 'email', 'mail_archive', 'payments', 'sign_in', 'us_chess'] as const
export const healthCheckIdSchema = z.enum(HEALTH_CHECK_IDS)

export const healthCheckSchema = z.strictObject({
  id: healthCheckIdSchema,
  /** 'core' is the site itself; 'connection' is a service the site talks to. */
  group: z.enum(['core', 'connection']),
  label: z.string().min(1),
  state: healthStateSchema,
  /** One plain line on how it stands. */
  summary: z.string().min(1),
  /** When the trouble began, as the database stores a time (UTC); null while the check is ok or unknown. */
  since: storedTimestampSchema.nullable(),
  /** The steps to fix it, in order; empty while the check is ok. */
  fix: z.array(z.string().min(1)),
})

/** A measure of storage or use. `limit` is null where the site knows no limit. */
export const healthLimitSchema = z.strictObject({
  id: z.enum(['database_bytes', 'mail_archive_bytes', 'emails_today']),
  label: z.string().min(1),
  unit: z.enum(['bytes', 'count']),
  used: z.number().min(0),
  limit: z.number().min(0).nullable(),
})

export const controlRoomHealthSchema = z.strictObject({
  /** The worst state among the checks, 'unknown' left out. */
  overall: z.enum(['ok', 'warn', 'bad']),
  /** How many checks read warn or bad. */
  needLook: z.number().int().min(0),
  checks: z.array(healthCheckSchema),
  limits: z.array(healthLimitSchema),
})

const count = z.number().int().min(0)

export const controlRoomWellnessSchema = z.strictObject({
  memberships: z.strictObject({
    active: count,
    /** Membership payments completed in the last 30 days: new members and renewals together. */
    paid30: count,
    /** Of paid30, the first membership payment a person ever made; left out until the fuller view is on (wellnessView). */
    joined30: count.optional(),
    /** Of paid30, the rest: a payment by someone who had paid before. Left out with joined30. */
    renewed30: count.optional(),
    /** Memberships whose last day fell in the last 30 days. */
    lapsed30: count,
    /** Active memberships whose last day falls in the next 30 days. */
    lapsing30: count,
    /** Twelve weeks, oldest first; `start` is the week's first day (UTC, YYYY-MM-DD). */
    weeks: z.array(z.strictObject({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), paid: count, lapsed: count })),
  }),
  /** The next events on the site that take entries, soonest first. */
  events: z.array(z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    date: z.string().min(1),
    entries: count,
    paid: count,
    capacity: count.nullable(),
  })),
  /** Card checkouts begun and never confirmed. */
  stuckPayments: z.strictObject({ count, oldestSince: storedTimestampSchema.nullable() }),
  /** Card payments that failed in the last 30 days, and when the latest did; left out until the fuller view is on (wellnessView). */
  failedPayments: z.strictObject({ count, latestAt: storedTimestampSchema.nullable() }).optional(),
  /** Support tickets nobody has closed. */
  messages: z.strictObject({ open: count, waitingLong: count, oldestSince: storedTimestampSchema.nullable() }),
  stale: z.strictObject({
    /** Clubs nobody has confirmed within the stale window. */
    clubs: count,
    /** Events still marked upcoming whose date has passed. */
    events: count,
  }),
})

/** One pause as the page lists it. No person is named: who paused it is in Site settings and the log, for an LCA admin. */
export const controlPauseSchema = z.strictObject({
  name: z.enum(['emailPaused', ...PAUSE_SETTINGS]),
  label: z.string().min(1),
  /** One line on what stops while it is paused. */
  help: z.string().min(1),
  /** What a visitor is told while it is paused; null where no visitor meets it (email). */
  visitorWords: z.string().min(1).nullable(),
  /** Whether those words are the admin's own, in place of the standard ones. */
  ownWords: z.boolean(),
  paused: z.boolean(),
  /** When it was last changed, as the database stores a time (UTC); null when nobody has changed it. */
  changedAt: storedTimestampSchema.nullable(),
})

/** One person whose role opens Admin. Sent to an LCA admin alone. */
export const adminHolderSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  /** The role in words: "Admin", or a role that looks only. */
  role: z.string().min(1),
  /** Whether the role may change things, with the second sign-in step. */
  canChange: z.boolean(),
  /** Whether the second sign-in step is set up; null when the sign-in service could not say. */
  secondStep: z.boolean().nullable(),
})

/** A scheduled job that can be run by hand. */
export const runnableJobSchema = z.strictObject({ job: z.string().min(1), label: z.string().min(1), what: z.string().min(1) })

/** POST /api/admin/control-room: run one listed job now. */
export const controlRoomRunRequestSchema = z.looseObject({ action: z.literal('run_job'), job: z.string().min(1).max(80) })

/** POST /api/admin/control-room: how the run went. */
export const controlRoomRunResponseSchema = z.strictObject({
  job: z.string().min(1),
  label: z.string().min(1),
  outcome: z.enum(['ok', 'partial', 'failed']),
  detail: z.string().min(1),
})

/** A change set to happen later. No person is named. */
export const scheduledChangeSchema = z.strictObject({
  name: z.string().min(1),
  label: z.string().min(1),
  /** The value it takes, in words: "On", "Off" or "All events". */
  to: z.string().min(1),
  /** When, as the database stores a time (UTC). */
  at: storedTimestampSchema,
  /** When, in Central time, in words. */
  when: z.string().min(1),
})

/** A setting a change can be scheduled for, with the values it can take. */
export const schedulableSchema = z.strictObject({
  name: z.string().min(1),
  label: z.string().min(1),
  values: z.array(z.strictObject({ value: z.string().min(1), words: z.string().min(1) })),
})

export const controlRoomControlsSchema = z.strictObject({
  /** The changes set to happen later that still wait; empty until that is on this site (scheduledChanges). */
  scheduled: z.array(scheduledChangeSchema),
  /** What a change can be scheduled for; empty until that is on this site. */
  schedulable: z.array(schedulableSchema),
  /** The jobs that can be run by hand; empty until that is on this site (jobRuns). */
  jobs: z.array(runnableJobSchema),
  /** Who holds admin, for an LCA admin; null for a role that looks only. */
  holders: z.array(adminHolderSchema).nullable(),
  /** The pauses this site has: the pause of email always, and the control room's own once they are on (sitePauses). */
  pauses: z.array(controlPauseSchema),
})

/** GET /api/admin/control-room. */
export const controlRoomResponseSchema = z.strictObject({
  /** When this was read, as the database stores a time (UTC). */
  checkedAt: storedTimestampSchema,
  health: controlRoomHealthSchema,
  wellness: controlRoomWellnessSchema,
  controls: controlRoomControlsSchema,
})

export type HealthState = z.infer<typeof healthStateSchema>
export type HealthCheckId = z.infer<typeof healthCheckIdSchema>
export type HealthCheckShape = z.infer<typeof healthCheckSchema>
export type HealthLimitShape = z.infer<typeof healthLimitSchema>
export type ControlRoomHealth = z.infer<typeof controlRoomHealthSchema>
export type ControlRoomWellness = z.infer<typeof controlRoomWellnessSchema>
export type AdminHolderShape = z.infer<typeof adminHolderSchema>
export type ControlPauseShape = z.infer<typeof controlPauseSchema>
export type ControlRoomControls = z.infer<typeof controlRoomControlsSchema>
export type ScheduledChangeShape = z.infer<typeof scheduledChangeSchema>
export type SchedulableShape = z.infer<typeof schedulableSchema>
export type RunnableJobShape = z.infer<typeof runnableJobSchema>
export type ControlRoomRunResponse = z.infer<typeof controlRoomRunResponseSchema>
export type ControlRoomResponse = z.infer<typeof controlRoomResponseSchema>
