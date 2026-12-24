// functions/utils/siteSettingsRead.ts
//
// The read side of the site settings (./siteSettings.ts says what they are): the rows of site_settings under
// "setting.<name>", read at most once in SETTINGS_TTL_MS for each isolate, and the two answers the send paths need,
// whether email is paused and whether the settings came from the database at all.
//
// The daily-emails worker reaches this file through the campaign sender and the scheduled sends, so it imports only
// the two switch files and the settings' own rules, which import nothing; no package, no endpoint, no contract.
//
// While SITE_SETTINGS_ON (./siteSettingsSwitch) is unset nothing here reads the database, and every setting runs as its
// build switch says. The same holds if the settings cannot be read, so a database fault never pauses email.
import {
  MAX_CHOSEN_EVENTS,
  SETTING_NAMES,
  isPerEvent,
  switchOn,
  validValue,
  type SettingName,
  type StoredSetting,
} from '../../domain/settings/siteSettings'
import { parseSchedule, scheduleKey, settleSchedules, type ScheduledChange } from '../../domain/settings/scheduledChanges'
import { SCHEDULED_CHANGES_ON } from './admin/controlRoomSwitch'
import { SITE_SETTINGS_ON } from './siteSettingsSwitch'

/** How long one isolate keeps the settings it read. */
export const SETTINGS_TTL_MS = 30_000

/** The site_settings key a setting is kept under. */
export const settingKey = (name: SettingName): string => `setting.${name}`

/** The settings as read: the stored ones, and whether they came from the database at all. */
export interface SiteSettings {
  fromDatabase: boolean
  stored: Partial<Record<SettingName, StoredSetting>>
  /** Who changed each stored setting last, and when, for the page. */
  changed: Partial<Record<SettingName, { at: string; byId: string | null }>>
  /** The changes set to happen later that still wait (scheduledChanges); left out when there is none. */
  waiting?: Partial<Record<SettingName, ScheduledChange>>
  /** The changes whose time has come and which already count in `stored`, until they are written there; left out when there is none. */
  due?: Partial<Record<SettingName, ScheduledChange>>
}

const NONE: SiteSettings = { fromDatabase: false, stored: {}, changed: {} }

let cache: { at: number; settings: SiteSettings; schedules: Partial<Record<SettingName, ScheduledChange>> } | null = null

/** Forgets the settings this isolate read, so the next read goes to the database. Called after every change. */
export function clearSiteSettingsCache(): void {
  cache = null
}

interface Row {
  key: string
  value: string
  updated_by: string | null
  updated_at: string
}

/** One row's value, or undefined when it does not hold a value this setting can have. */
export function parseStored(name: SettingName, raw: string): StoredSetting | undefined {
  try {
    const parsed = JSON.parse(raw) as { value?: unknown; events?: unknown }
    if (typeof parsed.value !== 'string' || !validValue(name, parsed.value)) return undefined
    const events = isPerEvent(name) && Array.isArray(parsed.events)
      ? [...new Set(parsed.events.filter((e): e is string => typeof e === 'string'))].slice(0, MAX_CHOSEN_EVENTS)
      : []
    return { value: parsed.value, events }
  } catch {
    return undefined
  }
}

/** The settings from the database, without the cache, and the changes set to happen later, whether or not their time has come. */
async function readFromDatabase(db: D1Database): Promise<{ settings: SiteSettings; schedules: Partial<Record<SettingName, ScheduledChange>> }> {
  const keys = [...SETTING_NAMES.map(settingKey), ...(SCHEDULED_CHANGES_ON ? SETTING_NAMES.map(scheduleKey) : [])]
  const schedules: Partial<Record<SettingName, ScheduledChange>> = {}
  const { results } = await db
    .prepare(`SELECT key, value, updated_by, updated_at FROM site_settings WHERE key IN (${keys.map(() => '?').join(', ')})`)
    .bind(...keys)
    .all<Row>()
  const out: SiteSettings = { fromDatabase: true, stored: {}, changed: {} }
  for (const row of results ?? []) {
    const later = SCHEDULED_CHANGES_ON ? SETTING_NAMES.find((n) => scheduleKey(n) === row.key) : undefined
    if (later) {
      const change = parseSchedule(later, row.value)
      if (change) schedules[later] = change
      continue
    }
    const name = SETTING_NAMES.find((n) => settingKey(n) === row.key)
    if (!name) continue
    const stored = parseStored(name, row.value)
    if (!stored) continue
    out.stored[name] = stored
    out.changed[name] = { at: row.updated_at, byId: row.updated_by }
  }
  return { settings: out, schedules }
}

/** The settings as they stand at `now`: a change whose time has come counts as made from that moment. */
function settled(settings: SiteSettings, schedules: Partial<Record<SettingName, ScheduledChange>>, now: number): SiteSettings {
  if (Object.keys(schedules).length === 0) return settings
  const { settings: at, waiting, due } = settleSchedules(settings, schedules, now)
  return { ...at, ...(Object.keys(waiting).length > 0 ? { waiting } : {}), ...(Object.keys(due).length > 0 ? { due } : {}) }
}

/**
 * The settings, from this isolate's copy when it is younger than SETTINGS_TTL_MS. While SITE_SETTINGS_ON is unset,
 * or when the database cannot be read, the answer holds no stored setting, so each runs as its build switch says.
 */
export async function readSiteSettings(db: D1Database, now: number = Date.now()): Promise<SiteSettings> {
  if (!SITE_SETTINGS_ON) return NONE
  if (cache && now - cache.at < SETTINGS_TTL_MS) return settled(cache.settings, cache.schedules, now)
  try {
    const { settings, schedules } = await readFromDatabase(db)
    cache = { at: now, settings, schedules }
    return settled(settings, schedules, now)
  } catch (err) {
    console.error('site settings: could not be read, every setting runs as its build switch says', err)
    return NONE
  }
}

/** The answer to a send started while email is paused. */
export const EMAIL_PAUSED_WORDS = 'All newsletter and group email is paused in Site settings. Nothing was sent.'

/** Whether all newsletter and group email is paused now. */
export async function emailPaused(db: D1Database): Promise<boolean> {
  return switchOn('emailPaused', true, (await readSiteSettings(db)).stored.emailPaused)
}

/**
 * Whether the settings came from the database, so that a setting with no build switch on the server path it guards
 * (the event-day card's answer, a rep adding an event) applies there. With SITE_SETTINGS_ON unset those paths answer
 * as they always did.
 */
export async function settingsApply(db: D1Database): Promise<boolean> {
  return (await readSiteSettings(db)).fromDatabase
}
