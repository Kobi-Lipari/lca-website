// functions/utils/admin/mailArchiveSeats.ts
//
// Who may read the mail archive besides an LCA admin: the holders of the President seat and the Secretary-Treasurer seat. The seat is
// the grant, read at each request and never remembered, so it ends the moment the term ends or the seat is marked inactive,
// as the President seat's does for the mail guards (./presidentSeat.ts). This file imports nothing.

/**
 * The seats' link names, as functions/api/governance/board.ts makes them from a seat's title (slugifyRole). The
 * association's Secretary - Treasurer seat is "secretary-treasurer" (migration 0025); "treasurer" is kept for a
 * Treasurer seat of its own, should the offices be split. If a seat is under another link name on the Board seats
 * screen, this list is the one place to change.
 */
export const MAIL_ARCHIVE_SEATS = ['president', 'secretary-treasurer', 'treasurer'] as const

/** Whether the member holds the President seat or the Secretary-Treasurer seat now: one read of indexed rows. */
export async function holdsMailArchiveSeat(db: D1Database, memberId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS held
         FROM board_seat_assignments a
         JOIN board_members s ON s.id = a.seat_id
        WHERE a.member_id = ?
          AND a.ended_at IS NULL
          AND s.is_active = 1
          AND s.slug IN (${MAIL_ARCHIVE_SEATS.map(() => '?').join(', ')})
        LIMIT 1`,
    )
    .bind(memberId, ...MAIL_ARCHIVE_SEATS)
    .first<{ held: number }>()
  return row !== null
}
