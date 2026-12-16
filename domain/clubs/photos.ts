// domain/clubs/photos.ts
//
// A club's photos (WS09 step 36): how many a club may show, how large one may
// be, how long its caption may be, the address a photo is served at, and the
// words the upload says when it refuses one. The upload and its answers
// (functions/api/admin/clubs/[id]/photos.ts), the page's answer
// (functions/utils/clubs/pageAnswer.ts) and the club editor
// (src/areas/clubs/components/EditorPhotos.tsx) all read them here, so the
// editor checks a caption by the server's own rule and says the server's own
// words.
//
// A photo's caption is its alt text: what a person who cannot see the photo
// hears. So it is required, and the editor asks for it beside each photo.
// Photo 1, the first in the club's order, is the club page's cover and its
// share picture, cropped at its centre to each; no crop is chosen.
//
// Plain code with no zod and nothing imported, so the site's bundle can
// carry it.

/** The most photos a club shows. */
export const CLUB_PHOTOS_MAX = 6

/** The largest photo the upload takes: 2 MB, the logo's own cap, after the browser has made it smaller. */
export const CLUB_PHOTO_MAX_BYTES = 2 * 1024 * 1024

/** The widest a photo is made in the browser before it is sent, in pixels. */
export const CLUB_PHOTO_MAX_WIDTH = 1600

/** The longest a caption may be, in characters. */
export const CLUB_PHOTO_CAPTION_MAX = 200

/** The random id the server makes for each upload: the last part of its key and of its address, so no address can be guessed. */
export const PHOTO_KEY_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The upload's random id from its key in the bucket (photos/{club id}/{random id}.jpg), or null for a key of any other form. */
export function photoKeyId(r2Key: string): string | null {
  const id = /^photos\/[^/]+\/([^/]+)\.jpg$/.exec(r2Key)?.[1] ?? null
  return id && PHOTO_KEY_ID.test(id) ? id : null
}

/** The address a photo is served at on this site, by its upload's random id: a new address for each upload. */
export function clubPhotoPath(clubId: string, keyId: string): string {
  return `/api/clubs/${encodeURIComponent(clubId)}/photos/${keyId}`
}

/** True when the bytes open as a JPEG's do: FF D8 FF. */
export function opensAsJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

/** The words of each refusal, the same in the server's answer and the editor's status. */
export const CLUB_PHOTO_WORDS = {
  /** 403 while the photos are not switched on. */
  closed: 'Club photos cannot be added yet.',
  /** 400: a new photo with no caption, or a caption of spaces or invisible characters alone. */
  noCaption: 'Describe the photo before adding it. The description is what people who can\'t see the photo hear.',
  /** 400: a photo already added whose description is emptied. */
  noDescription: 'Describe the photo. The description is what people who can\'t see the photo hear.',
  /** 400: a caption over CLUB_PHOTO_CAPTION_MAX characters. */
  longCaption: `Keep the description to ${CLUB_PHOTO_CAPTION_MAX} characters or fewer.`,
  /** 409: a seventh photo. */
  full: `A club can show ${CLUB_PHOTOS_MAX} photos. Remove one before adding another.`,
  /** 400: a file whose first bytes are not a JPEG's. */
  notJpeg: 'The photo must be a JPEG picture. Choose a photo.',
  /** 400: an empty file. */
  empty: 'That file is empty. Choose a photo.',
  /** 413: a file over CLUB_PHOTO_MAX_BYTES, by its stated length or its bytes. */
  tooLarge: 'That photo is larger than 2 MB. Choose a smaller one.',
  /** 404: a photo that is not the club's. */
  notFound: 'Photo not found',
  /** 409: an order or captions sent for photos that have changed since the editor read them. */
  changed: 'The club\'s photos changed after you opened this page. Reload the page to see the latest photos.',
} as const

/** Spaces, and the characters that take no room on the screen (zero-width spaces and joiners, soft hyphens, marks of direction). */
const UNSEEN = /[\s\p{Cf}\p{Z}\u115F\u1160\u3164\uFFA0\u2800]/gu

/**
 * What is wrong with a caption, in the words above, or null when it will do:
 * it must hold something a person can see once spaces and invisible
 * characters are taken off, and be no longer than CLUB_PHOTO_CAPTION_MAX
 * characters. A photo already added (`added`) is told to be described, a new
 * one to be described before it is added.
 */
export function captionProblem(caption: string | null | undefined, { added = false }: { added?: boolean } = {}): string | null {
  const words = (caption ?? '').trim()
  if (words.replace(UNSEEN, '') === '') return added ? CLUB_PHOTO_WORDS.noDescription : CLUB_PHOTO_WORDS.noCaption
  if ([...words].length > CLUB_PHOTO_CAPTION_MAX) return CLUB_PHOTO_WORDS.longCaption
  return null
}
