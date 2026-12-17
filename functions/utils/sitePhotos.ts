// functions/utils/sitePhotos.ts
//
// The rows of Site photos (sitePhotos; the rules are in domain/settings/sitePhotos.ts): one row of site_settings for each
// place, under "photos.<slot>", its value the photos and the order as JSON. Read for the public answer, the home page's
// preload and the admin page, written by the admin route with its log row. Nothing here runs while SITE_PHOTOS_ON
// (./siteSettingsSwitch) is unset.
import { SITE_PHOTO_SLOTS, SLOT_IDS, parseSlot, photosKey, publicSlot, type PublicSlot, type SlotId, type SlotValue } from '../../domain/settings/sitePhotos'

export interface StoredSlot {
  value: SlotValue
  changedAt: string
  changedById: string | null
}

/** One place's saved value, or null when none is saved or the row holds something this setting cannot. */
export async function readSlot(db: D1Database, slot: SlotId): Promise<StoredSlot | null> {
  const row = await db
    .prepare('SELECT value, updated_by, updated_at FROM site_settings WHERE key = ?')
    .bind(photosKey(slot))
    .first<{ value: string; updated_by: string | null; updated_at: string }>()
  if (!row) return null
  const value = parseSlot(slot, row.value)
  return value ? { value, changedAt: row.updated_at, changedById: row.updated_by } : null
}

/** Every place's saved value. */
export async function readAllSlots(db: D1Database): Promise<Record<SlotId, StoredSlot | null>> {
  const entries = await Promise.all(SLOT_IDS.map(async (id) => [id, await readSlot(db, id)] as const))
  return Object.fromEntries(entries) as Record<SlotId, StoredSlot | null>
}

/** What a page may read: each place with a photo, and null for a place left to its built-in picture. */
export async function readPublic(db: D1Database): Promise<Record<string, PublicSlot | null>> {
  const all = await readAllSlots(db)
  return Object.fromEntries(SLOT_IDS.map((id) => [id, publicSlot(all[id]?.value ?? null)]))
}

export { SITE_PHOTO_SLOTS }
