// functions/api/admin/board-bio.ts
//
// A short bio for the Board page. LCA admins only, as the officer photos are.
//   PUT ?member=<id> or ?seat=<id>   body: { bio }   an empty bio or null takes it down
// A seat holder's bio belongs to the member (members.board_bio) and shows on
// each seat they hold, as their photo does; a seat with no member linked
// keeps its own (board_members.bio). The rule for what is kept is
// domain/members/boardBio.ts, shared with a holder's own (PUT on
// functions/api/board/my-seats.ts). Each change is written to the audit log.
import type { Env } from '../../types'
import { isResponse, requireAdmin } from '../../utils/auth'
import { recordAdminAction } from '../../utils/admin/audit'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { boardBioRequestSchema, type BoardBioSavedResponse } from '../../../domain/contracts/board'
import { cleanBoardBio } from '../../../domain/members/boardBio'

function target(request: Request): { kind: 'member' | 'seat'; id: string } | null {
  const url = new URL(request.url)
  const member = url.searchParams.get('member')
  const seat = url.searchParams.get('seat')
  const id = member ?? seat
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return null
  return { kind: member ? 'member' : 'seat', id }
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const auth = await requireAdmin(context.request, context.env)
  if (isResponse(auth)) return auth
  const t = target(context.request)
  if (!t) return errorResponse('member or seat is required', 400)

  const body = await parseBody(context.request, boardBioRequestSchema)
  if (isResponse(body)) return body
  const cleaned = cleanBoardBio(body.bio)
  if ('problem' in cleaned) return errorResponse(cleaned.problem, 400)

  const row = t.kind === 'member'
    ? await context.env.DB.prepare('SELECT full_name AS label FROM members WHERE id = ?').bind(t.id).first<{ label: string }>()
    : await context.env.DB.prepare('SELECT role AS label FROM board_members WHERE id = ?').bind(t.id).first<{ label: string }>()
  if (!row) return errorResponse('Not found', 404)

  const sql = t.kind === 'member' ? 'UPDATE members SET board_bio = ? WHERE id = ?' : 'UPDATE board_members SET bio = ? WHERE id = ?'
  await context.env.DB.prepare(sql).bind(cleaned.bio, t.id).run()
  await recordAdminAction(context.env.DB, auth.member, {
    action: cleaned.bio ? 'board_bio_set' : 'board_bio_removed',
    targetMemberId: t.kind === 'member' ? t.id : undefined,
    targetLabel: row.label,
    detail: t.kind === 'seat' ? { seat_id: t.id } : undefined,
  })

  const answer: BoardBioSavedResponse = { bio: cleaned.bio }
  return jsonResponse(answer)
}
