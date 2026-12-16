// functions/utils/nextMeeting.ts
//
// The "Next annual meeting" setting (governanceTidy; the rules are in domain/settings/nextMeeting.ts): one row of
// site_settings under "setting.nextMeeting", its value the date, time, place and link as JSON. Read for the public
// answer and for Admin's Site settings page, written by the admin route with its log row. Nothing here runs while
// GOVERNANCE_TIDY_ON (./siteSettingsSwitch) is unset.
import { parseNextMeeting, type NextMeeting } from '../../domain/settings/nextMeeting'

/** The site_settings key the setting is kept under. */
export const NEXT_MEETING_KEY = 'setting.nextMeeting'

export interface StoredNextMeeting {
  value: NextMeeting
  changedAt: string
  changedById: string | null
}

/** The saved meeting, or null when none is set or the row holds something this setting cannot. */
export async function readNextMeeting(db: D1Database): Promise<StoredNextMeeting | null> {
  const row = await db
    .prepare('SELECT value, updated_by, updated_at FROM site_settings WHERE key = ?')
    .bind(NEXT_MEETING_KEY)
    .first<{ value: string; updated_by: string | null; updated_at: string }>()
  if (!row) return null
  const value = parseNextMeeting(row.value)
  return value ? { value, changedAt: row.updated_at, changedById: row.updated_by } : null
}
