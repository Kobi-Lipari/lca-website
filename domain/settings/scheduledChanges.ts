// domain/settings/scheduledChanges.ts
//
// A change to a site setting that is set to happen later (scheduledChanges): "turn this off at 6 PM Friday". Each
// setting can have one waiting change. It is kept as one row of site_settings under "setting.schedule.<name>", its
// value the change as JSON, so nothing about the database's shape changes.
//
// The change takes effect by itself at its time: from then on every read of the settings counts it as made, whether or
// not anything has yet written it into the setting's own row. Writing it there, with its line in the log, is tidying
// that the admin pages do when they are next opened (functions/utils/admin/scheduledChanges.ts).
//
// Pure rules only, and no import but the settings' own, so the worker that reads the settings can read these too.
import { SETTING_NAMES, isPerEvent, validValue, type SettingName, type SettingValue, type StoredSetting } from './siteSettings'

/** The site_settings key a setting's waiting change is kept under. */
export const scheduleKey = (name: SettingName): string => `setting.schedule.${name}`

/** How far ahead a change may be set. */
export const SCHEDULE_MAX_DAYS = 366

/** A waiting change as stored. */
export interface ScheduledChange {
  /** The value the setting takes: on or off, or for a setting chosen per event, off or all. */
  value: SettingValue
  /** The moment it happens, in milliseconds. */
  ms: number
  /** Why, in the words of who set it. */
  reason: string
  /** The member who set it. */
  byId: string | null
}

/** The values a change can be set to later: never 'chosen', whose events are picked on Site settings. */
export function schedulableValues(name: SettingName): SettingValue[] {
  return isPerEvent(name) ? ['off', 'all'] : ['on', 'off']
}

/** One stored row made a change, or undefined when it holds anything a change cannot. */
export function parseSchedule(name: SettingName, raw: string): ScheduledChange | undefined {
  try {
    const read = JSON.parse(raw) as Record<string, unknown>
    if (typeof read.value !== 'string' || !validValue(name, read.value) || !schedulableValues(name).includes(read.value)) return undefined
    if (typeof read.ms !== 'number' || !Number.isFinite(read.ms) || read.ms <= 0) return undefined
    return { value: read.value, ms: read.ms, reason: typeof read.reason === 'string' ? read.reason : '', byId: typeof read.byId === 'string' && read.byId ? read.byId : null }
  } catch {
    return undefined
  }
}

/** A moment as the database stores a time (UTC). */
export const storedTime = (ms: number): string => new Date(ms).toISOString().replace('T', ' ').slice(0, 19)

export interface WithSchedules {
  stored: Partial<Record<SettingName, StoredSetting>>
  changed: Partial<Record<SettingName, { at: string; byId: string | null }>>
}

/**
 * The settings as they stand at `nowMs`: each waiting change whose time has come counts as made. Answers the settings
 * to use, the changes still waiting, and the ones that have come due (for the tidying).
 */
export function settleSchedules<T extends WithSchedules>(
  settings: T,
  schedules: Partial<Record<SettingName, ScheduledChange>>,
  nowMs: number,
): { settings: T; waiting: Partial<Record<SettingName, ScheduledChange>>; due: Partial<Record<SettingName, ScheduledChange>> } {
  const waiting: Partial<Record<SettingName, ScheduledChange>> = {}
  const due: Partial<Record<SettingName, ScheduledChange>> = {}
  let stored = settings.stored
  let changed = settings.changed
  for (const name of SETTING_NAMES) {
    const change = schedules[name]
    if (!change) continue
    if (change.ms > nowMs) {
      waiting[name] = change
      continue
    }
    due[name] = change
    stored = { ...stored, [name]: { value: change.value, events: [] } }
    changed = { ...changed, [name]: { at: storedTime(change.ms), byId: change.byId } }
  }
  return { settings: stored === settings.stored ? settings : { ...settings, stored, changed }, waiting, due }
}
