// functions/utils/registration/seats.ts
//
// Which entries take one of a capped event's places. One rule, written once
// for the entry handlers, the guarded insert and every page that says how
// full an event is.
//
// An entry takes a place when it is neither withdrawn nor waiting, unless it
// is an online entry still to be paid for by card. So these all count:
// - a paid entry, and a free one;
// - a walk-in the director added, paid or not;
// - a place the director offered from the waitlist (its payment row's id
//   starts with HAND_PAYMENT);
// - an entry with no card checkout at all.
// The unpaid online entry stays on the entry list and can still be paid for
// while there is room. It is known by its payment row: a checkout on it
// (stripe_session_id), or the time one was begun for it (checkout_at,
// migration 0075), which stays when a closed payment page is taken off the row
// (functions/api/registrations/[id].ts).

/** How the payment row of a place a director gave by hand begins. */
export const HAND_PAYMENT = 'pay-hand-'

/** SQL, true for the registrations row aliased `r` when it takes a place. */
export const holdsPlaceSql = (r: string) => `(${r}.withdrawn_at IS NULL AND ${r}.waitlisted_at IS NULL AND NOT (
     ${r}.payment_status = 'pending'
     AND EXISTS (SELECT 1 FROM payments hp WHERE hp.reference_id = ${r}.id AND hp.type = 'tournament' AND hp.status != 'completed'
                   AND (hp.stripe_session_id IS NOT NULL OR hp.checkout_at IS NOT NULL) AND hp.id NOT LIKE '${HAND_PAYMENT}%')
     AND NOT EXISTS (SELECT 1 FROM members hm WHERE hm.id = ${r}.member_id AND hm.role = 'guest')))`

/**
 * The count a page shows for an event whose tournaments row is `t`: the places taken where the event has a limit,
 * every entry where it has none.
 */
export const shownCountSql = (t: string) => `(SELECT COUNT(*) FROM registrations r
                WHERE r.tournament_id = ${t}.id AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL
                  AND (${t}.max_players IS NULL OR ${holdsPlaceSql('r')}))`

/** The places taken in one event. */
export async function placesTaken(db: D1Database, tournamentId: string): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS count FROM registrations r WHERE r.tournament_id = ? AND ${holdsPlaceSql('r')}`)
    .bind(tournamentId).first<{ count: number }>()
  return row?.count ?? 0
}

/** True when the event has a limit, it is reached, and this entry holds none of the places. */
export async function noPlaceFor(db: D1Database, tournamentId: string, registrationId: string): Promise<boolean> {
  const row = await db.prepare(
    `SELECT 1 AS full FROM tournaments t
      WHERE t.id = ?1 AND t.max_players IS NOT NULL
        AND (SELECT COUNT(*) FROM registrations r WHERE r.tournament_id = t.id AND ${holdsPlaceSql('r')}) >= t.max_players
        AND NOT EXISTS (SELECT 1 FROM registrations r WHERE r.id = ?2 AND ${holdsPlaceSql('r')})`,
  ).bind(tournamentId, registrationId).first()
  return row !== null
}
