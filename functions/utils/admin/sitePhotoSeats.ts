// functions/utils/admin/sitePhotoSeats.ts
//
// Who may manage the site's photos besides an LCA admin: the holders of the President seat and the Media manager seat. The
// seat is the grant, read at each request and never remembered, so it ends the moment the term ends or the seat is marked
// inactive, as the mail archive's seats do (./mailArchiveSeats.ts). This file imports nothing.

/** The seats' link names, as functions/api/governance/board.ts gives a seat titled "President" and one titled "Media manager". */
export const SITE_PHOTO_SEATS = ['president', 'media-manager'] as const

/** Whether the member holds the President seat or the Media manager seat now: one read of indexed rows. */
export async function holdsSitePhotoSeat(db: D1Database, memberId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS held
         FROM board_seat_assignments a
         JOIN board_members s ON s.id = a.seat_id
        WHERE a.member_id = ?
          AND a.ended_at IS NULL
          AND s.is_active = 1
          AND s.slug IN (${SITE_PHOTO_SEATS.map(() => '?').join(', ')})
        LIMIT 1`,
    )
    .bind(memberId, ...SITE_PHOTO_SEATS)
    .first<{ held: number }>()
  return row !== null
}
