// functions/api/meeting.ts: GET /api/meeting, the annual meeting's join details for the public page (/meeting).
// Only the details that are filled in are sent, so a meeting with nothing posted answers {} and the page shows no
// link, ID, passcode or number. Nothing about a meeting is held in the code.
import type { Env } from '../types'
import { filledMeetingDetails } from '../../domain/meeting/details'
import { readMeetingDetails } from '../utils/admin/meetingDetails'
import { handleOptions, jsonResponse } from '../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const details = filledMeetingDetails(await readMeetingDetails(context.env.DB))
  return jsonResponse({ meeting: details }, 200, { 'Cache-Control': 'no-store' })
}
