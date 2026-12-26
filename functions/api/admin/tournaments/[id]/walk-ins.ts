// functions/api/admin/tournaments/[id]/walk-ins.ts
//
// The director enters a player who turns up at the door. The player gets a
// guest record (no sign-in, an address that can never receive mail), the
// entry and a cash or check payment row, in one batch.
//
// The entry goes through the same guarded insert as an online entry
// (utils/registration/guardedEntries.ts): the seat check is part of the
// INSERT, so a walk-in and an online entry (or two directors at the door)
// arriving together cannot both take the last seat. The count below only
// answers early. When the guarded insert writes nothing, the same batch
// deletes the guest record it has just made, so a walk-in that missed the
// seat leaves no row behind. The guest record itself is written only if no
// active entry here belongs to a player with the same US Chess ID, and the
// guarded entry needs that record, so the same player entered twice at once
// gets in once.
//
// The section comes from the tournament_sections table: only a live section
// takes a walk-in, matched by its exact name as the director typed or chose
// it, and the entry carries that section's id. The 0053 trigger that fills
// section_id from the name stays installed as a safety net and leaves an id
// set here alone. The fee is the section's regular fee (else the event fee):
// no early, late or member pricing at the door.
//
// A walk-in is standing at the desk, so the director may ask for the entry to
// be checked in as it is made (checkIn true). The check-in is one more
// statement of the same batch, after the others: it marks the entry only if
// the entry was written, so a walk-in that missed the seat, or was a
// duplicate, is checked in nowhere. Left out or false, the entry is made not
// checked in, as it always was.
import type { Env } from '../../../../types'
import { isResponse, requireTournamentManager } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'
import { getDb } from '../../../../db/client'
import { loadSections } from '../../../../utils/events/sectionsRepo'
import { isValidUscfId } from '../../../../utils/uscf'
import { guardedEntryStatements } from '../../../../utils/registration/guardedEntries'
import { walkInRequestSchema } from '../../../../../domain/contracts/registration'
import { eventIsCancelled } from '../../../../utils/events/cancelColumn'
import { CANCELLED_REFUSALS } from '../../../../../domain/events/cancelled'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const authResult = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authResult)) return authResult

  const body = await parseBody(context.request, walkInRequestSchema)
  if (isResponse(body)) return body
  const fullName = body.fullName
  const uscfId = body.uscfId?.trim() || null
  const uscfRating = body.uscfRating ?? null
  const db = getDb(context.env.DB)

  const tournament = await context.env.DB.prepare(
    'SELECT id, name, entry_fee, max_players, is_rated FROM tournaments WHERE id = ?',
  ).bind(tournamentId).first<{
    id: string
    name: string
    entry_fee: number
    max_players: number | null
    is_rated: number
  }>()

  if (!tournament) return errorResponse('Tournament not found', 404)
  // A cancelled event takes no new player and no money at a door.
  if (await eventIsCancelled(context.env.DB, tournament.id)) return errorResponse(CANCELLED_REFUSALS.manage, 409)

  // Same rule as online registration: rated games need a US Chess ID for the report
  if (tournament.is_rated && !uscfId) {
    return errorResponse('A US Chess ID is required for walk-ins to rated tournaments.', 400)
  }
  // A USCF ID that is given must be one US Chess could have issued.
  if (uscfId && !isValidUscfId(uscfId)) {
    return errorResponse('A US Chess ID is 8 digits.', 400)
  }

  // Live sections only, matched by exact name (case and all), as before.
  const section = (await loadSections(db, tournament.id)).find((s) => s.name === body.section)
  if (!section) return errorResponse('Invalid section', 400)

  // Duplicate guard: an active registration with this US Chess ID already here?
  // (Withdrawn matches are allowed through: the TD should reinstate instead,
  // and the 409 message on the reinstate path will point them right.)
  // Checked before the seats, so a player already in a full event is told
  // so, as the batch below answers when both apply.
  if (uscfId) {
    const dup = await context.env.DB.prepare(
      `SELECT r.id FROM registrations r
       JOIN members m ON m.id = r.member_id
       WHERE r.tournament_id = ? AND m.uscf_id = ? AND r.withdrawn_at IS NULL
       LIMIT 1`,
    ).bind(tournamentId, uscfId).first()
    if (dup) return errorResponse('A player with this US Chess ID is already registered.', 409)
  }

  if (tournament.max_players != null) {
    // Seats taken, counted as online registration counts them: people on
    // the waitlist do not hold one.
    const countRow = await context.env.DB.prepare(
      'SELECT COUNT(*) as count FROM registrations WHERE tournament_id = ? AND withdrawn_at IS NULL AND waitlisted_at IS NULL',
    ).bind(tournamentId).first<{ count: number }>()
    if ((countRow?.count ?? 0) >= tournament.max_players) {
      return errorResponse('This tournament is full', 400)
    }
  }

  // The time, then a random part, so two walk-ins made in the same
  // millisecond still differ.
  const suffix = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`
  const guestId = `guest-${suffix}`
  const registrationId = `reg-${tournamentId}-${suffix}`
  const paymentId = `pay-${registrationId}`
  const amount = section.feeRegular ?? tournament.entry_fee
  const markPaid = body.markPaid !== false // default: paid at the door
  const checkIn = body.checkIn === true // default: not checked in, as before

  const results = await context.env.DB.batch([
    // .invalid is a reserved TLD: this address can never receive mail,
    // so no reminder/announce system can ever accidentally email a guest.
    // Written only if no active entry here (seated or waiting) belongs to a
    // player with this US Chess ID: the duplicate check above, repeated
    // inside the insert so two directors entering the same player at once
    // cannot both get in.
    context.env.DB.prepare(
      `INSERT INTO members (id, email, full_name, uscf_id, uscf_rating, membership_status, role)
       SELECT ?1, ?2, ?3, ?4, ?5, 'none', 'guest'
        WHERE ?4 IS NULL OR NOT EXISTS (
          SELECT 1 FROM registrations r JOIN members m ON m.id = r.member_id
           WHERE r.tournament_id = ?6 AND m.uscf_id = ?4 AND r.withdrawn_at IS NULL)`,
    ).bind(guestId, `${guestId}@walkin.lca.invalid`, fullName, uscfId, uscfRating, tournament.id),
    // The entry, written only if the guest record was and a seat is still
    // free, and its payment row only if the entry was. The rating at entry is
    // read from the guest record just written, so it is the rating the
    // director typed. Cash or check: no stripe_session_id is itself the
    // marker that Stripe was never involved.
    ...guardedEntryStatements(context.env.DB, tournament.id, [{
      registrationId,
      memberId: guestId,
      section: section.name,
      sectionId: section.id,
      paymentStatus: markPaid ? 'paid' : 'pending',
      byeRounds: [],
      grade: null,
      paymentId,
      amount,
      stripeSessionId: null,
    }]),
    // The seat went to someone else: take the guest record back out. It has
    // no entry and no payment row to hold it, so nothing else points at it.
    context.env.DB.prepare(
      `DELETE FROM members WHERE id = ?1 AND role = 'guest'
          AND NOT EXISTS (SELECT 1 FROM registrations WHERE id = ?2)`,
    ).bind(guestId, registrationId),
    // Checked in as it is made, when asked: last in the batch, so the results
    // read below keep their places. It names the entry by its id, so it
    // changes nothing when the entry was not written.
    ...(checkIn
      ? [context.env.DB.prepare(
          `UPDATE registrations SET checked_in_at = ?1
            WHERE id = ?2 AND withdrawn_at IS NULL AND waitlisted_at IS NULL AND checked_in_at IS NULL`,
        ).bind(new Date().toISOString(), registrationId)]
      : []),
  ])
  // results[0] is the guest record and results[1] the guarded entry. No entry
  // means nothing of this walk-in is left: either the player was entered by
  // someone else after the duplicate check above (no guest record was
  // written), or the last seat was taken after the count above.
  if (results[1].meta.changes === 0) {
    if (results[0].meta.changes === 0) {
      return errorResponse('A player with this US Chess ID is already registered.', 409)
    }
    return errorResponse('This tournament is full', 400)
  }

  const registration = await context.env.DB.prepare(
    'SELECT * FROM registrations WHERE id = ?',
  ).bind(registrationId).first()

  return jsonResponse({ registration, guestId }, 201)
}
