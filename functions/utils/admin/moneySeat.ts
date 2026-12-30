// functions/utils/admin/moneySeat.ts
//
// Who may see the association's money (GET /api/admin/money): an LCA admin, with the second sign-in step as everywhere,
// and the holder of the Secretary-Treasurer seat whatever their role, who is asked for the step only while the
// authenticator switch is on (Admin, Site settings; seatStepRefusal in ../auth.ts). The holder of the President seat
// reads it the same way. The seat is the grant, read at each request and never remembered, so it ends the moment the
// term ends or the seat is marked inactive. Read only: nothing behind this guard changes a payment.

import type { Env } from '../../types'
import { adminStepMissing, isResponse, requireAuthedMember, seatStepRefusal, type AuthedMember } from '../auth'
import { errorResponse } from '../response'

/** The seats' link names, as migration 0025 gives the President and Secretary-Treasurer seats. */
export const MONEY_SEATS = ['president', 'secretary-treasurer'] as const

/** Whether the member holds the President seat or the Secretary-Treasurer seat now: the one place a seat is read for money. */
export async function holdsMoneySeat(db: D1Database, memberId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS held
         FROM board_seat_assignments a
         JOIN board_members s ON s.id = a.seat_id
        WHERE a.member_id = ? AND a.ended_at IS NULL AND s.is_active = 1 AND s.slug IN (?, ?)
        LIMIT 1`,
    )
    .bind(memberId, ...MONEY_SEATS)
    .first<{ held: number }>()
  return row !== null
}

export async function requireMoneyReader(request: Request, env: Env): Promise<AuthedMember | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  if (authed.member.role === 'lca_admin') return adminStepMissing(request, authed.member) ?? authed
  if (!(await holdsMoneySeat(env.DB, authed.member.id))) return errorResponse('Forbidden', 403)
  return (await seatStepRefusal(request, env)) ?? authed
}
