// domain/settings/sponsorLogo.ts
//
// The picture an admin can upload for a sponsor's logo (Admin, Site settings, Sponsors): what is accepted and how a
// file is told apart. Pure, and shared by the upload route, the serving route and the admin form, so a file the form lets
// through is one the server lets through. The type is read from the file's own first bytes, never from its name or its
// Content-Type header, so an SVG, a renamed text file or a picture of another kind is refused whatever it is called.
//
// Accepted: PNG, JPEG and WebP, up to 2 MB, from 200 to 600 pixels wide. The admin form shrinks a wider picture to 600
// before sending it (keeping its shape, and the transparency of a PNG or WebP); the server refuses what is still wider.

export const LOGO_MAX_BYTES = 2 * 1024 * 1024
export const LOGO_MIN_WIDTH = 200
export const LOGO_MAX_WIDTH = 600

export type LogoType = 'png' | 'jpeg' | 'webp'

/** The file ending each type is stored under, and the type the browser is told. */
export const LOGO_EXTENSIONS: Record<LogoType, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' }
export const LOGO_CONTENT_TYPES: Record<LogoType, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' }

/** The site's own address for a stored logo: /api/sponsor-logos/<32 hex letters or digits>.<png, jpg or webp>. */
export const OWN_LOGO_PATH = /^\/api\/sponsor-logos\/([0-9a-f]{32})\.(png|jpg|webp)$/

/** The R2 key a stored logo's address stands for, or null when the address is not one of the site's own. */
export function ownLogoKey(logo: string): string | null {
  const m = OWN_LOGO_PATH.exec(logo)
  return m ? `sponsors/${m[1]}.${m[2]}` : null
}

/** The words for each way a picture is refused, for the form and for the server's answers. */
export const LOGO_WORDS = {
  empty: 'That file is empty. Choose a picture.',
  type: 'Choose a PNG, JPEG or WebP picture. Other kinds of file, including SVG, are not accepted.',
  big: 'That picture is over 2 MB. Choose a smaller one.',
  wide: `That picture is wider than ${LOGO_MAX_WIDTH} pixels. Make it smaller and try again.`,
  broken: 'That picture could not be read. Choose another one.',
  small: (width: number) => `That picture is only ${width} pixels wide. Choose one at least ${LOGO_MIN_WIDTH} pixels wide.`,
  tooMany: 'Too many pictures from here. Try again in an hour.',
} as const

export interface LogoInfo {
  type: LogoType
  width: number
  height: number
}

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1]
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8)
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))

function png(b: Uint8Array): LogoInfo | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (b.length < 33 || !sig.every((v, i) => b[i] === v) || ascii(b, 12, 4) !== 'IHDR') return null
  return { type: 'png', width: u32be(b, 16), height: u32be(b, 20) }
}

function jpeg(b: Uint8Array): LogoInfo | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i += 1; continue }
    const marker = b[i + 1]
    if (marker === 0xff) { i += 1; continue }
    // Markers with no length: padding, restarts, the start and the end of the picture.
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) { i += 2; continue }
    const length = u16be(b, i + 2)
    // The start-of-frame markers hold the size: C0 to CF except C4 (tables), C8 (reserved) and CC (arithmetic tables).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { type: 'jpeg', height: u16be(b, i + 5), width: u16be(b, i + 7) }
    }
    if (length < 2) return null
    i += 2 + length
  }
  return null
}

function webp(b: Uint8Array): LogoInfo | null {
  if (b.length < 21 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return null
  const chunk = ascii(b, 12, 4)
  if (chunk === 'VP8 ') {
    if (b.length < 30 || b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null
    return { type: 'webp', width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff }
  }
  if (chunk === 'VP8L') {
    if (b.length < 25 || b[20] !== 0x2f) return null
    const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0
    return { type: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
  }
  if (chunk === 'VP8X' && b.length >= 30) return { type: 'webp', width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 }
  return null
}

/** What a file is, read from its bytes: its type and size in pixels, or null when it is not a PNG, JPEG or WebP. */
export function sniffLogo(bytes: Uint8Array): LogoInfo | null {
  const found = png(bytes) ?? jpeg(bytes) ?? webp(bytes)
  return found && found.width > 0 && found.height > 0 ? found : null
}

/** Why a file is refused, in words, or null when it may be stored. Size in bytes, then the picture itself. */
export function logoProblem(bytes: Uint8Array): string | null {
  if (bytes.byteLength === 0) return LOGO_WORDS.empty
  if (bytes.byteLength > LOGO_MAX_BYTES) return LOGO_WORDS.big
  const info = sniffLogo(bytes)
  if (!info) return LOGO_WORDS.type
  if (info.width < LOGO_MIN_WIDTH) return LOGO_WORDS.small(info.width)
  if (info.width > LOGO_MAX_WIDTH) return LOGO_WORDS.wide
  return null
}
