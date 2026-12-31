// functions/utils/mail/archiveLinks.ts
//
// A whole message file (.eml) without its one-time sign-in links (domain/mail/signInLinks.ts), for the file the archive
// Worker stores and the file the Mail archive page downloads. Each text part, plain or HTML, a message inside the message,
// and a text or HTML file attached to it is decoded, the links are taken out, and it is put back; every other part, and a
// message with no such link, is left byte for byte as it was.
//
// What comes out is then read again with the parser the page uses. If a link can still be found in it, the answer is null,
// and the caller sends nothing.
import PostalMime from 'postal-mime'
import { cutSignInLinks, hasSignInLink } from '../../../domain/mail/signInLinks'

/** The deepest nesting of parts that is walked. No real message comes near it, and one that does is not sent. */
const DEEPEST = 12
class TooDeep extends Error {}

// The file is worked on as a string of one character for each byte, so no part's character set is touched: a web address
// is plain ASCII in every one mail uses.
function toBinary(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return out
}
function toBytes(binary: string): Uint8Array {
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i)
  return out
}

function fromBase64(body: string): string {
  const clean = body.replace(/[^A-Za-z0-9+/]/g, '')
  return atob(clean.slice(0, clean.length - (clean.length % 4 === 1 ? 1 : 0)))
}
const toBase64 = (text: string): string => btoa(text).replace(/.{76}(?=.)/g, '$&\r\n')
const fromQuotedPrintable = (body: string): string =>
  body.replace(/[ \t]+(\r?\n)/g, '$1').replace(/=\r?\n/g, '').replace(/=([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))

/** A header's value from a part's header block, its folded lines joined. */
function header(block: string, name: string): string {
  return new RegExp(`(?:^|\\n)${name}[ \\t]*:([^\\r\\n]*(?:\\r?\\n[ \\t][^\\r\\n]*)*)`, 'i').exec(block)?.[1].replace(/\r?\n/g, '').trim() ?? ''
}
/** The files read as text whatever kind the message gives them. */
const TEXT_FILE = /\.(?:eml|html?|txt|ics|csv|md)\b/i
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** One part, its headers and its body, without the links; the same string when it has none. */
function cleanPart(part: string, depth: number): string {
  if (depth > DEEPEST) throw new TooDeep()
  const split = /^\r?\n|\r?\n\r?\n/.exec(part)
  if (!split) return part
  const at = split.index + split[0].length
  const [head, body] = [part.slice(0, at), part.slice(at)]
  const type = header(head, 'content-type')
  const boundary = /^multipart\//i.test(type) ? /boundary\s*=\s*(?:"([^"]+)"|([^\s;]+))/i.exec(type) : null
  if (boundary) {
    const line = new RegExp(`((?:^|\\r?\\n)--${escaped(boundary[1] ?? boundary[2])}(?:--)?[ \\t]*(?=\\r?\\n|$))`)
    const pieces = body.split(line)
    // The pieces are: what is before the first line, then a boundary line and what follows it, in turn. A part starts
    // after its line's own line break, which is kept with the line.
    const cleaned = pieces.map((piece, i) => {
      if (i % 2 === 1) return piece
      if (i === 0 || pieces[i - 1].trimEnd().endsWith('--')) return cutSignInLinks(piece)
      const brk = /^\r?\n/.exec(piece)?.[0] ?? ''
      return brk + cleanPart(piece.slice(brk.length), depth + 1)
    }).join('')
    return cleaned === body ? part : head + cleaned
  }

  const inner = /^message\/(?:rfc822|global)/i.test(type)
  const named = TEXT_FILE.test(`${type} ${header(head, 'content-disposition')}`)
  if (type && !inner && !named && !/^text\//i.test(type)) return part
  const how = header(head, 'content-transfer-encoding').toLowerCase()
  let text: string
  try {
    text = how === 'base64' ? fromBase64(body) : how === 'quoted-printable' ? fromQuotedPrintable(body) : body
  } catch {
    return part
  }
  const nested = inner || /\.eml\b/i.test(`${type} ${header(head, 'content-disposition')}`)
  const cleaned = nested ? cleanPart(text, depth + 1) : cutSignInLinks(text)
  if (cleaned === text) return part
  if (how !== 'base64' && how !== 'quoted-printable') return head + cleaned
  // Put back as base64, which any mail program reads; the header that names the encoding says so.
  const headNow = how === 'base64' ? head : head.replace(/((?:^|\n)content-transfer-encoding[ \t]*:)[^\r\n]*/i, '$1 base64')
  return `${headNow}${toBase64(cleaned)}\r\n`
}

/** Whether the page's own parser still finds a link anywhere it reads text. */
async function stillHasLink(bytes: Uint8Array): Promise<boolean> {
  try {
    const email = await PostalMime.parse(bytes)
    if ([email.text, email.html, email.subject, ...email.headers.map((h) => h.value)].some((t) => !!t && hasSignInLink(t))) return true
    return email.attachments.some((a) => {
      if (!/^(?:text|message)\//i.test(a.mimeType) && !TEXT_FILE.test(a.filename ?? '')) return false
      return hasSignInLink(typeof a.content === 'string' ? a.content : new TextDecoder().decode(a.content))
    })
  } catch {
    const text = toBinary(bytes)
    return hasSignInLink(text) || hasSignInLink(fromQuotedPrintable(text))
  }
}

/**
 * The message file with its sign-in links taken out. The very bytes it was given when it has none, and null when it has
 * one that could not be taken out.
 */
export async function messageWithoutLinks(raw: ArrayBuffer | Uint8Array): Promise<Uint8Array | null> {
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw)
  const before = toBinary(bytes)
  let after: string
  try {
    after = cleanPart(before, 0)
  } catch (err) {
    if (err instanceof TooDeep) return null
    throw err
  }
  const out = after === before ? bytes : toBytes(after)
  return (await stillHasLink(out)) ? null : out
}

/** The contents of one attached file without its sign-in links, when it is a file of text; any other file as it is. */
export async function fileWithoutLinks(content: Uint8Array, type: string, name: string): Promise<Uint8Array | null> {
  if (/^message\//i.test(type) || /\.eml$/i.test(name)) return messageWithoutLinks(content)
  if (!/^text\//i.test(type) && !TEXT_FILE.test(name)) return content
  const before = toBinary(content)
  const after = cutSignInLinks(before)
  return after === before ? content : toBytes(after)
}
