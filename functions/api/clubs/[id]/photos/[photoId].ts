// functions/api/clubs/[id]/photos/[photoId].ts
//
// GET /api/clubs/:id/photos/:photoId: one of a club's photos (WS09 step 36),
// the JPEG the club's keepers uploaded. The address names the club's id and
// the upload's random id, the last part of its key in the CLUB_LOGOS bucket,
// never the row's number, so no photo's address can be guessed from
// another's. Only a photo of that club whose key the table holds is served,
// read from the bucket by the key the row holds; anything else answers 404.
//
// Each upload is a new address. While CLUB_PAGES_ON is unset only the
// keepers see the photos, so no cache keeps them (private, no-store). With it
// set the answer may be kept by any cache for a day and no longer, so a photo
// taken down for a person's sake leaves the shared caches within a day. It is
// always taken as the JPEG it says it is, never sniffed as another type.
//
// Answered while CLUB_PAGES_ON is set, when the club page shows the photos,
// or while CLUB_KEEPERS_ON and CLUB_PHOTOS_ON are both set, when the keepers'
// editor and its preview do; otherwise it answers 404 and reads nothing.
import type { Env } from '../../../../types'
import { errorResponse } from '../../../../utils/response'
import { CLUB_KEEPERS_ON, CLUB_PAGES_ON } from '../../../../utils/clubs/pages'
import { CLUB_PHOTOS_ON } from '../../../../utils/clubs/photoSwitch'
import { PHOTO_KEY_ID } from '../../../../../domain/clubs/photos'

const notFound = () => errorResponse('Not found', 404)

/** How long a shared cache may keep a photo once the club pages are public: a day. */
export const PUBLIC_PHOTO_CACHE = 'public, max-age=86400'

/** What a photo's answer says to caches while only the keepers see it. */
export const KEEPERS_PHOTO_CACHE = 'private, no-store'

export const onRequestGet: PagesFunction<Env> = async (context) => {
  // The constants are read here, at each call.
  const pagesOn = CLUB_PAGES_ON
  if (!pagesOn && !(CLUB_KEEPERS_ON && CLUB_PHOTOS_ON)) return notFound()
  const clubId = typeof context.params.id === 'string' ? context.params.id : ''
  const keyId = typeof context.params.photoId === 'string' ? context.params.photoId : ''
  if (!PHOTO_KEY_ID.test(keyId)) return notFound()

  // The row is found by the key the upload wrote, and the bucket asked only for the key the row holds.
  const row = await context.env.DB.prepare('SELECT r2_key FROM club_photos WHERE club_id = ? AND r2_key = ?')
    .bind(clubId, `photos/${clubId}/${keyId}.jpg`).first<{ r2_key: string }>()
  if (!row) return notFound()
  const object = await context.env.CLUB_LOGOS.get(row.r2_key)
  if (!object) return notFound()

  return new Response(object.body, {
    headers: {
      // Only JPEGs are stored (the upload reads their first bytes).
      'Content-Type': 'image/jpeg',
      'Cache-Control': pagesOn ? PUBLIC_PHOTO_CACHE : KEEPERS_PHOTO_CACHE,
      // Taken as the image it says it is, never sniffed as another type.
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
