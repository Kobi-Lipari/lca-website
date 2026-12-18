// functions/utils/sitePhotoHead.ts
//
// What the page function for `/` writes into the head when a site photo is chosen for the home page's top (sitePhotos): a
// preload for the chosen photo's files, with the same `sizes` the page draws it with, and a small JSON note naming the photo,
// which src/lib/sitePhotos.ts reads on the first draw so the photo is there at once and the browser has fetched the very
// files the page will use. Nothing here reads a switch; the caller does.
import { escapeHtmlAttribute } from '../../domain/format/html'
import { CONTENT_TYPES, photoFallback, photoSrcSet, pickPhoto, type PublicPhoto, type PublicSlot } from '../../domain/settings/sitePhotos'

/** The id of the JSON note: the same text as SITE_PHOTO_NOTE_ID in src/lib/sitePhotos.ts, which a test holds equal. */
export const NOTE_ID = 'site-photos-note'

/** The `sizes` the home page's top draws its photo with: it fills the window. */
export const HOME_TOP_SIZES = '100vw'

/** The photo a page shows: the first of the list, or a random one when the place says so. */
export function choosePhoto(slot: PublicSlot | null, random: () => number = Math.random): PublicPhoto | null {
  return slot ? pickPhoto(slot.photos, slot.randomOrder, random) : null
}

/** The head's preload for the photo: its sizes by width, fetched ahead of everything else. */
export function photoPreloadTag(photo: PublicPhoto, sizes: string = HOME_TOP_SIZES): string {
  return `<link rel="preload" as="image" type="${CONTENT_TYPES[photo.type]}" href="${escapeHtmlAttribute(photoFallback(photo))}" imagesrcset="${escapeHtmlAttribute(photoSrcSet(photo))}" imagesizes="${escapeHtmlAttribute(sizes)}" fetchpriority="high" />`
}

/** The note: JSON a browser does not run, with every character that could close or confuse the tag written as an escape. */
export function photoNote(slot: string, photo: PublicPhoto): string {
  const json = JSON.stringify({ [slot]: photo })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return `<script type="application/json" id="${NOTE_ID}">${json}</script>`
}
