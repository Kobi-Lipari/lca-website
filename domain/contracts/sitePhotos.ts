// domain/contracts/sitePhotos.ts
// Site photos (sitePhotos): the admin page's read and save, the upload of one stored size, the removal of an unused upload, and
// the public answer. The rules and words are in domain/settings/sitePhotos.ts.
import { z } from 'zod'
import { ALT_MAX, NOTE_MAX, SCRIM_MAX, SCRIM_MIN } from '../settings/sitePhotos'

const photoType = z.enum(['webp', 'jpg'])
const widths = z.array(z.union([z.literal(640), z.literal(1024), z.literal(1600)])).min(1).max(3)

/** One photo as saved. The rules (a description, both boxes, people only with their agreement) are checked by cleanPhoto. */
export const sitePhotoSchema = z.strictObject({
  id: z.string().length(32),
  type: photoType,
  widths,
  width: z.number().int(),
  height: z.number().int(),
  alt: z.string().max(ALT_MAX * 4),
  focusX: z.number(),
  focusY: z.number(),
  peopleShown: z.boolean(),
  peopleAgreed: z.boolean(),
  rightsOk: z.boolean(),
  softening: z.enum(['none', 'light', 'medium']),
  permissionNote: z.string().max(NOTE_MAX * 4),
  scrim: z.number().min(SCRIM_MIN).max(SCRIM_MAX),
})

export const slotValueSchema = z.strictObject({
  randomOrder: z.boolean(),
  photos: z.array(sitePhotoSchema).max(20),
})

const frame = z.strictObject({ width: z.number().int(), height: z.number().int() })

/** One place on the admin page: what it is, and what it holds now (null: the built-in picture). */
export const adminSlotSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  where: z.string(),
  decorative: z.boolean(),
  maxPhotos: z.number().int(),
  minWidth: z.number().int(),
  recommended: z.string(),
  wide: frame,
  phone: frame,
  value: slotValueSchema.nullable(),
  changedAt: z.string().nullable(),
  changedBy: z.string().nullable(),
})

export const adminSitePhotosSchema = z.strictObject({ slots: z.array(adminSlotSchema) })

/** One change: a place's whole value, or null to put its built-in picture back. */
export const adminSitePhotosRequestSchema = z.strictObject({ slot: z.string(), value: slotValueSchema.nullable() })

export const sitePhotoUploadResponseSchema = z.strictObject({ id: z.string(), width: z.number().int(), type: photoType, path: z.string() })

export const sitePhotoRemoveRequestSchema = z.strictObject({ id: z.string() })
export const sitePhotoRemoveResponseSchema = z.strictObject({ deleted: z.boolean() })

export const publicPhotoSchema = z.strictObject({
  id: z.string(),
  type: photoType,
  widths,
  width: z.number().int(),
  height: z.number().int(),
  alt: z.string(),
  focusX: z.number(),
  focusY: z.number(),
  scrim: z.number(),
})

/** What a page may read: each place with a photo chosen, and null for a place left to its built-in picture. */
export const publicSitePhotosSchema = z.strictObject({
  slots: z.record(z.string(), z.strictObject({ randomOrder: z.boolean(), photos: z.array(publicPhotoSchema) }).nullable()),
})

export type AdminSitePhotos = z.infer<typeof adminSitePhotosSchema>
export type AdminSlot = z.infer<typeof adminSlotSchema>
export type PublicSitePhotos = z.infer<typeof publicSitePhotosSchema>
