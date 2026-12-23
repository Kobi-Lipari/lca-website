// functions/api/admin/control-room.ts
//
// GET /api/admin/control-room: the health of the site's parts and the wellness of the association (controlRoom), for
// Admin. Answers 404 while CONTROL_ROOM_ON is unset, before reading who asks. Let in as the admin screens are: an
// LCA admin with a second sign-in step, and the roles that look only; who holds admin is sent to the LCA admin
// alone. Read only, never cached. Its contract is
// controlRoomResponseSchema in domain/contracts/controlRoom.ts.
import type { Env } from '../../types'
import type { ControlRoomResponse } from '../../../domain/contracts/controlRoom'
import { isResponse, requireAdminView } from '../../utils/auth'
import { loadAdminHolders, secondStepReader } from '../../utils/admin/adminHolders'
import { loadControls, loadHealth, loadWellness, stored } from '../../utils/admin/controlRoom'
import { CONTROL_ROOM_ON } from '../../utils/admin/controlRoomSwitch'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!CONTROL_ROOM_ON) return errorResponse('Not found', 404)
  const authed = await requireAdminView(context.request, context.env)
  if (isResponse(authed)) return authed
  // Who holds admin names people, so it is read for an LCA admin alone; a list that cannot be read is left out.
  const holders = authed.member.role === 'lca_admin' ? await loadAdminHolders(context.env.DB, secondStepReader(context.env)).catch(() => null) : null
  const now = Date.now()
  const [health, wellness, controls] = await Promise.all([loadHealth(context.env.DB, now), loadWellness(context.env.DB, now), loadControls(context.env.DB, holders)])
  const answer: ControlRoomResponse = { checkedAt: stored(now), health, wellness, controls }
  return jsonResponse(answer, 200, { 'Cache-Control': 'private, no-store' })
}
