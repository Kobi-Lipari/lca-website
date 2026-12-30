// functions/api/admin/site-photos.ts
//
// GET /api/admin/site-photos  every place, what it holds now, who last changed it and when
// PUT /api/admin/site-photos  { slot, value }  one place saved whole, or value null to put its built-in picture back;
//                             the answer is the page again
//
// Admin's Site photos page (sitePhotos). An LCA admin, the holder of the President seat or the holder of the Media manager
// seat, the seats with the second sign-in step only while the authenticator switch is on (requireSitePhotosManager). Both answer 404 while SITE_SETTINGS_ON or
// SITE_PHOTOS_ON is unset, before anything else.
//
// A value is refused with 400 unless every photo has a description, both boxes (the right to use it, and, for a photo that
// shows people, their agreement) and a measured cover, there are no more than the place holds, and each photo's sizes are
// in the bucket (a photo not uploaded in full is refused in words). A save with nothing changed writes nothing. Any other
// is written with its log row in one batch (the admin log's 'site_setting_set', with who, when and the change in words,
// never a photo's description or permission note), so a change is never kept without its log row. Files a save stops
// using are deleted after the row is written; a failed delete leaves a stray file and never a broken page.
import type { Env } from '../../types'
import { adminSitePhotosRequestSchema, type AdminSitePhotos } from '../../../domain/contracts/sitePhotos'
import {
  PHOTO_WORDS, SITE_PHOTOS_LABEL, SITE_PHOTOS_SETTING, SITE_PHOTO_SLOTS, SLOT_IDS, changeWords, cleanSlot, isSlotId, keysOf, photosKey, slotWords, type SlotValue,
} from '../../../domain/settings/sitePhotos'
import { auditId } from '../../utils/admin/auditId'
import { isResponse, requireSitePhotosManager } from '../../utils/auth'
import { limit } from '../../utils/rateLimit'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { readAllSlots, readSlot } from '../../utils/sitePhotos'
import { SITE_PHOTOS_ON, SITE_SETTINGS_ON } from '../../utils/siteSettingsSwitch'
import { SITE_SETTING_ACTION } from './site-settings'

/** How many saves one member may make in an hour. */
export const SAVES_PER_HOUR = 60

const NO_STORE = { 'Cache-Control': 'no-store' }

async function page(db: D1Database): Promise<AdminSitePhotos> {
  const all = await readAllSlots(db)
  const slots = []
  for (const id of SLOT_IDS) {
    const stored = all[id]
    let by: string | null = null
    if (stored) {
      if (stored.changedById) {
        const row = await db.prepare('SELECT full_name FROM members WHERE id = ?').bind(stored.changedById).first<{ full_name: string | null }>()
        by = row ? (row.full_name?.trim() || 'An admin') : 'A deleted account'
      } else {
        by = 'A deleted account'
      }
    }
    const s = SITE_PHOTO_SLOTS[id]
    slots.push({
      id, name: s.name, where: s.where, decorative: s.decorative, maxPhotos: s.maxPhotos, minWidth: s.minWidth, recommended: s.recommended,
      wide: { ...s.wide }, phone: { ...s.phone },
      value: stored?.value ?? null, changedAt: stored?.changedAt ?? null, changedBy: by,
    })
  }
  return { slots }
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SITE_PHOTOS_ON) return errorResponse('Not found', 404)
  const authed = await requireSitePhotosManager(context.request, context.env)
  if (isResponse(authed)) return authed
  return jsonResponse(await page(context.env.DB), 200, NO_STORE)
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SITE_PHOTOS_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireSitePhotosManager(context.request, env)
  if (isResponse(authed)) return authed
  const counted = await limit(env, context.request, 'admin/site-photos', { perHour: SAVES_PER_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? PHOTO_WORDS.tooMany : counted.error, counted.status)

  const body = await parseBody(context.request, adminSitePhotosRequestSchema)
  if (body instanceof Response) return body
  if (!isSlotId(body.slot)) return errorResponse(PHOTO_WORDS.slot, 400)
  const slot = body.slot

  let next: SlotValue | null = null
  if (body.value !== null) {
    const clean = cleanSlot(slot, body.value)
    if ('error' in clean) return errorResponse(clean.error, 400)
    next = clean.value.photos.length > 0 ? clean.value : null
  }

  const old = (await readSlot(env.DB, slot))?.value ?? null
  // A photo new to this place must have every size it names in the bucket already.
  const had = new Set(keysOf(old))
  for (const key of keysOf(next)) {
    if (had.has(key)) continue
    if (!(await env.CLUB_LOGOS.head(key))) return errorResponse(PHOTO_WORDS.missing, 400)
  }

  if (JSON.stringify(old) !== JSON.stringify(next)) {
    const db = env.DB
    const log = db
      .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, detail) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(
        auditId(), authed.member.id, authed.member.email, SITE_SETTING_ACTION, SITE_PHOTOS_LABEL,
        JSON.stringify({ setting: SITE_PHOTOS_SETTING, from: slotWords(slot, old), to: slotWords(slot, next), changes: changeWords(slot, old, next), events: [], reason: null }),
      )
    await db.batch([
      next
        ? db
            .prepare(
              `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
               ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
            )
            .bind(photosKey(slot), JSON.stringify(next), authed.member.id)
        : db.prepare('DELETE FROM site_settings WHERE key = ?').bind(photosKey(slot)),
      log,
    ])
    // Files this save stops using are deleted, unless a saved place still names one. Best effort.
    const kept = new Set(keysOf(next))
    for (const other of SLOT_IDS) if (other !== slot) for (const key of keysOf((await readSlot(env.DB, other))?.value ?? null)) kept.add(key)
    for (const key of keysOf(old)) {
      if (kept.has(key)) continue
      try {
        await env.CLUB_LOGOS.delete(key)
      } catch (err) {
        console.error('site photos: a file no longer used could not be deleted', err)
      }
    }
  }
  return jsonResponse(await page(env.DB), 200, NO_STORE)
}
