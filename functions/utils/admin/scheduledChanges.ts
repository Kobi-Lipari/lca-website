// functions/utils/admin/scheduledChanges.ts
//
// The tidying of changes set to happen later (scheduledChanges, domain/settings/scheduledChanges.ts). A change takes
// effect by itself at its time, on every read of the settings. This writes each one whose time has come into the
// setting's own row, takes its waiting row away, and writes its line in the activity log, all in one batch, so the
// log shows the change at the time it happened and under the name of who set it. The admin pages call it when opened.
import { SETTING_WORDS, valueWords, type SettingName } from '../../../domain/settings/siteSettings'
import { scheduleKey, storedTime } from '../../../domain/settings/scheduledChanges'
import { currentValue } from '../siteSettings'
import { clearSiteSettingsCache, readSiteSettings, settingKey } from '../siteSettingsRead'
import { auditId } from './auditId'
import { SCHEDULED_CHANGES_ON } from './controlRoomSwitch'

/** The admin log's action for a change of a site setting (the same as a change made by hand). */
const SITE_SETTING_ACTION = 'site_setting_set'

/** The reason a tidied change carries in the log, before the scheduler's own words. */
export const ON_SCHEDULE = 'On schedule'

/** Writes each change whose time has come. Answers how many it wrote. A failure writes nothing and is tried again later. */
export async function applyDueSchedules(db: D1Database, nowMs: number = Date.now()): Promise<number> {
  if (!SCHEDULED_CHANGES_ON) return 0
  clearSiteSettingsCache()
  const settings = await readSiteSettings(db, nowMs)
  const due = Object.entries(settings.due ?? {}) as [SettingName, NonNullable<NonNullable<typeof settings.due>[SettingName]>][]
  if (due.length === 0) return 0
  // What each setting held before its change, read without the changes counted.
  const before = await db
    .prepare(`SELECT key, value FROM site_settings WHERE key IN (${due.map(() => '?').join(', ')})`)
    .bind(...due.map(([name]) => settingKey(name)))
    .all<{ key: string; value: string }>()
  let written = 0
  for (const [name, change] of due) {
    const row = before.results.find((r) => r.key === settingKey(name))
    let from = valueWords(currentValue({ fromDatabase: true, stored: {}, changed: {} }, name).value)
    try {
      const old = row ? (JSON.parse(row.value) as { value?: unknown; events?: unknown }) : null
      if (old && typeof old.value === 'string') from = valueWords(old.value, Array.isArray(old.events) ? (old.events as string[]) : [])
    } catch { /* an unreadable row reads as the build switch's value */ }
    const at = storedTime(change.ms)
    const statements = (actor: string | null) => [
      db
        .prepare(
          `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        )
        .bind(settingKey(name), JSON.stringify({ value: change.value, events: [] }), actor, at),
      db.prepare('DELETE FROM site_settings WHERE key = ?').bind(scheduleKey(name)),
      db
        .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, detail, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?)`)
        .bind(
          auditId(),
          actor,
          SITE_SETTING_ACTION,
          SETTING_WORDS[name].label,
          JSON.stringify({ setting: name, from, to: valueWords(change.value), events: [], reason: `${ON_SCHEDULE}${change.reason ? `: ${change.reason}` : ''}`, scheduled: true }),
          at,
        ),
    ]
    try {
      await db.batch(statements(change.byId))
      written += 1
    } catch {
      // The person who set it may be gone from the members table: the change is still written, under no name.
      try {
        await db.batch(statements(null))
        written += 1
      } catch (err) {
        console.error('scheduled changes: a change that came due could not be written; it still counts, and is tried again', err)
      }
    }
  }
  clearSiteSettingsCache()
  return written
}
