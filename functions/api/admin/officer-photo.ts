// functions/api/admin/officer-photo.ts
//
// Officer photos for the Board page. Admins only.
//   POST   ?member=<id> or ?seat=<id>   body: the JPEG (already square, from the browser)
//   DELETE ?member=<id> or ?seat=<id>   removes it
//   PUT    ?member=<id> or ?seat=<id>   body: { bio }, the short bio shown beside the photo
//          (only while BOARD_BIOS_ON is set, functions/utils/boardBios.ts; unset, an LCA admin gets 404
//          and nothing is read or written). An empty bio or null takes it down. A holder's bio is the member's
//          (members.board_bio), as their photo is; an unlinked seat keeps its own (board_members.bio).
//          The rule for what is kept is domain/members/boardBio.ts, shared with a holder's own
//          (PUT on functions/api/board/my-seats.ts). Each change is in the audit log, without the words.
// A linked seat's photo belongs to the member holding it (it follows them
// to another seat); a seat with no member linked keeps its own. The checks,
// the key and where it is recorded are in ../../utils/admin/officerPhoto.ts,
// shared with a seat holder's own upload (functions/api/board/my-seats.ts).
import type { Env } from '../../types'
import { isResponse, requireAdmin } from '../../utils/auth'
import { recordAdminAction } from '../../utils/admin/audit'
import { BOARD_BIOS_ON } from '../../utils/boardBios'
import { readOfficerPhoto, removeOfficerPhoto, saveOfficerPhoto, OFFICER_PHOTO_PROBLEM_STATUS, type OfficerPhotoProblem } from '../../utils/admin/officerPhoto'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { boardBioRequestSchema, type BoardBioSavedResponse } from '../../../domain/contracts/board'
import { cleanBoardBio } from '../../../domain/members/boardBio'

/** This handler's words for each problem with an upload, as it has always answered. */
const PROBLEM: Record<OfficerPhotoProblem, string> = {
  not_image: 'Expected an image upload',
  empty: 'Empty upload',
  too_large: 'Image too large',
}

function target(request: Request): { kind: 'member' | 'seat'; id: string } | null {
  const url = new URL(request.url)
  const member = url.searchParams.get('member')
  const seat = url.searchParams.get('seat')
  const id = member ?? seat
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return null
  return { kind: member ? 'member' : 'seat', id }
}

const tableOf = (kind: 'member' | 'seat') => (kind === 'member' ? 'members' : 'board_members')

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const auth = await requireAdmin(context.request, context.env)
  if (isResponse(auth)) return auth
  const t = target(context.request)
  if (!t) return errorResponse('member or seat is required', 400)

  const exists = await context.env.DB.prepare(`SELECT id FROM ${tableOf(t.kind)} WHERE id = ?`).bind(t.id).first()
  if (!exists) return errorResponse('Not found', 404)

  const upload = await readOfficerPhoto(context.request)
  if ('problem' in upload) return errorResponse(PROBLEM[upload.problem], OFFICER_PHOTO_PROBLEM_STATUS[upload.problem])

  const photoUrl = await saveOfficerPhoto(context.env, t.kind, t.id, upload.body)
  return jsonResponse({ photoUrl })
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const auth = await requireAdmin(context.request, context.env)
  if (isResponse(auth)) return auth
  const t = target(context.request)
  if (!t) return errorResponse('member or seat is required', 400)
  await removeOfficerPhoto(context.env, t.kind, t.id)
  return jsonResponse({ success: true })
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  // Who may ask is checked first, as on every Admin handler; then the switch.
  const auth = await requireAdmin(context.request, context.env)
  if (isResponse(auth)) return auth
  if (!BOARD_BIOS_ON) return errorResponse('Not found', 404)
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
