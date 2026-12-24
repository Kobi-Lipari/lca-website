// functions/utils/pauses.ts
//
// The control room's pauses where they apply (sitePauses): one question an endpoint asks before it does the paused
// thing, and the answer a visitor gets while it is paused. A pause is a site setting (domain/settings/siteSettings.ts),
// changed on Admin by an LCA admin with the second sign-in step, with a reason and a line in the log. While PAUSES_ON
// is unset nothing is paused, whatever is stored. If the settings cannot be read, nothing is paused: a pause never
// closes a part of the site by accident.
//
// What the visitor is told is the standard sentence for the pause, or the admin's own words for it when some are
// saved (pauseWordsKey). They are read only once a part is found paused, so a running site pays nothing for them.
import { PAUSE_SETTINGS, PAUSE_VISITOR_WORDS, cleanPauseWords, pauseWordsKey, switchOn, type PauseSetting } from '../../domain/settings/siteSettings'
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

/** Each pause's own words as saved, empty where none are. A read that fails gives none, so the standard words stand. */
export async function readPauseWords(db: D1Database): Promise<Record<PauseSetting, string>> {
  const out = Object.fromEntries(PAUSE_SETTINGS.map((name) => [name, ''])) as Record<PauseSetting, string>
  try {
    const keys = PAUSE_SETTINGS.map(pauseWordsKey)
    const { results } = await db
      .prepare(`SELECT key, value FROM site_settings WHERE key IN (${keys.map(() => '?').join(', ')})`)
      .bind(...keys)
      .all<{ key: string; value: string }>()
    for (const row of results ?? []) {
      const name = PAUSE_SETTINGS.find((n) => pauseWordsKey(n) === row.key)
      if (name) out[name] = cleanPauseWords(row.value).value ?? ''
    }
  } catch (err) {
    console.error('site pauses: the visitor words could not be read, the standard words are used', err)
  }
  return out
}

/** What a visitor is told while this part is paused: the admin's own words, or the standard ones. */
export async function visitorWords(db: D1Database, name: PauseSetting): Promise<string> {
  return (await readPauseWords(db))[name] || PAUSE_VISITOR_WORDS[name]
}

const refusal = async (db: D1Database, name: PauseSetting): Promise<Response> =>
  jsonResponse({ error: await visitorWords(db, name), paused: name }, PAUSED_STATUS, { 'Cache-Control': 'no-store' })

/** The refusal for a first sign-in while new sign-ups are paused. */
export const signupsPausedResponse = (db: D1Database): Promise<Response> => refusal(db, 'signupsPaused')

/** The refusal for a paused part, or null when it is running. The body names the pause, so a page can say more than the words. */
export async function pauseRefusal(db: D1Database, name: PauseSetting): Promise<Response | null> {
  if (!(await pausedNow(db, name))) return null
  return refusal(db, name)
}
