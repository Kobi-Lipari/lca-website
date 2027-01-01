// functions/utils/mail/emailPauses.ts
//
// How long all newsletter and group email has been paused in Site settings, for the two limits on how old a send may
// be: a Group email campaign's day (functions/utils/admin/campaigns.ts) and a scheduled letter's GIVE_UP_HOURS
// (domain/mail/sendLater.ts). Time spent paused counts towards neither (domain/mail/pausedTime.ts), so mail the pause
// held goes once sends are back on.
//
// The pauses are read from the activity log, where every change of the setting leaves its line with its time, one set to
// happen later among them; a change that has come due and is not written yet, and a pause with no line, are read from
// the setting itself. When nothing can be read the limits are the plain ones. The daily-emails worker reaches this file,
// so it imports no more than the settings' read side.
import { ageLimitMs, pausesFrom, type PauseChange } from '../../../domain/mail/pausedTime'
import { GIVE_UP_HOURS, GIVE_UP_MODIFIER } from '../../../domain/mail/sendLater'
import { readSiteSettings } from '../siteSettingsRead'
import { SITE_SETTINGS_ON } from '../siteSettingsSwitch'

/** The most changes of the setting read, the newest first. */
const CHANGES_READ = 100

const storedMs = (at: string): number => Date.parse(`${at.replace(' ', 'T')}Z`)

/**
 * `limitMs` made longer by the time email was paused within it, as of now. It costs a query only when the setting was
 * changed within the limit or is on: otherwise no pause reaches into it, and the settings already read say so.
 */
export async function limitWithPauses(db: D1Database, limitMs: number, now: number = Date.now()): Promise<number> {
  if (!SITE_SETTINGS_ON) return limitMs
  try {
    const settings = await readSiteSettings(db, now)
    const stored = settings.stored.emailPaused
    const changed = settings.changed.emailPaused
    if (!stored || !changed || (stored.value !== 'on' && storedMs(changed.at) <= now - limitMs)) return limitMs
    const { results } = await db
      .prepare(
        `SELECT created_at AS at, json_extract(detail, '$.to') AS value FROM admin_audit_log
          WHERE action = 'site_setting_set' AND json_valid(detail)
            AND json_extract(detail, '$.setting') = 'emailPaused' AND json_extract(detail, '$.to') IN ('On', 'Off')
          ORDER BY created_at DESC, rowid DESC LIMIT ${CHANGES_READ}`,
      )
      .all<{ at: string; value: string }>()
    const changes: PauseChange[] = (results ?? []).reverse().map((r) => ({ ms: storedMs(r.at), paused: r.value === 'On' }))
    // What the setting says now, from when it was last changed: a change come due that no page has written yet.
    changes.push({ ms: storedMs(changed.at), paused: stored.value === 'on' })
    return ageLimitMs(pausesFrom(changes), now, limitMs)
  } catch (err) {
    console.error('email pauses: could not be read; the age limits are the plain ones', err instanceof Error ? err.message : 'unknown error')
    return limitMs
  }
}

/** GIVE_UP_MODIFIER with the time email was paused left out of it: how far back a scheduled letter's time may be, for SQL's datetime. */
export async function giveUpModifier(db: D1Database, now: number = Date.now()): Promise<string> {
  const plain = GIVE_UP_HOURS * 3_600_000
  const limit = await limitWithPauses(db, plain, now)
  return limit === plain ? GIVE_UP_MODIFIER : `-${Math.ceil(limit / 1000)} seconds`
}
