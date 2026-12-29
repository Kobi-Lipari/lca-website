// functions/utils/registration/guardedEntries.ts
//
// The writes that enter players in a tournament, with the seat check and the
// "already entered" check inside the insert itself.
//
// The handlers check both first, to answer in their own words, but several
// statements earlier (and, for a paid section, a Stripe call earlier). Two
// requests arriving together could both pass: two people taking the last
// seat, two families taking the last two seats, or one member submitting
// twice and being entered twice. Here the same conditions are part of the
// INSERT, where nothing can come in between.
//
// A group (one player, or a family in one checkout) is all or nothing. The
// first entry is written only if every player has a member row, none of the
// players has an entry in this tournament and the whole group still fits.
// A member row can be missing only for a walk-in, whose guest row is
// written earlier in the same batch and skipped when the same US Chess ID
// is already entered. Every later entry is written only if that first one
// was; each payment row only if its own entry was.
// The statements go to D1's batch, which runs them as one transaction, and
// the first one's meta.changes is 0 when nothing was written.
//
// Ids are made by the caller, never by a SQL default. The 0053 triggers fill
// schedule_id and leave the section_id set here alone.

import { holdsPlaceSql } from './seats'

export interface GuardedEntry {
  registrationId: string
  memberId: string
  section: string
  sectionId: string
  paymentStatus: 'paid' | 'pending'
  byeRounds: number[]
  grade: string | null
  paymentId: string
  amount: number
  stripeSessionId: string | null
}

const byesText = (byeRounds: number[]) => (byeRounds.length > 0 ? JSON.stringify(byeRounds) : null)

/**
 * Every player in the group has a member row (a walk-in's guest row is
 * written earlier in the same batch, and only when it may be), none of them
 * is entered yet, and the seats are there: seats are the entries ./seats.ts
 * counts, and the group needs as many as it has players.
 */
const GROUP_FITS = `(SELECT COUNT(*) FROM members WHERE id IN (SELECT value FROM json_each(?9))) = json_array_length(?9)
         AND NOT EXISTS (SELECT 1 FROM registrations
                     WHERE tournament_id = ?2 AND member_id IN (SELECT value FROM json_each(?9)))
         AND (SELECT max_players IS NULL OR max_players - (
                SELECT COUNT(*) FROM registrations r
                 WHERE r.tournament_id = ?2 AND ${holdsPlaceSql('r')}
              ) >= json_array_length(?9)
              FROM tournaments WHERE id = ?2)`

const FIRST_WRITTEN = 'EXISTS (SELECT 1 FROM registrations WHERE id = ?9)'

/**
 * The statements for a group's entries and payment rows, for one D1 batch.
 * Statement 0 is the first entry: when its meta.changes is 0, nothing at all
 * was written and the caller answers as for a full event, a player already
 * entered, or a player with no member row (a walk-in's guest row that the
 * batch did not write because that US Chess ID is already entered).
 */
export function guardedEntryStatements(
  db: D1Database,
  tournamentId: string,
  group: readonly GuardedEntry[],
): D1PreparedStatement[] {
  if (group.length === 0) return []
  const memberIds = JSON.stringify(group.map((e) => e.memberId))
  return group.flatMap((e, i) => [
    db.prepare(
      `INSERT INTO registrations
         (id, tournament_id, member_id, section, section_id, payment_status, bye_rounds, rating_at_entry, grade)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, (SELECT uscf_rating FROM members WHERE id = ?3), ?8
        WHERE ${i === 0 ? GROUP_FITS : FIRST_WRITTEN}`,
    ).bind(
      e.registrationId,
      tournamentId,
      e.memberId,
      e.section,
      e.sectionId,
      e.paymentStatus,
      byesText(e.byeRounds),
      e.grade,
      i === 0 ? memberIds : group[0].registrationId,
    ),
    db.prepare(
      `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id)
       SELECT ?1, ?2, ?3, 'tournament', ?4, ?5, ?6
        WHERE EXISTS (SELECT 1 FROM registrations WHERE id = ?4)`,
    ).bind(
      e.paymentId,
      e.memberId,
      e.amount,
      e.registrationId,
      e.paymentStatus === 'paid' ? 'completed' : 'pending',
      e.stripeSessionId,
    ),
  ])
}

/**
 * A place on the waitlist, written only if the member has no entry in this
 * tournament, so submitting twice joins once. No payment row: nothing is
 * charged until the director offers a spot. meta.changes is 0 when nothing
 * was written.
 */
export function guardedWaitlistStatement(db: D1Database, tournamentId: string, e: {
  registrationId: string
  memberId: string
  section: string
  sectionId: string
  byeRounds: number[]
  ratingAtEntry: number | null
  grade: string | null
}): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO registrations
       (id, tournament_id, member_id, section, section_id, payment_status, bye_rounds, rating_at_entry, grade, waitlisted_at)
     SELECT ?1, ?2, ?3, ?4, ?5, 'pending', ?6, ?7, ?8, datetime('now')
      WHERE NOT EXISTS (SELECT 1 FROM registrations WHERE tournament_id = ?2 AND member_id = ?3)`,
  ).bind(
    e.registrationId,
    tournamentId,
    e.memberId,
    e.section,
    e.sectionId,
    byesText(e.byeRounds),
    e.ratingAtEntry,
    e.grade,
  )
}

/** An entry id: the event, the time, and a random part so two entries made in the same millisecond differ. */
export function newRegistrationId(tournamentId: string): string {
  return `reg-${tournamentId}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`
}
