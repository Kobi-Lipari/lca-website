// functions/api/admin/clubs/[id]/photos.ts
//
// A club's photos for the people who keep it (WS09 step 36): up to six, each
// with a caption, which is the photo's alt text and so required. Photo 1, the
// first in the club's order, is the club page's cover and its share picture.
//
//   GET     the club's photos in their order
//   POST    adds one photo: the body is the JPEG itself, which the editor has
//           made at most 1600 pixels wide, and the caption comes in the query
//           (?caption=); it joins the end of the order
//   PATCH   the club's photos in a new order, each with its caption, in one
//           batch: the body names every one of the club's photos, so a list
//           read before another keeper's change is refused in words
//   DELETE  takes one photo down, its row and its picture in the bucket
// Each answers the club's photos as they stand after it
// (domain/contracts/clubPhotos.ts).
//
// Who may: the GET reads as the admin club page does (requireClubView: the
// people requireClubRep admits, and an LCA Observer, who reads the editor
// shut); the three changes take requireClubRep alone: an LCA admin, the
// club's rep and the representative whose seat covers the club's region.
// Anyone else gets its 401 or 403.
//
// While CLUB_KEEPERS_ON and CLUB_PHOTOS_ON (functions/utils/clubs/pages.ts and
// photoSwitch.ts) are not both set, every method answers 403 in words before
// the sign-in is checked or anything is read.
//
// The upload's checks, in order, each before anything is stored: the
// caption, by the rule the editor checks it by (domain/clubs/photos.ts); a
// club that already shows six; a stated length over 2 MB, refused before a
// byte of the body is read; an empty body; a body over 2 MB; and a body whose
// first bytes are not a JPEG's (FF D8 FF). The picture goes into the
// CLUB_LOGOS bucket under photos/{club id}/{a new random id}.jpg, built only
// from the club's stored id and an id made here, never from anything the
// request sent, and then its row is written in one statement that adds it
// only while the club has fewer than six, so two uploads at once cannot make
// a seventh; a refused or failed row takes the picture out again, and a row
// refused because the club was deleted meanwhile answers 404, as for any
// club that is not there. Each upload has a new random id and so a new
// address, which cannot be guessed
// (functions/api/clubs/[id]/photos/[photoId].ts serves it). A caption is
// refused when nothing in it can be seen, invisible characters included; a
// photo already added is told so in words of its own. A DELETE whose row is
// gone but whose picture the bucket did not take out writes one log line,
// naming no club and no key, and answers as a success, since nothing serves
// a picture its row no longer names. A picture's bytes are never logged.
import { withoutCameraDetails } from '../../../../utils/imageBytes'
import type { Env } from '../../../../types'
import { isResponse, requireClubRep, requireClubView, type AuthedMember } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'
import { CLUB_KEEPERS_ON } from '../../../../utils/clubs/pages'
import { CLUB_PHOTOS_ON } from '../../../../utils/clubs/photoSwitch'
import { listClubPhotos, storedCaption } from '../../../../utils/clubs/photos'
import { CLUB_PHOTOS_MAX, CLUB_PHOTO_MAX_BYTES, CLUB_PHOTO_WORDS, captionProblem, opensAsJpeg } from '../../../../../domain/clubs/photos'
import {
  clubPhotoRemoveRequestSchema,
  clubPhotosUpdateRequestSchema,
  type ClubPhotosResponse,
} from '../../../../../domain/contracts/clubPhotos'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** The one log line for a photo taken down whose picture the bucket did not take out; it names no club and no key. */
export const PHOTO_FILE_LEFT_LOG = 'club photo delete: the picture could not be taken out of the bucket; the photo is taken down'

type Context = Parameters<PagesFunction<Env>>[0]

/** The club whose photos are asked for, and who asks; or the answer to give instead. */
async function keptClub(context: Context, read: boolean): Promise<{ clubId: string; member: AuthedMember['member'] } | Response> {
  // Both constants are read here, at each call.
  if (!CLUB_KEEPERS_ON || !CLUB_PHOTOS_ON) return errorResponse(CLUB_PHOTO_WORDS.closed, 403)
  const asked = typeof context.params.id === 'string' ? context.params.id : ''
  const authed = read
    ? await requireClubView(context.request, context.env, asked)
    : await requireClubRep(context.request, context.env, asked)
  if (isResponse(authed)) return authed
  const club = await context.env.DB.prepare('SELECT id FROM clubs WHERE id = ?').bind(asked).first<{ id: string }>()
  if (!club) return errorResponse('Club not found', 404)
  return { clubId: club.id, member: authed.member }
}

/** The answer every method gives: the club's photos as they stand now. */
async function photosOf(db: D1Database, clubId: string): Promise<Response> {
  const answer: ClubPhotosResponse = { photos: await listClubPhotos(db, clubId) }
  return jsonResponse(answer)
}

/** How many photos the club shows now. */
async function countOf(db: D1Database, clubId: string): Promise<number> {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM club_photos WHERE club_id = ?').bind(clubId).first<{ n: number }>()
  return row?.n ?? 0
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const kept = await keptClub(context, true)
  if (isResponse(kept)) return kept
  return photosOf(context.env.DB, kept.clubId)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const kept = await keptClub(context, false)
  if (isResponse(kept)) return kept
  const { clubId, member } = kept
  const db = context.env.DB

  const caption = new URL(context.request.url).searchParams.get('caption')
  const problem = captionProblem(caption)
  if (problem) return errorResponse(problem, 400)
  if ((await countOf(db, clubId)) >= CLUB_PHOTOS_MAX) return errorResponse(CLUB_PHOTO_WORDS.full, 409)

  // A stated length over the cap is refused before a byte of the body is read.
  const stated = Number(context.request.headers.get('content-length'))
  if (Number.isFinite(stated) && stated > CLUB_PHOTO_MAX_BYTES) return errorResponse(CLUB_PHOTO_WORDS.tooLarge, 413)
  const body = await context.request.arrayBuffer()
  if (body.byteLength === 0) return errorResponse(CLUB_PHOTO_WORDS.empty, 400)
  if (body.byteLength > CLUB_PHOTO_MAX_BYTES) return errorResponse(CLUB_PHOTO_WORDS.tooLarge, 413)
  if (!opensAsJpeg(new Uint8Array(body, 0, Math.min(3, body.byteLength)))) return errorResponse(CLUB_PHOTO_WORDS.notJpeg, 400)

  // The key is the club's stored id and an id made here, never the request's words.
  const key = `photos/${clubId}/${crypto.randomUUID()}.jpg`
  await context.env.CLUB_LOGOS.put(key, withoutCameraDetails(body), { httpMetadata: { contentType: 'image/jpeg' } })

  // Added only while the club has fewer than six, in the one statement, at the end of the order.
  let added: { id: number } | null
  try {
    added = await db.prepare(
      `INSERT INTO club_photos (club_id, r2_key, caption, sort, added_by)
       SELECT ?1, ?2, ?3, COALESCE((SELECT MAX(sort) + 1 FROM club_photos WHERE club_id = ?1), 0), ?4
        WHERE (SELECT COUNT(*) FROM club_photos WHERE club_id = ?1) < ?5
       RETURNING id`,
    ).bind(clubId, key, storedCaption(caption ?? ''), member.id, CLUB_PHOTOS_MAX).first<{ id: number }>()
  } catch (err) {
    await context.env.CLUB_LOGOS.delete(key)
    // The club was deleted after it was read: answered as any club that is not there.
    const still = await db.prepare('SELECT id FROM clubs WHERE id = ?').bind(clubId).first()
    if (!still) return errorResponse('Club not found', 404)
    throw err
  }
  if (!added) {
    await context.env.CLUB_LOGOS.delete(key)
    return errorResponse(CLUB_PHOTO_WORDS.full, 409)
  }
  return photosOf(db, clubId)
}

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const kept = await keptClub(context, false)
  if (isResponse(kept)) return kept
  const { clubId } = kept
  const db = context.env.DB

  const parsed = await parseBody(context.request, clubPhotosUpdateRequestSchema)
  if (isResponse(parsed)) return parsed
  for (const photo of parsed.photos) {
    const problem = captionProblem(photo.caption, { added: true })
    if (problem) return errorResponse(problem, 400)
  }

  // The body must name every one of the club's photos, once each, or it was read before another change.
  const { results } = await db.prepare('SELECT id FROM club_photos WHERE club_id = ?').bind(clubId).all<{ id: number }>()
  const stored = new Set((results ?? []).map((row) => row.id))
  const sent = new Set(parsed.photos.map((photo) => photo.id))
  if (sent.size !== parsed.photos.length || sent.size !== stored.size || [...sent].some((id) => !stored.has(id))) {
    return errorResponse(CLUB_PHOTO_WORDS.changed, 409)
  }

  await db.batch(parsed.photos.map((photo, sort) =>
    db.prepare('UPDATE club_photos SET sort = ?, caption = ? WHERE id = ? AND club_id = ?').bind(sort, storedCaption(photo.caption), photo.id, clubId)))
  return photosOf(db, clubId)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const kept = await keptClub(context, false)
  if (isResponse(kept)) return kept
  const { clubId } = kept
  const db = context.env.DB

  const parsed = await parseBody(context.request, clubPhotoRemoveRequestSchema)
  if (isResponse(parsed)) return parsed
  const gone = await db.prepare('DELETE FROM club_photos WHERE id = ? AND club_id = ? RETURNING r2_key')
    .bind(parsed.id, clubId).first<{ r2_key: string }>()
  if (!gone) return errorResponse(CLUB_PHOTO_WORDS.notFound, 404)
  try {
    await context.env.CLUB_LOGOS.delete(gone.r2_key)
  } catch {
    console.warn(PHOTO_FILE_LEFT_LOG)
  }
  return photosOf(db, clubId)
}
