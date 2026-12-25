// functions/utils/imageBytes.ts
//
// What kind of picture an upload is, read from its first bytes. The request's Content-Type is only what the sender says
// it is, so an upload that stores or forwards a picture reads it here too.

import { stripMetadata } from '../../domain/settings/sitePhotos'

export type PictureType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'

/** The type the bytes open as, or null for anything that is not a JPEG, PNG, WebP or GIF. */
export function pictureTypeOf(body: ArrayBuffer): PictureType | null {
  const head = new Uint8Array(body, 0, Math.min(12, body.byteLength))
  const at = (offset: number, bytes: number[]) => bytes.every((b, i) => head[offset + i] === b)
  const text = (offset: number, word: string) => at(offset, [...word].map((c) => c.charCodeAt(0)))
  if (at(0, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (text(0, 'RIFF') && text(8, 'WEBP')) return 'image/webp'
  if (text(0, 'GIF87a') || text(0, 'GIF89a')) return 'image/gif'
  return null
}

/**
 * The same picture with the camera's own details taken out: where it was taken (GPS), when, with what, and by whom.
 * A JPEG or a WebP whose structure can be walked comes back without them (stripMetadata, domain/settings/sitePhotos.ts,
 * which the site's own photographs already pass through); any other file comes back as it was. The site's pages
 * redraw a picture before sending it, which drops these details, but an upload made past the page kept them, and a
 * photograph of children at a club, published with the place it was taken, is what this is for.
 */
export function withoutCameraDetails(body: ArrayBuffer): ArrayBuffer {
  const type = pictureTypeOf(body)
  if (type !== 'image/jpeg' && type !== 'image/webp') return body
  let clean: Uint8Array | null
  try {
    clean = stripMetadata(new Uint8Array(body), type === 'image/jpeg' ? 'jpg' : 'webp')
  } catch {
    clean = null
  }
  if (!clean || pictureTypeOf(clean.buffer.slice(clean.byteOffset, clean.byteOffset + clean.byteLength) as ArrayBuffer) !== type) return body
  return clean.buffer.slice(clean.byteOffset, clean.byteOffset + clean.byteLength) as ArrayBuffer
}
