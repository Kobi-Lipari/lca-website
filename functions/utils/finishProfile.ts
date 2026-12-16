// functions/utils/finishProfile.ts
//
// The server's half of "Finish your profile" (decision 103). A person whose
// account Admin's "Add past members" made ahead still carries the
// placeholder name until they give their own. The pages send such a person
// to the step before any protected page, but an event's page is public, and
// an entry or a reminder made from it would carry the placeholder onto the
// public entry list, the rating report, the US Chess submission, the
// reminders and the registration-open notice. So the handlers that make
// those refuse while the profile is unfinished, by the same rule as
// src/components/auth/profileStep.ts: MEMBER_IMPORT_ON set, the placeholder
// name, role member and no guardian.
//
// The pages send such a person to the step before the request is made
// (src/components/auth/useFinishProfileFirst.ts), so the server and the
// pages differ in two cases only: while the page has not yet read the
// member, and while an admin is logged in as such a member, when the route
// guard never sends anyone to the step. Refusing here is right in both: the
// server reads the account the request is made for, and the placeholder
// would reach the lists whoever pressed the button. When the refusal comes
// back, the page sends the person to the step, or, while an admin is logged
// in as them, shows these words.
import { FINISH_PROFILE_FIRST, needsProfile } from '../../domain/members/pastMember'
import { MEMBER_IMPORT_ON } from './admin/switches'
import { jsonResponse } from './response'

/** What a refused request is told, kept in domain/members/pastMember.ts so the pages know the refusal by it. */
export { FINISH_PROFILE_FIRST }

/** True when this member must finish their profile before entering an event or asking for a reminder. */
export function mustFinishProfile(member: { full_name: string; role: string; guardian_id?: string | null }): boolean {
  if (!MEMBER_IMPORT_ON) return false
  if (member.role !== 'member' || member.guardian_id) return false
  return needsProfile(member)
}

/** The refusal: 403 with the words above and `finishProfile: true`. */
export function finishProfileFirst(): Response {
  return jsonResponse({ error: FINISH_PROFILE_FIRST, finishProfile: true }, 403)
}
