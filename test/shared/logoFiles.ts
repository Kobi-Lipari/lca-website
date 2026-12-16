// test/shared/logoFiles.ts
//
// Made-up picture files for the sponsor logo tests: just enough of each format for its header to say what it is and how
// big, which is all the checks in domain/settings/sponsorLogo.ts read. Nothing here is a real picture.
const bytes = (...parts: Array<number[] | Uint8Array>) => Uint8Array.from(parts.flatMap((p) => [...p]))
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const be16 = (n: number) => [(n >>> 8) & 255, n & 255]
const le16 = (n: number) => [n & 255, (n >>> 8) & 255]
const le24 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255]
const le32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]
const text = (s: string) => [...s].map((c) => c.charCodeAt(0))

/** Pads a file with zero bytes at its end to a size. */
export function padded(file: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(Math.max(size, file.length))
  out.set(file)
  return out
}

export const fakePng = (width: number, height: number) =>
  bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], be32(13), text('IHDR'), be32(width), be32(height), [8, 6, 0, 0, 0], be32(0), be32(0), text('IEND'), be32(0))

export const fakeJpeg = (width: number, height: number) =>
  bytes([0xff, 0xd8], [0xff, 0xe0, 0x00, 0x10], text('JFIF'), [0, 1, 1, 0, 0, 1, 0, 1, 0, 0], [0xff, 0xc0, 0x00, 0x11, 8], be16(height), be16(width), [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1], [0xff, 0xd9])

/** A lossy WebP ("VP8 "). */
export const fakeWebp = (width: number, height: number) =>
  bytes(text('RIFF'), le32(30), text('WEBP'), text('VP8 '), le32(10), [0, 0, 0], [0x9d, 0x01, 0x2a], le16(width), le16(height))

/** A lossless WebP ("VP8L"). */
export const fakeWebpLossless = (width: number, height: number) => {
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14)
  return bytes(text('RIFF'), le32(30), text('WEBP'), text('VP8L'), le32(5), [0x2f], le32(bits), [0])
}

/** An extended WebP ("VP8X"), the kind that can hold transparency. */
export const fakeWebpExtended = (width: number, height: number) =>
  bytes(text('RIFF'), le32(30), text('WEBP'), text('VP8X'), le32(10), [0x10, 0, 0, 0], le24(width - 1), le24(height - 1))

export const fakeSvg = () => new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200"/></svg>')
export const fakeGif = () => bytes(text('GIF89a'), le16(400), le16(200), [0, 0, 0])
export const notAPicture = () => new TextEncoder().encode('This is a text file that only claims to be a picture. '.repeat(20))
