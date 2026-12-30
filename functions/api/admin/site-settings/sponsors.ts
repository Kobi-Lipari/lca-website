// functions/api/admin/site-settings/sponsors.ts
//
// GET /api/admin/site-settings/sponsors  the Sponsors group: the setting, who last changed it, how many show today
// PUT /api/admin/site-settings/sponsors  { value: { eventSeconds, sponsorSeconds, sponsors: [...] } | null }  one change;
//                                        the answer is the group again
//
// The "Sponsors" group on Admin's Site settings page (sponsors). An LCA admin, the President seat's holder or the Media
// manager seat's holder, the seats with the second sign-in step only while the authenticator switch is on (requireSponsorManager, functions/utils/auth.ts). Both answer 404 while SITE_SETTINGS_ON or SPONSORS_ON is unset, before anything else. A null value
// clears every sponsor, so the home page's panel goes back to the event card alone.
//
// A value is refused with 400 unless the seconds are whole numbers in range (event 8 to 20, each sponsor 4 to 12), there
// are at most six sponsors, and each has a name, an https link, an https logo address, plain words within their limits
// (a message of 90 characters at most) and real days. Nothing is taken as markup. A change to the value already kept
// writes nothing. Any other is written with its log row in one batch (the admin log's 'site_setting_set', with who,
// when, and the value before and after), so a change is never kept without its log row.
import type { Env } from '../../../types'
import { adminSponsorsRequestSchema, type AdminSponsors } from '../../../../domain/contracts/sponsors'
import { ownLogoKey } from '../../../../domain/settings/sponsorLogo'
import { SPONSORS_KEY, SPONSORS_LABEL, cleanSponsorSettings, publicSponsors, sponsorsWords, type SponsorSettings } from '../../../../domain/settings/sponsors'
import { auditId } from '../../../utils/admin/auditId'
import { isResponse, requireSponsorManager } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { clearSiteSettingsCache } from '../../../utils/siteSettings'
import { SITE_SETTINGS_ON, SPONSORS_ON } from '../../../utils/siteSettingsSwitch'
import { readSponsors } from '../../../utils/sponsors'
import { SITE_SETTING_ACTION } from '../site-settings'

const NO_STORE = { 'Cache-Control': 'no-store' }

async function page(db: D1Database): Promise<AdminSponsors> {
  const stored = await readSponsors(db)
  let by: string | null = null
  if (stored) {
    if (stored.changedById) {
      const row = await db.prepare('SELECT full_name FROM members WHERE id = ?').bind(stored.changedById).first<{ full_name: string | null }>()
      by = row ? (row.full_name?.trim() || 'An admin') : 'A deleted account'
    } else {
      by = 'A deleted account'
    }
  }
  return {
    value: stored?.value ?? null,
    changedAt: stored?.changedAt ?? null,
    changedBy: by,
    activeNow: publicSponsors(stored?.value ?? null)?.items.length ?? 0,
  }
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SPONSORS_ON) return errorResponse('Not found', 404)
  const authed = await requireSponsorManager(context.request, context.env)
  if (isResponse(authed)) return authed
  return jsonResponse(await page(context.env.DB), 200, NO_STORE)
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SPONSORS_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireSponsorManager(context.request, env)
  if (isResponse(authed)) return authed

  const body = await parseBody(context.request, adminSponsorsRequestSchema)
  if (body instanceof Response) return body

  let next: SponsorSettings | null = null
  if (body.value !== null) {
    const clean = cleanSponsorSettings(body.value)
    if (clean.value === null) return errorResponse(clean.error, 400)
    next = clean.value
  }

  const old = (await readSponsors(env.DB))?.value ?? null
  if (JSON.stringify(old) !== JSON.stringify(next)) {
    const db = env.DB
    const log = db
      .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, detail) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(
        auditId(),
        authed.member.id,
        authed.member.email,
        SITE_SETTING_ACTION,
        SPONSORS_LABEL,
        JSON.stringify({ setting: 'sponsors', from: sponsorsWords(old), to: sponsorsWords(next), events: [], reason: null }),
      )
    await db.batch([
      next
        ? db
            .prepare(
              `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
               ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
            )
            .bind(SPONSORS_KEY, JSON.stringify(next), authed.member.id)
        : db.prepare('DELETE FROM site_settings WHERE key = ?').bind(SPONSORS_KEY),
      log,
    ])
    clearSiteSettingsCache()
    // Pictures this save stops using are deleted, unless another sponsor still uses the same one. Best effort: a failed
    // delete leaves a stray file, never a broken sponsor.
    const kept = new Set((next?.sponsors ?? []).map((sp) => ownLogoKey(sp.logo)).filter((k): k is string => k !== null))
    for (const sp of old?.sponsors ?? []) {
      const key = ownLogoKey(sp.logo)
      if (!key || kept.has(key)) continue
      try {
        await env.CLUB_LOGOS.delete(key)
      } catch (err) {
        console.error('sponsors: a picture no longer used could not be deleted', err)
      }
      kept.add(key)
    }
  }

  return jsonResponse(await page(env.DB), 200, NO_STORE)
}
