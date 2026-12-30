// functions/utils/admin/seatRights.ts
//
// The board seats that carry rights beyond their own inbox. The seat is the grant, read at each request, so the rights
// start and end with the term, whatever the account's role. Who holds each right is written here and nowhere else.

import { holdsPresidentSeat } from './presidentSeat'

/**
 * The Secretary - Treasurer seat's link name (migration 0025), and "treasurer" for a Treasurer seat of its own, should
 * the offices be split. The mail archive's list (./mailArchiveSeats.ts) holds these beside the President.
 */
export const SECRETARY_TREASURER_SEATS = ['secretary-treasurer', 'treasurer'] as const

/** Whether the member holds the Secretary - Treasurer seat now. A retired seat and an ended term are nobody's. */
export async function holdsSecretaryTreasurerSeat(db: D1Database, memberId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS held
         FROM board_seat_assignments a
         JOIN board_members s ON s.id = a.seat_id
        WHERE a.member_id = ?
          AND a.ended_at IS NULL
          AND s.is_active = 1
          AND s.slug IN (${SECRETARY_TREASURER_SEATS.map(() => '?').join(', ')})
        LIMIT 1`,
    )
    .bind(memberId, ...SECRETARY_TREASURER_SEATS)
    .first<{ held: number }>()
  return row !== null
}

/** Board documents (bylaws, rules, amendments, minutes, treasurer's reports): the President and the Secretary - Treasurer. */
export async function holdsDocumentsSeat(db: D1Database, memberId: string): Promise<boolean> {
  return (await holdsPresidentSeat(db, memberId)) || holdsSecretaryTreasurerSeat(db, memberId)
}
