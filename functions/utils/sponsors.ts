// functions/utils/sponsors.ts
//
// The "Sponsors" setting (sponsors; the rules are in domain/settings/sponsors.ts): one row of site_settings under
// "setting.sponsors", its value the timings and the sponsors as JSON. Read for the public answer and for Admin's Site
// settings page, written by the admin route with its log row. Nothing here runs while SPONSORS_ON
// (./siteSettingsSwitch) is unset.
import { SPONSORS_KEY, parseSponsorSettings, type SponsorSettings } from '../../domain/settings/sponsors'

export { SPONSORS_KEY }

export interface StoredSponsors {
  value: SponsorSettings
  changedAt: string
  changedById: string | null
}

/** The saved setting, or null when none is saved or the row holds something this setting cannot. */
export async function readSponsors(db: D1Database): Promise<StoredSponsors | null> {
  const row = await db
    .prepare('SELECT value, updated_by, updated_at FROM site_settings WHERE key = ?')
    .bind(SPONSORS_KEY)
    .first<{ value: string; updated_by: string | null; updated_at: string }>()
  if (!row) return null
  const value = parseSponsorSettings(row.value)
  return value ? { value, changedAt: row.updated_at, changedById: row.updated_by } : null
}
