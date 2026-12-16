// domain/contracts/clubPhotos.ts
// The contracts of a club's photos (WS09 step 36): GET, POST, PATCH and
// DELETE on /api/admin/clubs/[id]/photos, answered only while CLUB_KEEPERS_ON
// and CLUB_PHOTOS_ON are both set, and only to the people who keep the club.
// POST's body is the photo itself, a JPEG the browser has made at most 1600
// pixels wide, not JSON, so its caption comes in the query; PATCH and DELETE
// take JSON through parseBody. Every answer is the club's photos in their
// order after the change, photo 1 first, so the editor draws what is stored.
//
// The photo itself is served at /api/clubs/[id]/photos/[photoId], a JPEG and
// not JSON, so that address has no contract (test/unit/contract-coverage.test.ts
// leaves it out, with the reason).
//
// Request schemas pass unknown keys through, as every request contract here
// does; response schemas are strict.
import { z } from 'zod'
import { CLUB_PHOTOS_MAX } from '../clubs/photos'

/** A photo's id: the row's own number. */
const photoIdSchema = z.number().int().positive()

/** One of the club's photos, as the editor and the page read it: its id, its address on this site and its caption. */
export const clubPhotoSchema = z.strictObject({
  id: photoIdSchema,
  /** /api/clubs/{club id}/photos/{the upload's random id}: a new address for each upload, which cannot be guessed. */
  url: z.string().regex(/^\/api\/clubs\/[^/?#]+\/photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
  /** The photo's alt text, never empty. */
  caption: z.string().min(1),
})

/** Every answer: the club's photos in their order, photo 1 first, six at most. */
export const clubPhotosResponseSchema = z.strictObject({
  photos: z.array(clubPhotoSchema).max(CLUB_PHOTOS_MAX),
})

/** POST's query: the new photo's caption. Its words are checked by captionProblem (domain/clubs/photos.ts). */
export const clubPhotoUploadQuerySchema = z.looseObject({
  caption: z.string(),
})

/** PATCH: every one of the club's photos, in the order wanted, each with its caption as it should be. */
export const clubPhotosUpdateRequestSchema = z.looseObject({
  photos: z.array(z.looseObject({ id: photoIdSchema, caption: z.string() })).min(1).max(CLUB_PHOTOS_MAX),
})

/** DELETE: the photo to take down. */
export const clubPhotoRemoveRequestSchema = z.looseObject({
  id: photoIdSchema,
})

export type ClubPhoto = z.infer<typeof clubPhotoSchema>
export type ClubPhotosResponse = z.infer<typeof clubPhotosResponseSchema>
export type ClubPhotosUpdateRequest = z.infer<typeof clubPhotosUpdateRequestSchema>
export type ClubPhotoRemoveRequest = z.infer<typeof clubPhotoRemoveRequestSchema>
