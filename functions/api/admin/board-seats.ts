// functions/api/admin/board-seats.ts
import type { Env } from '../../types'
import { isResponse, requireAdmin, requireAdminView } from '../../utils/auth'
import { recordAdminAction } from '../../utils/admin/audit'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

interface AssignBody {
  seatId?: string
  /** Add this member to the seat. Omit (or null) together with endMemberId. */
  memberId?: string | null
  /** End this member's term on the seat. */
  endMemberId?: string | null
  /** Vacate the seat entirely — ends every current holder. */
  vacate?: boolean
  /** Bring a retired seat back (is_active = 1). It comes back with no holder, its typed name goes back to TBD, its own photo is cleared, and it keeps is_listed as it is. */
  reactivate?: boolean
  note?: string | null
}

/**
 * Every seat (including retired ones), its current holders, and the full term
 * history. Inactive seats are included so an admin can see what was retired
 * and why the tickets attached to it still exist.
 */
export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const auth = await requireAdminView(ctx.request, ctx.env)
  if (isResponse(auth)) return auth

  const seats = await ctx.env.DB.prepare(
    `SELECT s.id,
            s.slug,
            s.role,
            s.category,
            s.is_active,
            s.is_shared,
            s.is_listed,
            s.sort_order,
            s.name AS fallback_name,
            (SELECT COUNT(*) FROM support_tickets t WHERE t.seat_id = s.id) AS ticket_count
       FROM board_members s
      ORDER BY s.is_active DESC, s.sort_order ASC, s.role ASC`,
  ).all()

  // Current holders as their own list rather than joined onto the seat row: a
  // shared seat has several, and the panel needs each one separately so it can
  // offer a remove button per person.
  const holders = await ctx.env.DB.prepare(
    `SELECT a.id            AS assignment_id,
            a.seat_id,
            a.member_id,
            a.started_at,
            m.full_name     AS member_name,
            m.email         AS member_email,
            m.role          AS member_role
       FROM board_seat_assignments a
       JOIN members m ON m.id = a.member_id
      WHERE a.ended_at IS NULL
      ORDER BY a.started_at ASC`,
  ).all()

  const history = await ctx.env.DB.prepare(
    `SELECT a.id,
            a.seat_id,
            a.member_id,
            a.started_at,
            a.ended_at,
            a.note,
            m.full_name AS member_name
       FROM board_seat_assignments a
       LEFT JOIN members m ON m.id = a.member_id
      ORDER BY a.started_at DESC`,
  ).all()

  // Regions each regional seat covers, and how many clubs are in each region,
  // so the panel can show what a seat's holder will manage.
  const seatRegions = await ctx.env.DB.prepare(
    'SELECT seat_id, region FROM seat_regions ORDER BY region',
  ).all<{ seat_id: string; region: string }>()
  const regionClubs = await ctx.env.DB.prepare(
    `SELECT COALESCE(region, '') AS region, COUNT(*) AS clubs
       FROM clubs GROUP BY COALESCE(region, '')`,
  ).all<{ region: string; clubs: number }>()

  return jsonResponse({
    seats: (seats.results ?? []).map((s) => ({
      ...(s as Record<string, unknown>),
      regions: (seatRegions.results ?? [])
        .filter((r) => r.seat_id === (s as { id: string }).id)
        .map((r) => r.region),
    })),
    holders: holders.results ?? [],
    history: history.results ?? [],
    regionClubs: regionClubs.results ?? [],
  })
}

/**
 * Assign, replace, remove one holder, or vacate.
 *
 * The is_shared distinction is the whole reason this isn't a one-liner. On an
 * ordinary seat, adding a holder means replacing the sitting one — there can
 * only be a single President. On a shared seat (two USCF Delegates who do the
 * same job), adding a holder must NOT evict the other, or assigning the second
 * delegate would silently remove the first.
 *
 * Nothing about the member's account changes in any case — not their role, not
 * their club, not their USCF data. Access to the seat's tickets appears and
 * disappears purely through ended_at.
 */
export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const auth = await requireAdmin(ctx.request, ctx.env)
  if (isResponse(auth)) return auth

  const body = await parseJsonBody<AssignBody>(ctx.request)
  if (!body?.seatId) return errorResponse('seatId is required', 400)

  const seat = await ctx.env.DB.prepare(
    'SELECT id, role, is_shared, is_active FROM board_members WHERE id = ?',
  )
    .bind(body.seatId)
    .first<{ id: string; role: string; is_shared: number; is_active: number }>()
  if (!seat) return errorResponse('Seat not found', 404)

  // ── Bring a retired seat back ──────────────────────────────────────────────
  // Retiring ended every term, so the seat comes back open; whether it is shown
  // publicly (is_listed) is left as it was. Retiring leaves the typed name and
  // the seat's own photo in place, so the name is reset to 'TBD' and the photo
  // is cleared here: an open seat hands out nothing of whoever held it before.
  // A seat already in use answers the same with nothing changed and nothing
  // recorded.
  if (body.reactivate === true) {
    if (seat.is_active === 1) {
      return jsonResponse({ success: true, seatId: body.seatId, reactivated: true })
    }
    await ctx.env.DB.prepare("UPDATE board_members SET is_active = 1, name = 'TBD', photo_url = NULL WHERE id = ?")
      .bind(body.seatId)
      .run()

    await recordAdminAction(ctx.env.DB, auth.member, {
      action: 'seat_reactivate', targetLabel: seat.role, detail: { seat_id: seat.id, seat: seat.role },
    })

    return jsonResponse({ success: true, seatId: body.seatId, reactivated: true })
  }

  // ── Remove one holder ──────────────────────────────────────────────────────
  if (body.endMemberId) {
    await ctx.env.DB.prepare(
      `UPDATE board_seat_assignments
          SET ended_at = datetime('now')
        WHERE seat_id = ? AND member_id = ? AND ended_at IS NULL`,
    )
      .bind(body.seatId, body.endMemberId)
      .run()
    await recordAdminAction(ctx.env.DB, auth.member, {
      action: 'seat_end', targetMemberId: body.endMemberId, targetLabel: seat.role,
      detail: { seat_id: seat.id, seat: seat.role },
    })

    return jsonResponse({ success: true, seatId: body.seatId, removed: body.endMemberId })
  }

  // ── Vacate entirely ────────────────────────────────────────────────────────
  if (body.vacate || !body.memberId) {
    await ctx.env.DB.prepare(
      `UPDATE board_seat_assignments
          SET ended_at = datetime('now')
        WHERE seat_id = ? AND ended_at IS NULL`,
    )
      .bind(body.seatId)
      .run()
    await recordAdminAction(ctx.env.DB, auth.member, {
      action: 'seat_end', targetLabel: seat.role, detail: { seat_id: seat.id, seat: seat.role, vacated: true },
    })

    return jsonResponse({ success: true, seatId: body.seatId, memberId: null })
  }

  // ── Add a holder ───────────────────────────────────────────────────────────
  if (seat.is_active !== 1) {
    return errorResponse('This seat is retired. Bring it back before adding someone to it.', 409)
  }

  const member = await ctx.env.DB.prepare('SELECT id FROM members WHERE id = ?')
    .bind(body.memberId)
    .first()
  if (!member) return errorResponse('Member not found', 404)

  const existing = await ctx.env.DB.prepare(
    `SELECT id FROM board_seat_assignments
      WHERE seat_id = ? AND member_id = ? AND ended_at IS NULL`,
  )
    .bind(body.seatId, body.memberId)
    .first()
  if (existing) {
    return errorResponse('That member already holds this seat', 409)
  }

  const statements = []

  // Only an unshared seat evicts the sitting holder. idx_seat_member_current
  // stops the same person being added twice, but nothing at the database level
  // enforces one-holder-per-seat any more — this is where that rule lives.
  if (!seat.is_shared) {
    statements.push(
      ctx.env.DB.prepare(
        `UPDATE board_seat_assignments
            SET ended_at = datetime('now')
          WHERE seat_id = ? AND ended_at IS NULL`,
      ).bind(body.seatId),
    )
  }

  statements.push(
    ctx.env.DB.prepare(
      `INSERT INTO board_seat_assignments
         (seat_id, member_id, appointed_by, note)
       VALUES (?, ?, ?, ?)`,
    ).bind(body.seatId, body.memberId, auth.member.id, body.note ?? null),
  )

  // Batched so an unshared seat can never end up with two live holders, or
  // none when a replacement was intended.
  await ctx.env.DB.batch(statements)
  await recordAdminAction(ctx.env.DB, auth.member, {
    action: 'seat_assign', targetMemberId: body.memberId, targetLabel: seat.role,
    detail: { seat_id: seat.id, seat: seat.role, shared: !!seat.is_shared },
  })

  return jsonResponse({ success: true, seatId: body.seatId, memberId: body.memberId })
}