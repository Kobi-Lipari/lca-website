// functions/api/admin/meeting.ts: the annual meeting's join details, for the Admin form.
//   GET   every field as saved (empty where nothing is filled in).
//   PATCH all four fields, replacing what was saved; an empty one clears that field, and four empty ones remove the row.
// Guarded by requireMeetingEditor: an LCA admin, the President seat's holder or the Media manager seat's holder. A
// save writes one Admin activity row naming the fields that changed, never their values.
import type { Env } from '../../types'
import { cleanMeetingDetails, MEETING_FIELDS } from '../../../domain/meeting/details'
import { recordAdminAction } from '../../utils/admin/audit'
import { readMeetingDetails, saveMeetingDetails } from '../../utils/admin/meetingDetails'
import { isResponse, requireMeetingEditor } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

const NO_STORE = { 'Cache-Control': 'no-store' }

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireMeetingEditor(context.request, context.env)
  if (isResponse(authed)) return authed
  return jsonResponse({ meeting: await readMeetingDetails(context.env.DB) }, 200, NO_STORE)
}

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const authed = await requireMeetingEditor(context.request, context.env)
  if (isResponse(authed)) return authed

  const body = await parseJsonBody<unknown>(context.request)
  if (!body) return errorResponse('Invalid JSON body', 400)
  const cleaned = cleanMeetingDetails(body)
  if (cleaned.error !== null) return errorResponse(cleaned.error, 400)

  const before = await readMeetingDetails(context.env.DB)
  const changed = MEETING_FIELDS.filter((f) => before[f] !== cleaned.details[f])
  await saveMeetingDetails(context.env.DB, cleaned.details, authed.member.id)
  if (changed.length > 0) {
    await recordAdminAction(context.env.DB, authed.member, {
      action: 'meeting_details_set',
      targetLabel: 'Annual meeting details',
      detail: { changed },
    })
  }
  return jsonResponse({ meeting: cleaned.details }, 200, NO_STORE)
}
