// domain/contracts/board.ts
// The contracts of a seat holder's own picture for the Board page (decision
// 19): POST and DELETE on /api/board/my-seats, answered only while
// BOARD_PHOTOS_SELF_ON is set in functions/utils/boardPhotos.ts. POST's body
// is the picture itself, a JPEG the browser has cut square, not JSON, so it
// has no request schema; each answer is the one an LCA admin's upload gives.
//
// Response schemas are strict, like the other contracts: a field the
// endpoint starts or stops sending fails its contract test until the schema
// says so.
import { z } from 'zod'

/**
 * POST /api/board/my-seats: the picture's new address. It carries the upload
 * time (?v=), so a new picture is a new address and shows on the Board page
 * at once.
 */
export const boardPhotoSavedResponseSchema = z.strictObject({
  photoUrl: z.string().regex(/^\/api\/officer-photos\/member-[A-Za-z0-9_-]+\?v=\d+$/),
})

/** DELETE /api/board/my-seats: the picture is taken down. */
export const boardPhotoRemovedResponseSchema = z.strictObject({
  success: z.literal(true),
})

export type BoardPhotoSavedResponse = z.infer<typeof boardPhotoSavedResponseSchema>
export type BoardPhotoRemovedResponse = z.infer<typeof boardPhotoRemovedResponseSchema>

/**
 * PUT /api/board/my-seats and PUT /api/admin/officer-photo: the bio to keep.
 * An empty string or null takes the bio down. The length limit is checked by
 * the handler (domain/members/boardBio.ts), so its words are the ones the
 * box shows.
 */
export const boardBioRequestSchema = z.looseObject({
  bio: z.string().nullable(),
})

/** The bio as kept: trimmed, or null for none. */
export const boardBioSavedResponseSchema = z.strictObject({
  bio: z.string().nullable(),
})

export type BoardBioRequest = z.infer<typeof boardBioRequestSchema>
export type BoardBioSavedResponse = z.infer<typeof boardBioSavedResponseSchema>
