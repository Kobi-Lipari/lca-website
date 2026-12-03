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
import { needsProfile } from '../../domain/members/pastMember'
import { MEMBER_IMPORT_ON } from './admin/switches'
import { jsonResponse } from './response'

/** What a refused request is told. The page reads `finishProfile` and sends the person to the step. */
export const FINISH_PROFILE_FIRST = 'Finish your profile first: add your name, then try again.'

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
