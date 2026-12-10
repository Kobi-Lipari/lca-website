// domain/contracts/selfServe.ts
// The contracts of the self-serve admin endpoints: external tournaments added
// by hand (/api/admin/manual-events), the merged groups of external events
// (/api/admin/event-merges) and inviting a member (/api/admin/members/invite).
import { z } from 'zod'

const text = z.string().nullable()

/** One manually added tournament, as it is stored and as the form sends it. */
export const manualEventSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  start_date: z.string(),
  end_date: text,
  organizer: text,
  city: text,
  state: text,
  venue: text,
  rating_system: text,
  eligibility: text,
  contact: text,
  link: text,
})

/** The form's body: every field of the event but its id. Checked by validateManualEvent, whose words come back on a 400. */
export const manualEventRequestSchema = z.record(z.string(), z.unknown())

const scopeSchema = z.union([z.strictObject({ kind: z.literal('all') }), z.strictObject({ kind: z.literal('state'), state: z.string() })])

export const manualEventsResponseSchema = z.strictObject({
  events: z.array(manualEventSchema.extend({ created_by: text.optional(), created_at: text.optional(), reviewed_at: text.optional(), created_by_name: text.optional() })),
  scope: scopeSchema,
})
export const manualEventResponseSchema = z.strictObject({ event: manualEventSchema, reviewed: z.boolean() })
export const okResponseSchema = z.strictObject({ ok: z.literal(true) })

const briefSchema = z.strictObject({
  id: z.string(), name: z.string(), start_date: z.string(), city: text, state: text, origin: z.enum(['feed', 'manual']),
})
export const eventMergesResponseSchema = z.strictObject({
  groups: z.array(z.strictObject({ kept: briefSchema, merged: z.array(briefSchema) })),
  /** Same title and time, kept apart by the merge (two people's entries, or another state or city): for an admin to mark "not the same" or remove one. */
  possible: z.array(z.tuple([briefSchema, briefSchema])),
  overrides: z.array(z.strictObject({ pair_key: z.string(), created_at: z.string().nullable() })),
})
export const EVENT_ID_MAX = 100
export const eventMergePairRequestSchema = z.strictObject({ a: z.string().max(EVENT_ID_MAX), b: z.string().max(EVENT_ID_MAX) })
export const eventMergeSplitResponseSchema = z.strictObject({ ok: z.literal(true), pairKey: z.string() })

export const inviteMemberRequestSchema = z.record(z.string(), z.unknown())
/** POST /api/admin/members/invite/resend: send an existing member a new one-time sign-in link. */
export const resendSignInRequestSchema = z.strictObject({ email: z.string().max(254) })
export const resendSignInResponseSchema = z.strictObject({ sent: z.boolean() })

export const inviteMemberResponseSchema = z.strictObject({
  member: z.strictObject({ id: z.string(), fullName: z.string(), role: z.string() }),
  emailSent: z.boolean(),
})

/** A 400 from a form: the sentence and the words for each field. */
export const fieldErrorsBodySchema = z.strictObject({ error: z.string(), errors: z.record(z.string(), z.string()) })
