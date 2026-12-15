// functions/api/admin/members/import.ts
//
// POST: Admin's "Add past members" (decision 103), one request of a run. The
// page sends a run's pieces of text 25 at a time, one request after the
// other; each request answers its own counts and adds them to the run's one
// line in the activity log. See functions/utils/admin/pastMembers.ts for what
// happens to each address.
//
// Who may: an LCA admin with a second factor (requireAdmin). Not the
// President seat's holder, the media manager or a view-only officer: it makes
// accounts.
//
// The answers:
//   401  signed out; 403 anyone else, or an LCA admin with no second factor,
//        whatever the switch says, as every handler of Admin answers them
//   404  to an LCA admin while MEMBER_IMPORT_ON is unset, before the body is read
//   400  a body its contract refuses, in the field's words
//   200  { added, already, signInOnly, doNotSend, notAddress, failed }, numbers
//        only, never an address, an id or a name
import type { Env } from '../../../types'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { MEMBER_IMPORT_ON } from '../../../utils/admin/switches'
import { addPastMembers, recordImportCounts } from '../../../utils/admin/pastMembers'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { memberImportRequestSchema, type MemberImportResponse } from '../../../../domain/contracts/members'
import { settingOn } from '../../../utils/siteSettings'

/** What every answer of this endpoint carries: kept by no cache. */
const HEADERS = { 'Cache-Control': 'no-store' } as const

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context

  const authed = await requireAdmin(request, env)
  if (isResponse(authed)) return authed
  if (!MEMBER_IMPORT_ON) return errorResponse('Not found', 404)
  // Turned off in Site settings: the same answer as the build switch's.
  if (!(await settingOn(env.DB, 'memberImport'))) return errorResponse('Not found', 404)

  const body = await parseBody(request, memberImportRequestSchema)
  if (isResponse(body)) return body

  const counts = await addPastMembers(env, body.addresses)
  await recordImportCounts(env.DB, authed.member, body.runId, counts)

  const answer: MemberImportResponse = counts
  return jsonResponse(answer, 200, HEADERS)
}
