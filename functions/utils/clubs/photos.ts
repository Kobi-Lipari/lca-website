// functions/utils/clubs/photos.ts
//
// A club's photos as the server reads them (WS09 step 36, migration 0077):
// the one list the keepers' endpoint (functions/api/admin/clubs/[id]/photos.ts)
// answers and the club page's answer (./pageAnswer.ts) carries, each photo by
// its id, its address on this site and its caption, in the club's order,
// photo 1 first. Who added a photo and its key in the bucket are never
// answered. Whether the photos are switched on is each caller's own question.
import { isMissingTableOrColumn } from './migrationLag'
import { CLUB_PHOTOS_MAX, clubPhotoPath, photoKeyId } from '../../../domain/clubs/photos'
import type { ClubPhoto } from '../../../domain/contracts/clubPhotos'

/** The one log line for a club's photos the club page's answer could not read; it names no club. */
export const CLUB_PHOTOS_UNREAD_LOG = 'club page: the club photos of migration 0077 could not be read; the page goes on without them'

/**
 * The club's photos in its order, photo 1 first, six at most, each addressed
 * by its upload's random id, never by the row's number, so no photo's address
 * can be guessed from another's. A row whose key is of no known form is left
 * out, as nothing could serve it.
 */
export async function listClubPhotos(db: D1Database, clubId: string): Promise<ClubPhoto[]> {
  const { results } = await db
    .prepare('SELECT id, r2_key, caption FROM club_photos WHERE club_id = ? ORDER BY sort, id LIMIT ?')
    .bind(clubId, CLUB_PHOTOS_MAX)
    .all<{ id: number; r2_key: string; caption: string }>()
  return (results ?? []).flatMap((row) => {
    const keyId = photoKeyId(row.r2_key)
    return keyId ? [{ id: row.id, url: clubPhotoPath(clubId, keyId), caption: row.caption }] : []
  })
}

/**
 * The same list for the club page's answer, which may be read before the
 * migration run that adds the table has finished: a missing table gives no
 * photos and one log line, and any other failure is not caught.
 */
export async function pagePhotos(db: D1Database, clubId: string): Promise<ClubPhoto[]> {
  try {
    return await listClubPhotos(db, clubId)
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(CLUB_PHOTOS_UNREAD_LOG)
    return []
  }
}

/** A caption as it is stored: trimmed, with every run of spaces and line breaks made one space, since it is read as one line of alt text. */
export function storedCaption(caption: string): string {
  return caption.trim().replace(/\s+/g, ' ')
}
