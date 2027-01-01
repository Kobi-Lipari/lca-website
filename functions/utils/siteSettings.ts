// functions/utils/siteSettings.ts
//
// The site settings an LCA admin turns on and off while the site runs (Admin, Site settings; the names, words and
// rules are in domain/settings/siteSettings.ts). Each one is kept as a row of site_settings under the key
// "setting.<name>", its value a small JSON object { value, events }. A setting with no row runs as its build switch
// says, so the table holds nothing for them until someone changes one.
//
// The server reads them at runtime, at most once in SETTINGS_TTL_MS for each isolate, and applies them wherever the
// matching build switch is read: a build switch still has the last word, so a setting can only take a feature away
// that its build switch allows, or give it back. Every change is written to the admin log (action
// 'site_setting_set') with who, when, the value before and after, and the reason.
//
// SITE_SETTINGS_ON (./siteSettingsSwitch) is the server half of siteSettings in src/lib/features.ts, held equal to it
// by test/unit/site-settings-switch.test.ts. While it is unset nothing reads the database (./siteSettingsRead): every
// setting runs as its build switch says, and the settings' routes answer 404. The same holds if the settings cannot be
// read, so a database fault never turns a feature on or pauses email.
//
// Every build switch is read inside a function, at each call, never copied into a variable here, so a test can turn
// one on through a getter on its mocked module.
import { eventOn, switchOn, valueOf, type PerEventSetting, type SettingName, type StoredSetting } from '../../domain/settings/siteSettings'
import { PAUSES_ON } from './admin/controlRoomSwitch'
import { MEMBER_IMPORT_ON } from './admin/switches'
import { MANUAL_EVENTS_ON } from './events/external'
import { ROSTER_SHORT_NAMES } from './events/publicAnswer'
import { FEED_STALE_REPORT_ON } from './feedStale'
import { INSTAGRAM_ON } from './instagram'
import { NEW_LIVE_ON } from './live/published'
import { PUBLISH_ROUNDS_ON } from './live/publishSwitch'
import { EVENT_DAY_CARD_ON, TOURNAMENT_RESULTS_ON } from './siteSettingsSwitch'
import { readSiteSettings, type SiteSettings } from './siteSettingsRead'

// The read side lives in ./siteSettingsRead, which the daily-emails worker reaches without the build switches' files.
export {
  EMAIL_PAUSED_WORDS,
  SETTINGS_TTL_MS,
  clearSiteSettingsCache,
  emailPaused,
  parseStored,
  readSiteSettings,
  settingKey,
  settingsApply,
  type SiteSettings,
} from './siteSettingsRead'

/** The two Instagram keys, set in Cloudflare; the Instagram setting stays locked without them. */
export interface InstagramKeys {
  INSTAGRAM_ACCESS_TOKEN?: string
  INSTAGRAM_ACCOUNT_ID?: string
}

/** Each setting's build switch, read at the call. */
export function buildSwitch(name: SettingName): boolean {
  switch (name) {
    case 'emailPaused':
    case 'seatSecondStep':
    case 'joinAndEnter':
      return true
    case 'rosterShortNames':
      return ROSTER_SHORT_NAMES
    case 'repEvents':
      return MANUAL_EVENTS_ON
    case 'tournamentResults':
      return TOURNAMENT_RESULTS_ON
    case 'eventDayCard':
      return EVENT_DAY_CARD_ON
    case 'live':
      return NEW_LIVE_ON
    case 'memberImport':
      return MEMBER_IMPORT_ON
    case 'feedStaleNote':
      return FEED_STALE_REPORT_ON
    case 'instagram':
      return INSTAGRAM_ON
    case 'paymentsPaused':
    case 'scanPaused':
    case 'formsPaused':
    case 'signupsPaused':
      return PAUSES_ON
  }
}

/**
 * Why a setting cannot be turned on yet, in words for the page, or null when it can. Turning a setting off is never
 * refused.
 */
export function lockedReason(name: SettingName, env?: InstagramKeys): string | null {
  if (name === 'live') {
    if (!PUBLISH_ROUNDS_ON) return 'Needs round publishing turned on first, and one event run with it.'
    if (!NEW_LIVE_ON) return 'Needs the live pages added to the site first.'
    return null
  }
  if (name === 'eventDayCard' && !EVENT_DAY_CARD_ON) return 'Needs the event-day card added to the site first, after a check with a real entry.'
  if (name === 'instagram') {
    if (env && (!env.INSTAGRAM_ACCESS_TOKEN || !env.INSTAGRAM_ACCOUNT_ID)) return 'Not yet: needs the Instagram keys in Cloudflare.'
    if (!INSTAGRAM_ON) return 'Not yet: needs the Instagram keys in Cloudflare and the feed added to the site.'
    return null
  }
  if (!buildSwitch(name)) return 'Not on this site yet: it needs a site update first.'
  return null
}

/** Whether a plain switch is on now. */
export async function settingOn(db: D1Database, name: Exclude<SettingName, PerEventSetting>): Promise<boolean> {
  const settings = await readSiteSettings(db)
  return switchOn(name, buildSwitch(name), settings.stored[name])
}

/** Whether a setting chosen per event is on for one event now. */
export async function settingOnFor(db: D1Database, name: PerEventSetting, tournamentId: string): Promise<boolean> {
  const settings = await readSiteSettings(db)
  return eventOn(name, buildSwitch(name), settings.stored[name], tournamentId)
}

/** The value a setting has now, stored or by its build switch. */
export function currentValue(settings: SiteSettings, name: SettingName): StoredSetting {
  return valueOf(name, buildSwitch(name), settings.stored[name])
}
