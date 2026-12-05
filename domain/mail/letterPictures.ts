// domain/mail/letterPictures.ts
//
// Pictures in a newsletter letter, the rules written once for the page, the
// server and the scheduled-jobs worker. Pure, with no import.
//
// - A picture is stored on the site's own storage and served from the
//   site's own address, LETTER_PICTURE_PATH and a name of 32 hex characters
//   and ".jpg", so every mail app loads it from the site and from nowhere
//   else (pictureSrc, pictureNameOf).
// - The page takes a JPEG, PNG or WebP file of at most
//   LETTER_PICTURE_FILE_MAX_BYTES, makes it a JPEG at most
//   LETTER_PICTURE_MAX_WIDTH pixels wide, and sends that; the server takes a
//   JPEG alone, of at most LETTER_PICTURE_MAX_BYTES, and reads its width and
//   height from the file itself (jpegSize) before it stores it.
// - Every picture has words for a person who cannot see it, its alt text,
//   in plain words (altProblem), and may have a caption (captionProblem).
// - In a letter a picture is written in one form, the cleaner's
//   (functions/utils/mail/letterClean.ts): <img src="..." width="N" alt="...">,
//   the alt text escaped as an attribute (escapeAttribute). The editor puts
//   it in a paragraph of its own, its caption, if any, after a line break in
//   italics: <p><img ...><br><em>Caption</em></p>.
// - letterPlainText writes a cleaned letter as plain text for the email's
//   plain part, each picture named by its alt text.

/** The path pictures are served from, on the site's own address. */
export const LETTER_PICTURE_PATH = '/api/letter-images/'

/** The most pixels wide a picture is stored at: the email is 600 wide at most. */
export const LETTER_PICTURE_MAX_WIDTH = 600

/** The most pixels tall a stored picture may be, so a picture never runs on for screens. */
export const LETTER_PICTURE_MAX_HEIGHT = 2400

/** The most bytes the server stores for one picture, once the page has made it a JPEG at most 600 wide. */
export const LETTER_PICTURE_MAX_BYTES = 1024 * 1024

/** The largest file the page takes from a person's device, before it shrinks it. */
export const LETTER_PICTURE_FILE_MAX_BYTES = 15 * 1024 * 1024

/** The kinds of file the page takes. */
export const LETTER_PICTURE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp']

/** The most characters of alt text and of a caption. */
export const ALT_MAX = 250
export const CAPTION_MAX = 300

/** The width the letter's column gives a picture in the email: 600 less the letter's two sides of 36 pixels. */
export const LETTER_COLUMN_WIDTH = 528

/** A stored picture's name: 32 lower-case hex characters and ".jpg". */
const NAME_FORM = /^[0-9a-f]{32}\.jpg$/

/** Whether a name is a stored picture's. */
export function isPictureName(name: string): boolean {
  return NAME_FORM.test(name)
}

/** The site's address with no trailing slash. */
const originOf = (site: string) => site.replace(/\/+$/, '')

/** A picture's address on the site. */
export function pictureSrc(site: string, name: string): string {
  return `${originOf(site)}${LETTER_PICTURE_PATH}${name}`
}

/** The stored picture's name an address names on the site given, or null for any other address, the site's own others among them. */
export function pictureNameOf(src: string, site: string): string | null {
  const prefix = `${originOf(site)}${LETTER_PICTURE_PATH}`
  if (!src.startsWith(prefix)) return null
  const name = src.slice(prefix.length)
  return isPictureName(name) ? name : null
}

/** A picture's width as the letter keeps it: a whole number from 1 to 600, in digits alone, with no leading zero. */
export function keptWidth(width: string | null): string | null {
  if (width === null || !/^[1-9][0-9]{0,2}$/.test(width)) return null
  return Number(width) <= LETTER_PICTURE_MAX_WIDTH ? width : null
}

/** Whether a character is a control character, or one of the marks that change the direction of the words. */
function hidden(code: number): boolean {
  return code < 0x20 || (code >= 0x7f && code <= 0x9f) || (code >= 0x200b && code <= 0x200f) || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069) || code === 0xfeff
}

/**
 * What is wrong with words given for a picture, or null: too long, an angle bracket, which a browser and the email write
 * in different ways, or a hidden character.
 */
function wordsProblem(text: string, max: number, name: string): string | null {
  if (text.length > max) return `Keep the ${name} to ${max} characters.`
  if (/[<>]/.test(text)) return `Write the ${name} without < or >.`
  for (let i = 0; i < text.length; i += 1) if (hidden(text.charCodeAt(i))) return `Write the ${name} on one line, with no hidden character.`
  return null
}

/**
 * What is wrong with a picture's alt text, or null when it can be kept: it is required, trimmed, holds at least one
 * letter or digit, is at most ALT_MAX characters, and holds no line break, tab or other hidden character.
 */
export function altProblem(alt: string): string | null {
  const text = alt.trim()
  if (!/[\p{L}\p{N}]/u.test(text)) return 'Describe the picture in a few words, for people who cannot see it.'
  return wordsProblem(text, ALT_MAX, 'description')
}

/** What is wrong with a caption, or null: it may be empty; otherwise as alt text, with CAPTION_MAX characters. */
export function captionProblem(caption: string): string | null {
  const text = caption.trim()
  if (text === '') return null
  return wordsProblem(text, CAPTION_MAX, 'caption')
}

/**
 * Plain words made safe for a quoted attribute, written as a browser writes an attribute's value, so the letter the
 * editor sends is the letter the cleaner keeps: the ampersand, the no-break space, the double quote mark and both angle
 * brackets as references, and every other character as it is.
 */
export function escapeAttribute(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/\u00a0/g, '&nbsp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }

/** The character references of HTML text or an attribute read in one pass: the named ones above and every numeric one. */
export function readReferences(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|(amp|lt|gt|quot|apos|nbsp));/g, (_whole, decimal, hex, named) => {
    if (named) return NAMED[named]
    const point = decimal !== undefined ? Number(decimal) : parseInt(hex, 16)
    const usable = point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
    return usable ? String.fromCodePoint(point) : '\ufffd'
  })
}

/**
 * A JPEG's width and height, read from its first start-of-frame segment, or null for bytes that are not a JPEG this
 * reads: they must open as a JPEG does (FF D8 FF) and reach a frame header before their end.
 */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null
  let at = 2
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null
    let marker = bytes[at + 1]
    // Fill bytes before a marker.
    while (marker === 0xff && at + 2 < bytes.length) {
      at += 1
      marker = bytes[at + 1]
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      at += 2
      continue
    }
    if (marker === 0xd9 || marker === 0xda) return null
    if (at + 4 > bytes.length) return null
    const length = (bytes[at + 2] << 8) | bytes[at + 3]
    if (length < 2) return null
    const frame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (frame) {
      if (at + 9 > bytes.length) return null
      const height = (bytes[at + 5] << 8) | bytes[at + 6]
      const width = (bytes[at + 7] << 8) | bytes[at + 8]
      return width > 0 && height > 0 ? { width, height } : null
    }
    at += 2 + length
  }
  return null
}

/** The width a picture is drawn at in the email: its own, but never wider than the letter's column. */
export function drawnWidth(width: number): number {
  return Math.min(width, LETTER_COLUMN_WIDTH)
}

/** One picture of a cleaned letter, as the cleaner writes it, with the line break after it when it has one. */
const PICTURE_TAG = /<img src="([^"]*)" width="([0-9]+)" alt="([^"]*)">(?:<br>)?/g

/** Whether a cleaned letter holds a picture. */
export function holdsPicture(html: string): boolean {
  return /<img src="/.test(html)
}

/** A picture as the plain part names it: its alt text, read from the attribute. */
export function pictureLine(altAttribute: string): string {
  return `[Picture: ${readReferences(altAttribute)}]`
}

/**
 * A cleaned letter, or a footer written with the same few tags, as plain text for an email's plain part: each heading,
 * paragraph and list item on its own lines, with a blank line between blocks; a line break a new line; a list item
 * started with "- "; a link's words, then its address in brackets when the words are not the address; a rule a line of
 * dashes; each picture named by its alt text, as [Picture: words]; every other tag gone and the references read.
 */
export function letterPlainText(html: string): string {
  const text = html
    .replace(PICTURE_TAG, (_tag, _src, _width, alt: string) => `\n${pictureLine(alt)}\n`)
    .replace(/<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (_whole, href: string, inside: string) => {
      const words = inside.replace(/<[^>]*>/g, '')
      const address = readReferences(href)
      return readReferences(words).trim() === address ? words : `${words} (${address})`
    })
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<hr[^>]*>/g, '\n----------\n')
    .replace(/<li[^>]*>/g, '\n- ')
    .replace(/<\/li>/g, '')
    .replace(/<\/(?:p|h2|h3|ul|ol|div|td|tr|table)>/g, '\n')
    .replace(/<(?:p|h2|h3|ul|ol|div|table|tr|td)(?: [^>]*)?>/g, '\n\n')
    .replace(/<[^>]*>/g, '')
  return readReferences(text)
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
