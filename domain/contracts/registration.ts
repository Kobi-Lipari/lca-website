// domain/contracts/registration.ts
// Contracts for a player's own entries: entering one player, entering a
// family in one checkout, and changing an entry afterwards; and for the
// entries a director makes from the manage page: a walk-in at the door and
// a spot offered to a player on the waitlist.
//
// Request schemas are loose (unknown keys pass through) and name the bodies
// createRegistration, createBatchRegistration, updateRegistration,
// adminAddWalkIn and offerWaitlistSpot in src/lib/api.ts send. Response schemas are strict: when a migration adds a
// column to registrations (the single entry and the edit answer with every
// column), add it here in the same change.
import { z } from 'zod'
import { dollarsSchema, idSchema, storedTimestampSchema } from './common'

/** The CHECK on registrations.payment_status. */
export const registrationPaymentStatusSchema = z.enum(['pending', 'paid', 'refunded'])

/**
 * Every column of registrations, as SELECT * returns it. bye_rounds is the
 * stored JSON text here; the edit answer parses it (registrationEditSchema).
 * withdrawn_at and checked_in_at are written by the handlers as ISO
 * timestamps, registered_at and waitlisted_at by SQLite's datetime('now').
 */
export const registrationRowSchema = z.strictObject({
  id: idSchema,
  tournament_id: idSchema,
  member_id: idSchema,
  section: z.string(),
  payment_status: registrationPaymentStatusSchema,
  registered_at: storedTimestampSchema,
  bye_rounds: z.string().nullable(),
  withdrawn_at: z.string().nullable(),
  checked_in_at: z.string().nullable(),
  rating_at_entry: z.number().int().nullable(),
  /** The grade range the player confirmed, "min-max" with K = 0; never a grade. */
  grade: z.string().nullable(),
  waitlisted_at: storedTimestampSchema.nullable(),
  section_id: idSchema.nullable(),
  schedule_id: idSchema.nullable(),
})

/** Rounds a player asks to sit out, numbered from 1. The handlers check them against the event. */
const byeRoundsSchema = z.array(z.number())

/** "min-max" with K = 0, e.g. "0-8" for "8th grade or below". The player ticks a box; no grade is asked. */
const gradeRangeSchema = z.string().nullable()

/** POST /api/registrations (createRegistration). */
export const createRegistrationRequestSchema = z.looseObject({
  tournamentId: z.string({ error: 'Choose a tournament.' }).min(1, 'Choose a tournament.'),
  section: z.string({ error: 'Choose a section.' }).min(1, 'Choose a section.'),
  byeRounds: byeRoundsSchema.optional(),
  gradeRange: gradeRangeSchema.optional(),
  /** Join the waitlist when the event is full. */
  waitlist: z.boolean().optional(),
})

/** The entry's payment row: completed at no charge, or pending until Stripe reports payment. */
const entryPaymentSchema = z.strictObject({
  id: idSchema,
  amount: dollarsSchema,
  status: z.enum(['completed', 'pending']),
})

/** An entry taken: free (no paymentUrl) or waiting for payment at paymentUrl. */
export const registrationEnteredSchema = z.strictObject({
  registration: registrationRowSchema,
  payment: entryPaymentSchema,
  paymentUrl: z.string().nullable(),
  /** Heads-ups that do not block the entry, such as a US Chess membership that runs out first. */
  warnings: z.array(z.string()),
  message: z.string(),
})

/** A place on the waitlist of a full event. Nothing is charged until the director offers a spot. */
export const registrationWaitlistedSchema = z.strictObject({
  registration: z.strictObject({ id: idSchema, waitlisted: z.literal(true) }),
  paymentUrl: z.null(),
  message: z.string(),
})

export const createRegistrationResponseSchema = z.union([registrationEnteredSchema, registrationWaitlistedSchema])

/** The 400 when the event is full and the player did not ask for the waitlist. */
export const registrationFullBodySchema = z.strictObject({
  error: z.string(),
  full: z.literal(true),
})

/** One player in a family entry. Without memberId it is the signed-in member. */
const batchEntryRequestSchema = z.looseObject({
  memberId: z.string().optional(),
  section: z.string().optional(),
  byeRounds: byeRoundsSchema.optional(),
  gradeRange: gradeRangeSchema.optional(),
})

/**
 * POST /api/registrations/batch (createBatchRegistration). The handler
 * answers an empty list, and more than nine players, in its own words.
 */
export const batchRegistrationRequestSchema = z.looseObject({
  tournamentId: z.string({ error: 'Choose a tournament.' }).min(1, 'Choose a tournament.'),
  entries: z.array(batchEntryRequestSchema, { error: 'Choose at least one player.' }),
})

export const batchRegistrationResponseSchema = z.strictObject({
  registrations: z.array(z.strictObject({
    id: idSchema,
    memberId: idSchema,
    section: z.string(),
    amount: dollarsSchema,
    paymentStatus: z.enum(['pending', 'paid']),
  })),
  /** The sum of the paid entries, charged in one checkout. */
  total: dollarsSchema,
  paymentUrl: z.string().nullable(),
  message: z.string(),
})

/**
 * PATCH /api/registrations/[id] (updateRegistration). The handler answers
 * a body with none of these keys, and a byeRounds list that is not whole
 * round numbers, in its own words.
 */
export const updateRegistrationRequestSchema = z.looseObject({
  byeRounds: byeRoundsSchema.optional(),
  section: z.string().optional(),
  /**
   * With a section change by the player or their parent (changeSection): the grade range they ticked for the new
   * section, "min-max" (K = 0), as an entry sends it. Read only while SECTION_CHANGE_ON is set.
   */
  gradeRange: gradeRangeSchema.optional(),
  paymentStatus: registrationPaymentStatusSchema.optional(),
  withdrawn: z.boolean().optional(),
  checkedIn: z.boolean().optional(),
})

/** An entry as the edit answers it: every column, with bye_rounds parsed. */
export const registrationEditSchema = registrationRowSchema.extend({
  bye_rounds: z.array(z.number()),
})

export const updateRegistrationResponseSchema = z.strictObject({
  registration: registrationEditSchema,
  /** Set when a section change altered the fee but the payment had already been made. */
  feeNote: z.string().nullable(),
})

/**
 * POST /api/admin/tournaments/[id]/walk-ins (adminAddWalkIn). The section
 * is a live section's name, matched exactly as typed. A rated event also
 * needs uscfId; the handler says so in its own words.
 */
export const walkInRequestSchema = z.looseObject({
  fullName: z.string({ error: "Enter the player's name." }).trim().min(1, "Enter the player's name."),
  uscfId: z.string({ error: 'Enter a US Chess ID, or leave it blank.' }).nullable().optional(),
  uscfRating: z.number({ error: 'Enter the rating as a number, or leave it blank.' }).nullable().optional(),
  section: z.string({ error: 'Choose a section.' }).min(1, 'Choose a section.'),
  /** Paid at the door (the default) or still owed. */
  markPaid: z.boolean({ error: 'Say whether the entry fee was paid.' }).optional(),
  /** Check the player in as the entry is made. Left out, the entry is not checked in, as before. */
  checkIn: z.boolean({ error: 'Say whether to check the player in.' }).optional(),
})

/** The walk-in's entry, every column, and the guest record made for the player. */
export const walkInResponseSchema = z.strictObject({
  registration: registrationRowSchema,
  guestId: idSchema,
})

/** POST /api/admin/tournaments/[id]/waitlist (offerWaitlistSpot). */
export const waitlistOfferRequestSchema = z.looseObject({
  registrationId: z.string({ error: 'Choose a player on the waitlist.' }).min(1, 'Choose a player on the waitlist.'),
})

/** The spot is offered; amount is what the player owes, 0 when the entry is free and confirmed at once. */
export const waitlistOfferResponseSchema = z.strictObject({
  success: z.literal(true),
  amount: dollarsSchema,
})

export type RegistrationRow = z.infer<typeof registrationRowSchema>
export type CreateRegistrationRequest = z.infer<typeof createRegistrationRequestSchema>
export type CreateRegistrationResponse = z.infer<typeof createRegistrationResponseSchema>
export type BatchRegistrationRequest = z.infer<typeof batchRegistrationRequestSchema>
export type BatchRegistrationResponse = z.infer<typeof batchRegistrationResponseSchema>
export type UpdateRegistrationRequest = z.infer<typeof updateRegistrationRequestSchema>
export type UpdateRegistrationResponse = z.infer<typeof updateRegistrationResponseSchema>
export type WalkInRequest = z.infer<typeof walkInRequestSchema>
export type WalkInResponse = z.infer<typeof walkInResponseSchema>
export type WaitlistOfferRequest = z.infer<typeof waitlistOfferRequestSchema>
export type WaitlistOfferResponse = z.infer<typeof waitlistOfferResponseSchema>

/** One player in a household checkout; the server reads no price from it. */
const householdPlayerRequestSchema = z.looseObject({
  /** Omitted means the signed-in member. */
  memberId: z.string().min(1).optional(),
  section: z.string({ error: 'Choose a section.' }).min(1, 'Choose a section.'),
  byeRounds: byeRoundsSchema.optional(),
  gradeRange: gradeRangeSchema.optional(),
  /** The payer is 65 or older (a Senior membership), as /membership asks. */
  senior: z.boolean().optional(),
  /** The payer is a student under 18 buying their own Scholastic membership (joinAndEnter). */
  student: z.boolean().optional(),
})

/**
 * POST /api/registrations/household (HOUSEHOLD_CHECKOUT_ON). One idempotency key per attempt:
 * the same key from the same payer answers the same order.
 */
export const householdCheckoutRequestSchema = z.looseObject({
  tournamentId: z.string({ error: 'Choose an event.' }).min(1, 'Choose an event.'),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  players: z.array(householdPlayerRequestSchema, { error: 'Choose who is playing.' }),
  /** Takes the Family plan or the separate memberships when both are valid; the cheapest is used when left out. */
  prefer: z.enum(['family', 'separate']).optional(),
  /** The tick for a child's Scholastic membership (joinAndEnter): the child is the payer's, under 18 and a student. */
  childrenConfirmed: z.boolean().optional(),
})

const householdOrderStatusSchema = z.enum(['pending', 'paid', 'review', 'expired', 'cancelled', 'released'])

export const householdCheckoutResponseSchema = z.strictObject({
  orderId: idSchema,
  /** Integer cents. */
  totalCents: z.number().int().nonnegative(),
  status: householdOrderStatusSchema,
  /** Where to pay; null when nothing is owed or the order is no longer waiting. */
  paymentUrl: z.string().nullable(),
  /** What to tell the payer while the order is held in review; null otherwise. */
  message: z.string().nullable(),
})

/** GET /api/registrations/household/[orderId]: the payer's own order, settled first when Stripe says it was paid. */
export const householdOrderResponseSchema = z.strictObject({
  orderId: idSchema,
  status: householdOrderStatusSchema,
  totalCents: z.number().int().nonnegative(),
  paymentUrl: z.string().nullable(),
  message: z.string().nullable(),
  lines: z.array(z.strictObject({
    kind: z.enum(['entry', 'membership', 'family_covered']),
    memberId: idSchema.nullable(),
    label: z.string(),
    amountCents: z.number().int(),
  })),
})

/** DELETE /api/registrations/household/[orderId]: the payer cancels an order still waiting for payment. */
export const householdOrderCancelResponseSchema = z.strictObject({
  orderId: idSchema,
  status: householdOrderStatusSchema,
})

/** GET /api/registrations/household: what the checkout page reads before it prices anything. */
export const householdCheckoutInfoResponseSchema = z.strictObject({
  /** True when the site asks an LCA membership for every event, whatever the event's own setting says. */
  membershipRequiredForAll: z.boolean(),
  /** The caller's own order for the event asked about that still waits for payment; null when there is none. */
  openOrderId: idSchema.nullable(),
})

const householdReviewLineSchema = z.strictObject({
  kind: z.enum(['entry', 'membership']),
  label: z.string(),
  /** Integer cents. */
  amountCents: z.number().int(),
})

/** GET /api/admin/household-orders: the orders held in review, each with what an admin needs to settle or release it. */
export const householdReviewListResponseSchema = z.strictObject({
  orders: z.array(z.strictObject({
    orderId: idSchema,
    reason: z.string(),
    totalCents: z.number().int().nonnegative(),
    createdAt: z.string(),
    /** The payer's name; null when they were removed from the site. */
    payerName: z.string().nullable(),
    /** Stripe's ids, to look the payment up by; plain text. */
    stripeSessionId: z.string().nullable(),
    stripePaymentIntent: z.string().nullable(),
    entries: z.array(householdReviewLineSchema),
    /** What is already known to be owed back in Stripe. */
    refundsNeeded: z.array(z.strictObject({ label: z.string(), amountCents: z.number().int() })),
    /** False when an entry is gone or withdrawn: the order can only be released. */
    canSettle: z.boolean(),
    /** False when an entry or a membership of the order is already paid: releasing it would leave them standing. */
    canRelease: z.boolean(),
  })),
})
export type HouseholdReviewListResponse = z.infer<typeof householdReviewListResponseSchema>

/** POST /api/admin/household-orders/[id]/settle and .../release. */
export const householdReviewActionResponseSchema = z.strictObject({
  orderId: idSchema,
  status: householdOrderStatusSchema,
})

/** POST /api/tournaments/[id]/payment-check: the payer back from Stripe; how many of their checkouts were asked about and recorded. */
export const tournamentPaymentCheckResponseSchema = z.strictObject({
  checked: z.number().int().nonnegative(),
  settled: z.number().int().nonnegative(),
})
export type TournamentPaymentCheckResponse = z.infer<typeof tournamentPaymentCheckResponseSchema>

/** One card payment an admin may need to look at: who, which event, how much, and Stripe's ids to look it up by. */
const paymentAttentionRowSchema = z.strictObject({
  paymentId: idSchema,
  /** The entry the payment is for; null when the entry is no longer on the site. */
  registrationId: z.string().nullable(),
  /** The player's name; null when they were removed from the site. */
  playerName: z.string().nullable(),
  /** The event's name; null when the entry or the event is gone. */
  eventName: z.string().nullable(),
  /** Integer cents. */
  amountCents: z.number().int().nonnegative(),
  /** When the row was written, or for an unconfirmed checkout when the payer was last sent to pay (UTC, as stored). */
  since: z.string(),
  /** Stripe's ids, to look the payment up by; plain text. */
  stripeSessionId: z.string().nullable(),
  stripePaymentIntent: z.string().nullable(),
})

/**
 * GET /api/admin/payments-attention: card payments on entries that need a person's eye. unconfirmed: checkouts begun
 * more than half an hour ago whose entry still reads unpaid (a missed webhook shows here first). extraCharges: money
 * taken that did not settle an entry's fee (charged twice, more or less than the fee, or for an entry already settled).
 * paidAfterWithdrawal: card payments for entries that were withdrawn or removed and are not yet marked refunded.
 */
export const paymentsAttentionResponseSchema = z.strictObject({
  unconfirmed: z.array(paymentAttentionRowSchema),
  extraCharges: z.array(paymentAttentionRowSchema),
  paidAfterWithdrawal: z.array(paymentAttentionRowSchema),
})
export type PaymentsAttentionResponse = z.infer<typeof paymentsAttentionResponseSchema>

/** POST /api/admin/payments-attention/check: one look at the pending checkouts with Stripe, and what it came to. */
export const paymentsCheckResponseSchema = z.strictObject({
  checked: z.number().int().nonnegative(),
  settled: z.number().int().nonnegative(),
  unpaid: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
})
export type PaymentsCheckResponse = z.infer<typeof paymentsCheckResponseSchema>
