// functions/utils/admin/officerPhoto.ts
//
// The one way a Board page photo is checked, stored and taken down, shared by
// an LCA admin's upload (functions/api/admin/officer-photo.ts) and a seat
// holder's own (functions/api/board/my-seats.ts, decision 19), so the two can
// never drift apart: the same type and size checks, the same key in the
// CLUB_LOGOS bucket, and the same column it is recorded in. Each handler
// says the problem in its own words. The picture's bytes are never logged.
// holdsListedSeat, at the end, is who may put up their own.
import { pictureTypeOf, withoutCameraDetails } from '../imageBytes'
import type { Env } from '../../types'

/** The largest photo either upload takes: 2 MB, after the browser has cut it square. */
export const OFFICER_PHOTO_MAX_BYTES = 2 * 1024 * 1024

/** Whose photo it is: a member who holds a seat (it follows them to another seat), or a seat with no member linked. */
export type OfficerPhotoKind = 'member' | 'seat'

/** What is wrong with an upload: not an image, nothing in it, or over OFFICER_PHOTO_MAX_BYTES. */
export type OfficerPhotoProblem = 'not_image' | 'empty' | 'too_large'

/** The status each problem answers with, the same for both uploads. */
export const OFFICER_PHOTO_PROBLEM_STATUS: Record<OfficerPhotoProblem, number> = {
  not_image: 400,
  empty: 400,
  too_large: 413,
}

/** The upload's bytes, or what is wrong with it: an image content type, not empty, no larger than 2 MB, and a picture by its first bytes. */
export async function readOfficerPhoto(request: Request): Promise<{ body: ArrayBuffer } | { problem: OfficerPhotoProblem }> {
  if (!(request.headers.get('content-type') ?? '').startsWith('image/')) return { problem: 'not_image' }
  const body = await request.arrayBuffer()
  if (body.byteLength === 0) return { problem: 'empty' }
  if (body.byteLength > OFFICER_PHOTO_MAX_BYTES) return { problem: 'too_large' }
  if (!pictureTypeOf(body)) return { problem: 'not_image' }
  return { body }
}

/**
 * Whether the body opens as a JPEG does (FF D8 FF). Read by a seat holder's
 * own upload alone, which takes nothing else; the LCA admin's upload also takes the other pictures readOfficerPhoto allows.
 */
export function looksLikeJpeg(body: ArrayBuffer): boolean {
  const head = new Uint8Array(body, 0, Math.min(3, body.byteLength))
  return head.length === 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
}

const tableOf = (kind: OfficerPhotoKind) => (kind === 'member' ? 'members' : 'board_members')

/**
 * Stores the photo under officers/<kind>-<id>.jpg and records its address on
 * the member or the seat. The address carries the upload time, so a new
 * upload is a new address and no cache shows the old photo. Answers it.
 */
export async function saveOfficerPhoto(env: Env, kind: OfficerPhotoKind, id: string, body: ArrayBuffer): Promise<string> {
  const key = `${kind}-${id}`
  await env.CLUB_LOGOS.put(`officers/${key}.jpg`, withoutCameraDetails(body), { httpMetadata: { contentType: pictureTypeOf(body) ?? 'image/jpeg' } })
  // A new URL per upload, so caches never show the old photo.
  const photoUrl = `/api/officer-photos/${key}?v=${Date.now()}`
  await env.DB.prepare(`UPDATE ${tableOf(kind)} SET photo_url = ? WHERE id = ?`).bind(photoUrl, id).run()
  return photoUrl
}

/** Takes the photo out of the bucket and clears its address on the member or the seat. */
export async function removeOfficerPhoto(env: Env, kind: OfficerPhotoKind, id: string): Promise<void> {
  await env.CLUB_LOGOS.delete(`officers/${kind}-${id}.jpg`)
  await env.DB.prepare(`UPDATE ${tableOf(kind)} SET photo_url = NULL WHERE id = ?`).bind(id).run()
}

/**
 * Whether the member holds a current term on an active seat the Board page
 * lists, the seats GET /api/board/seats shows: the one rule for who may put
 * up their own photo there (functions/api/board/my-seats.ts).
 */
export async function holdsListedSeat(db: D1Database, memberId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1
         FROM board_seat_assignments a
         JOIN board_members s ON s.id = a.seat_id
        WHERE a.member_id = ?
          AND a.ended_at IS NULL
          AND s.is_active = 1
          AND s.is_listed = 1
        LIMIT 1`,
    )
    .bind(memberId)
    .first()
  return !!row
}
