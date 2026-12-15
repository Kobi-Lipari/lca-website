// functions/utils/orgDetails.ts
//
// The "Organization details" setting (rules in domain/settings/orgDetails.ts): one row of site_settings under
// "setting.orgDetails", its value the legal name, status line, mailing address, contact email and phone as JSON. Read
// for the public answer and for Admin's Site settings page, written by the admin route with its log row. It follows
// SITE_SETTINGS_ON (./siteSettingsSwitch) and has no switch of its own: with every field empty the public site shows
// nothing.
import { orgDetailsEmpty, parseOrgDetails, type OrgDetails } from '../../domain/settings/orgDetails'

/** The site_settings key the setting is kept under. */
export const ORG_DETAILS_KEY = 'setting.orgDetails'

export interface StoredOrgDetails {
  value: OrgDetails
  changedAt: string
  changedById: string | null
}

/** The saved details, or null when none are set (or all are empty) or the row holds something this setting cannot. */
export async function readOrgDetails(db: D1Database): Promise<StoredOrgDetails | null> {
  const row = await db
    .prepare('SELECT value, updated_by, updated_at FROM site_settings WHERE key = ?')
    .bind(ORG_DETAILS_KEY)
    .first<{ value: string; updated_by: string | null; updated_at: string }>()
  if (!row) return null
  const value = parseOrgDetails(row.value)
  return value && !orgDetailsEmpty(value) ? { value, changedAt: row.updated_at, changedById: row.updated_by } : null
}
