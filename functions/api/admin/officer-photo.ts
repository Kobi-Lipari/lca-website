// functions/api/admin/officer-photo.ts
//
// Officer photos for the Board page. Admins only.
//   POST   ?member=<id> or ?seat=<id>   body: the JPEG (already square, from the browser)
//   DELETE ?member=<id> or ?seat=<id>   removes it
// A linked seat's photo belongs to the member holding it (it follows them
// to another seat); a seat with no member linked keeps its own. The checks,
// the key and where it is recorded are in ../../utils/admin/officerPhoto.ts,
// shared with a seat holder's own upload (functions/api/board/my-seats.ts).
import type { Env } from '../../types'
import { isResponse, requireAdmin } from '../../utils/auth'
import { readOfficerPhoto, removeOfficerPhoto, saveOfficerPhoto, OFFICER_PHOTO_PROBLEM_STATUS, type OfficerPhotoProblem } from '../../utils/admin/officerPhoto'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'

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
