// functions/utils/admin/scholasticSeat.ts
//
// Whether a member holds the Scholastic Director seat now. The seat is the
// grant, read at each request, so it ends with the term.

export async function holdsScholasticSeat(db: D1Database, memberId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1
         FROM board_seat_assignments a
         JOIN board_members s ON s.id = a.seat_id
        WHERE a.member_id = ?
          AND a.ended_at IS NULL
          AND s.is_active = 1
          AND s.slug = 'scholastic-director'
        LIMIT 1`,
    )
    .bind(memberId)
    .first()
  return !!row
}
