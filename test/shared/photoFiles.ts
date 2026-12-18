// test/shared/photoFiles.ts
//
// Made-up photo files for the Site photos tests: just enough of a JPEG or a WebP for its header to say what it is and how
// big, with the camera and place segments a phone writes in front of the picture, so the tests can see them taken out.
// Nothing here is a real picture.
const bytes = (...parts: Array<number[] | Uint8Array>) => Uint8Array.from(parts.flatMap((p) => [...p]))
const be16 = (n: number) => [(n >>> 8) & 255, n & 255]
const le16 = (n: number) => [n & 255, (n >>> 8) & 255]
const le24 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255]
const le32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]
const text = (s: string) => [...s].map((c) => c.charCodeAt(0))

/** The place marker the tests look for in the bytes: it stands for a GPS position. */
export const PLACE_WORDS = 'GPSLatitude=30.45 GPSLongitude=-91.18'

export function padded(file: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(Math.max(size, file.length))
  out.set(file)
  return out
}

/** A JPEG: JFIF, then (with `meta`) an EXIF segment holding a position, an XMP-like segment and a comment, then the frame header, a scan and the end. */
export function fakeJpeg(width: number, height: number, meta = true): Uint8Array {
  const exif = text(`Exif\0\0${PLACE_WORDS}`)
  const comment = text('camera owner note')
  return bytes(
    [0xff, 0xd8],
    [0xff, 0xe0, 0x00, 0x10], text('JFIF'), [0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
    meta ? [[0xff, 0xe1], be16(exif.length + 2), exif] .flat() : [],
    meta ? [[0xff, 0xed], be16(9), text('IPTCxxx')].flat() : [],
    meta ? [[0xff, 0xfe], be16(comment.length + 2), comment].flat() : [],
    [0xff, 0xc0, 0x00, 0x11, 8], be16(height), be16(width), [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1],
    [0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    [0xff, 0xd9],
  )
}

/** A lossy WebP with, when `meta`, the extended header that names EXIF and XMP and the two chunks themselves. */
export function fakeWebp(width: number, height: number, meta = true): Uint8Array {
  const vp8 = bytes(text('VP8 '), le32(10), [0, 0, 0], [0x9d, 0x01, 0x2a], le16(width), le16(height))
  if (!meta) return bytes(text('RIFF'), le32(4 + vp8.length), text('WEBP'), vp8)
  const vp8x = bytes(text('VP8X'), le32(10), [0x08 | 0x04, 0, 0, 0], le24(width - 1), le24(height - 1))
  const exif = text(PLACE_WORDS)
  const exifChunk = bytes(text('EXIF'), le32(exif.length), exif, exif.length & 1 ? [0] : [])
  const xmp = text('<x:xmpmeta/>')
  const xmpChunk = bytes(text('XMP '), le32(xmp.length), xmp, xmp.length & 1 ? [0] : [])
  const body = bytes(text('WEBP'), vp8x, vp8, exifChunk, xmpChunk)
  return bytes(text('RIFF'), le32(body.length), body)
}

export const fakePng = (width: number, height: number) =>
  bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0, 0, 0, 13], text('IHDR'), [0, 0, 0, width & 255], [0, 0, 0, height & 255], [8, 6, 0, 0, 0], [0, 0, 0, 0])
export const fakeSvg = () => new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200"/></svg>')

export const contains = (haystack: Uint8Array, words: string): boolean => new TextDecoder('latin1').decode(haystack).includes(words)
