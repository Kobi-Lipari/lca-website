// functions/api/admin/members/uscf-names.ts
//
// Admin's "US Chess names" (functions/utils/membership/uscfNames.ts): members whose name and the name US Chess has for
// their ID do not go together.
//
// GET: 200 { total, members }, the latest saved ID first.
// POST { memberId, uscfId }: this one is fine. 200 { ok: true }, and one line in the activity log; 404 when it is not on
// the list (someone marked it, or the member's ID changed since the list was read).
//
// Who may: an LCA admin with a second factor (requireAdmin); 401 signed out, 403 anyone else.
import type { Env } from '../../../types'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { recordAdminAction } from '../../../utils/admin/audit'
import { listUscfNames, markUscfNameFine } from '../../../utils/membership/uscfNames'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { uscfNameFineRequestSchema } from '../../../../domain/contracts/members'

const HEADERS = { 'Cache-Control': 'no-store' } as const

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  return jsonResponse(await listUscfNames(context.env.DB), 200, HEADERS)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, uscfNameFineRequestSchema)
  if (isResponse(body)) return body

  const name = await markUscfNameFine(context.env.DB, authed.member.id, body.memberId, body.uscfId)
  if (name === null) return errorResponse('This one is no longer on the list. Load the list again.', 404)
  await recordAdminAction(context.env.DB, authed.member, {
    action: 'uscf_name_fine', targetMemberId: body.memberId, targetLabel: name, detail: { uscf_id: body.uscfId },
  })
  return jsonResponse({ ok: true }, 200, HEADERS)
}
