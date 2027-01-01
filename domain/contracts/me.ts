// domain/contracts/me.ts
// The contracts of the endpoints under functions/api/me/ that WS08 step 7
// and WS16 step 6 add, each for the signed-in member alone:
// - GET /api/me/tournament-creation, what the person may create, as the
//   creation rules in domain/events/creation.ts answer it;
// - POST /api/me/payout-request, the request for a payout account, which
//   opens one support ticket of kind payout_request per member and answers
//   the open one while it stays open, by its id and never its number;
// - GET /api/me/media-manager (WS16 step 6), whether the person sends the
//   LCA newsletter as the media manager and whether their session carries a
//   second factor;
// - GET /api/me/children/:id (decision 104), one of the person's own
//   children, with the child's entries, for the child's page;
// - the five read-only fields GET /api/me adds to each registration row
//   (decision 126), for the signed-in dashboard's To do and Coming up.
//
// Response schemas are strict, like the other contracts: a field the
// endpoint starts or stops sending fails its contract test until the schema
// says so. The request is loose, as every request schema is, so a key a page
// sends beside the ones named here passes through and is ignored.
import { z } from 'zod'
import { idSchema, storedTimestampSchema } from './common'

/**
 * The grant a person creates with, the six CreationGrant names in
 * domain/events/creation.ts. The president and the standing director count
 * only while CREATION_ROLES_ON is set, and the regional representative only
 * while REGION_EVENTS_ON is set, and each reads as none until then.
 */
export const creationGrantSchema = z.enum(['admin', 'president', 'standing_director', 'club_rep', 'regional_rep', 'none'])

/**
 * GET /api/me/tournament-creation: the person's grant; canCreate, whether
 * they may create an LCA-run event, one with no club; canChargeFees, whether
 * they may set an entry fee above $0 (D24); and clubId, the club they manage
 * as its club rep, null for everyone else. A club rep reads canCreate false
 * and creates through its own club, as today.
 */
export const tournamentCreationResponseSchema = z.strictObject({
  grant: creationGrantSchema,
  canCreate: z.boolean(),
  canChargeFees: z.boolean(),
  clubId: idSchema.nullable(),
})

/**
 * POST /api/me/payout-request's body: the event the request is about, if
 * any. It is named on the ticket only when the member manages the event.
 */
export const payoutRequestRequestSchema = z.looseObject({
  tournamentId: z.string().nullable().optional(),
})

/**
 * POST /api/me/payout-request: the member's open payout request, and whether
 * this request opened it (201) or found it open (200), status being the
 * ticket's own, open or in progress. The ticket carries no number: ticket
 * numbers are for staff and board members only, so a member's own support
 * list and conversation (functions/api/support.ts and support/[id].ts) and
 * the confirmation email leave it out, and this answer does too.
 */
export const payoutRequestResponseSchema = z.strictObject({
  ticket: z.strictObject({
    id: z.string(),
    kind: z.literal('payout_request'),
    status: z.string(),
  }),
  created: z.boolean(),
})

/**
 * GET /api/me/media-manager: mediaManager, whether the person sends as the
 * media manager, false for everyone while the newsletter is switched off on
 * the server, and otherwise true for a member whose role Admin does not let
 * in who holds the Media manager seat now; and secondFactor, whether the
 * session carries a second factor. The site draws from it; the newsletter's
 * guard reads the seat again at each request.
 */
export const mediaManagerResponseSchema = z.strictObject({
  mediaManager: z.boolean(),
  secondFactor: z.boolean(),
})

/**
 * GET /api/me/children/:id (decision 104): one of the signed-in parent's own
 * children, by the rule `id = ? AND guardian_id = <caller>`, for the child's
 * page. child is the child's row as a parent may read it, the fields
 * listChildren gives (functions/utils/family.ts) less created_at; never an
 * email address. registrations are the child's own entries alone, named
 * columns with the event's name, dates, location and status, in the names
 * GET /api/me uses for an entry; never the parent's or another child's, and
 * no action flags: the page works out Pay now and Withdraw from the entry,
 * and the existing endpoints decide. Every other case, and every case while
 * FAMILY_VIEW_ON is unset, is the one 404, { error: 'Not found' }.
 */
export const childPageEntrySchema = z.strictObject({
  id: idSchema,
  tournament_id: idSchema,
  section: z.string(),
  /** The CHECK on registrations.payment_status, as registrationPaymentStatusSchema in ./registration names it. */
  payment_status: z.enum(['pending', 'paid', 'refunded']),
  withdrawn_at: z.string().nullable(),
  waitlisted_at: storedTimestampSchema.nullable(),
  registered_at: storedTimestampSchema,
  tournament_name: z.string(),
  tournament_date: z.string(),
  /** The event's last day, or null for a one-day event; coming and past go by it. */
  tournament_end_date: z.string().nullable(),
  tournament_location: z.string().nullable(),
  tournament_status: z.string(),
  /** Only on an entry for a cancelled event (0113). */
  cancelled_at: z.string().optional(),
  /** In dollars, from the entry's payment row; given only while the entry is unpaid and something is due. */
  payment_amount: z.number().positive().optional(),
})

export const childPageResponseSchema = z.strictObject({
  child: z.strictObject({
    id: idSchema,
    full_name: z.string(),
    uscf_id: z.string().nullable(),
    uscf_rating: z.number().nullable(),
    uscf_expiration: z.string().nullable(),
    /** As the members row holds it: active, expired or none for a child. */
    membership_status: z.string(),
    membership_expiry: z.string().nullable(),
    /** family while a family membership covers the child, else the child's own type or null. */
    membership_type: z.string().nullable(),
    /** The name in two parts, or null while it is not split. */
    first_name: z.string().nullable(),
    last_name: z.string().nullable(),
  }),
  registrations: z.array(childPageEntrySchema),
})

/**
 * The five fields GET /api/me adds to each registration row (decision 126),
 * all read-only and all null when there is nothing to say; the rest of the row
 * (SELECT r.* and the event and player columns) is as it was.
 * - payment_amount: the amount of the entry's payment row (type tournament,
 *   reference_id the entry), in dollars, the same row Pay now reads; the latest
 *   when there are two; null when the entry has none, such as an entry made
 *   before payments were kept.
 * - registration_closes_at: when entry closes, as the event stores it
 *   (tournaments.registration_closes_at, else its registration_deadline, the
 *   fallback the event page makes too), or null when neither is set.
 * - tournament_end_date: the event's last day, or null for a one-day event.
 * - tournament_is_rated: whether the event is rated, as the column stores it
 *   (1 or 0); null when unknown.
 * - first_round_at: round 1 of the entry's own schedule (its primary one when
 *   the entry has none), as the setup wrote it, trimmed and never reformatted:
 *   the date and a space and the time ("2026-10-24 10:00"), or the date alone
 *   while the time is blank; null while there is no round 1 or its date is blank.
 */
export const myRegistrationExtrasSchema = z.strictObject({
  payment_amount: z.number().nullable(),
  registration_closes_at: z.string().nullable(),
  tournament_end_date: z.string().nullable(),
  tournament_is_rated: z.number().nullable(),
  first_round_at: z.string().nullable(),
})

/**
 * The two read-only fields about the games on each GET /api/me registration
 * row (functions/utils/events/myPlay.ts): the latest posted round on a day of
 * the event, with board and color (both null for a bye), and the points once
 * the event is over.
 */
export const myRegistrationPlaySchema = z.strictObject({
  current_pairing: z.strictObject({
    round: z.number().int().min(1),
    board: z.number().int().min(1).nullable(),
    color: z.enum(['white', 'black']).nullable(),
  }).nullable(),
  my_score: z.number().min(0).nullable(),
})

export type CreationGrant = z.infer<typeof creationGrantSchema>
export type TournamentCreationResponse = z.infer<typeof tournamentCreationResponseSchema>
export type PayoutRequestRequest = z.infer<typeof payoutRequestRequestSchema>
export type PayoutRequestResponse = z.infer<typeof payoutRequestResponseSchema>
export type MediaManagerResponse = z.infer<typeof mediaManagerResponseSchema>
export type ChildPageEntry = z.infer<typeof childPageEntrySchema>
export type ChildPageResponse = z.infer<typeof childPageResponseSchema>
export type MyRegistrationExtras = z.infer<typeof myRegistrationExtrasSchema>
export type MyRegistrationPlay = z.infer<typeof myRegistrationPlaySchema>
