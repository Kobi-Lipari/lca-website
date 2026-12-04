// functions/api/admin/campaigns/preview.ts
import type { Env } from '../../../types'
import { isResponse, requireMailer } from '../../../utils/auth'
import { BY_CLUB_REFUSED, clubFilterRefused, resolveRecipients, type CampaignFilter } from '../../../utils/admin/campaigns'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authResult = await requireMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const body = await parseJsonBody<{ filter?: CampaignFilter }>(context.request)
  if (clubFilterRefused(body?.filter)) return errorResponse(BY_CLUB_REFUSED, 400)
  const recipients = await resolveRecipients(context.env.DB, body?.filter ?? {})

  // Returns the actual resolved people, not just a count — the admin UI
  // uses this to show a reviewable, X-able list before anything sends.
  return jsonResponse({ count: recipients.length, recipients })
}