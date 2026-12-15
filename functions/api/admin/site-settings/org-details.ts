// functions/api/admin/site-settings/org-details.ts
//
// PUT /api/admin/site-settings/org-details  { value: { legalName, statusLine, mailingAddress, contactEmail, phone } | null }
// one change; the answer is the Site settings page again
//
// The "Organization details" setting on Admin's Site settings page. An LCA admin with the second sign-in step only
// (requireAdmin). Answers 404 while SITE_SETTINGS_ON is unset, before anything else. A null value, or one with every
// field empty, clears the details, so the public site goes back to showing none of them.
//
// A value is refused with 400 unless each field is plain words within its limit (no markup or control characters), the
// contact email looks like an email address and the phone like a phone number. A change to the value already kept
// writes nothing. Any other is written with its log row in one batch (the admin log's 'site_setting_set', with who,
// when, and which fields were filled before and after; the values themselves stay out of the log), so a change is
// never kept without its log row.
import type { Env } from '../../../types'
import { adminOrgDetailsRequestSchema } from '../../../../domain/contracts/siteSettings'
import { ORG_DETAILS_LABEL, cleanOrgDetails, orgDetailsEmpty, orgDetailsWords } from '../../../../domain/settings/orgDetails'
import { auditId } from '../../../utils/admin/auditId'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { ORG_DETAILS_KEY, readOrgDetails } from '../../../utils/orgDetails'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { clearSiteSettingsCache, readSiteSettings } from '../../../utils/siteSettings'
import { SITE_SETTINGS_ON } from '../../../utils/siteSettingsSwitch'
import { SITE_SETTING_ACTION, sitePage } from '../site-settings'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPut: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireAdmin(context.request, env)
  if (isResponse(authed)) return authed

  const body = await parseBody(context.request, adminOrgDetailsRequestSchema)
  if (body instanceof Response) return body

  let next = null
  if (body.value !== null) {
    const clean = cleanOrgDetails(body.value)
    if (clean.value === null) return errorResponse(clean.error, 400)
    next = orgDetailsEmpty(clean.value) ? null : clean.value
  }

  const old = (await readOrgDetails(env.DB))?.value ?? null
  const same = JSON.stringify(old) === JSON.stringify(next)
  if (!same) {
    const db = env.DB
    const log = db
      .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, detail) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(
        auditId(),
        authed.member.id,
        authed.member.email,
        SITE_SETTING_ACTION,
        ORG_DETAILS_LABEL,
        JSON.stringify({ setting: 'orgDetails', from: orgDetailsWords(old), to: orgDetailsWords(next), events: [], reason: null }),
      )
    await db.batch([
      next
        ? db
            .prepare(
              `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
               ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
            )
            .bind(ORG_DETAILS_KEY, JSON.stringify(next), authed.member.id)
        : db.prepare('DELETE FROM site_settings WHERE key = ?').bind(ORG_DETAILS_KEY),
      log,
    ])
    clearSiteSettingsCache()
  }

  return jsonResponse(await sitePage(env, await readSiteSettings(env.DB)), 200, { 'Cache-Control': 'no-store' })
}
