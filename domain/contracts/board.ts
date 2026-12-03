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
