// functions/utils/pauses.ts
//
// The control room's pauses where they apply (sitePauses): one question an endpoint asks before it does the paused
// thing, and the answer a visitor gets while it is paused. A pause is a site setting (domain/settings/siteSettings.ts),
// changed on Admin by an LCA admin with the second sign-in step, with a reason and a line in the log. While PAUSES_ON
// is unset nothing is paused, whatever is stored. If the settings cannot be read, nothing is paused: a pause never
// closes a part of the site by accident.
import { PAUSE_VISITOR_WORDS, switchOn, type PauseSetting } from '../../domain/settings/siteSettings'
import { PAUSES_ON } from './admin/controlRoomSwitch'
import { readSiteSettings } from './siteSettingsRead'
import { jsonResponse } from './response'

/** The status of a refusal for a pause: the part is closed for now, by choice. */
export const PAUSED_STATUS = 503

/** Whether a part of the site is paused now. */
export async function pausedNow(db: D1Database, name: PauseSetting): Promise<boolean> {
  if (!PAUSES_ON) return false
  return switchOn(name, true, (await readSiteSettings(db)).stored[name])
}

/** The refusal for a first sign-in while new sign-ups are paused. */
export const signupsPausedResponse = (): Response =>
  jsonResponse({ error: PAUSE_VISITOR_WORDS.signupsPaused, paused: 'signupsPaused' }, PAUSED_STATUS, { 'Cache-Control': 'no-store' })

/** The refusal for a paused part, or null when it is running. The body names the pause, so a page can say more than the words. */
export async function pauseRefusal(db: D1Database, name: PauseSetting): Promise<Response | null> {
  if (!(await pausedNow(db, name))) return null
  return jsonResponse({ error: PAUSE_VISITOR_WORDS[name], paused: name }, PAUSED_STATUS, { 'Cache-Control': 'no-store' })
}
