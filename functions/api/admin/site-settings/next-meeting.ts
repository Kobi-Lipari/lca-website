// functions/api/admin/site-settings/next-meeting.ts
//
// PUT /api/admin/site-settings/next-meeting  { value: { date, time, place, link } | null }  one change; the answer is
// the Site settings page again
//
// The "Next annual meeting" setting on Admin's Site settings page (governanceTidy). An LCA admin with the second
// sign-in step only (requireAdmin). Answers 404 while SITE_SETTINGS_ON or GOVERNANCE_TIDY_ON is unset, before
// anything else. A null value clears the meeting, so the Annual meeting page goes back to its words for no date.
//
// A value is refused with 400 unless the date is a real day, the time (if any) a real time in Central, the place plain
// words within its limit and the link an https address within its limit with no markup. A change to the value already
// kept writes nothing. Any other is written with its log row in one batch (the admin log's 'site_setting_set', with
// who, when, and the value before and after), so a change is never kept without its log row.
import type { Env } from '../../../types'
import { adminNextMeetingRequestSchema } from '../../../../domain/contracts/siteSettings'
import { NEXT_MEETING_LABEL, cleanNextMeeting, nextMeetingWords } from '../../../../domain/settings/nextMeeting'
import { auditId } from '../../../utils/admin/auditId'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { NEXT_MEETING_KEY, readNextMeeting } from '../../../utils/nextMeeting'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { clearSiteSettingsCache, readSiteSettings } from '../../../utils/siteSettings'
import { GOVERNANCE_TIDY_ON, SITE_SETTINGS_ON } from '../../../utils/siteSettingsSwitch'
import { SITE_SETTING_ACTION, sitePage } from '../site-settings'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPut: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !GOVERNANCE_TIDY_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireAdmin(context.request, env)
  if (isResponse(authed)) return authed

  const body = await parseBody(context.request, adminNextMeetingRequestSchema)
  if (body instanceof Response) return body

  let next = null
  if (body.value !== null) {
    const clean = cleanNextMeeting(body.value)
    if (clean.value === null) return errorResponse(clean.error, 400)
    next = clean.value
  }

  const old = (await readNextMeeting(env.DB))?.value ?? null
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
        NEXT_MEETING_LABEL,
        JSON.stringify({ setting: 'nextMeeting', from: nextMeetingWords(old), to: nextMeetingWords(next), events: [], reason: null }),
      )
    await db.batch([
      next
        ? db
            .prepare(
              `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
               ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
            )
            .bind(NEXT_MEETING_KEY, JSON.stringify(next), authed.member.id)
        : db.prepare('DELETE FROM site_settings WHERE key = ?').bind(NEXT_MEETING_KEY),
      log,
    ])
    clearSiteSettingsCache()
  }

  return jsonResponse(await sitePage(env, await readSiteSettings(env.DB)), 200, { 'Cache-Control': 'no-store' })
}
