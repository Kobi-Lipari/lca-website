// functions/utils/mail/archiveParse.ts
//
// Reads one raw message for the mail archive: the Worker takes the facts it files in the database from it
// (parseForArchive), and the site's server takes the headers and the plain text the Mail archive page shows from the
// stored file (readForPage). Both use postal-mime, a MIME parser that runs in Workers, and both survive a message the
// parser cannot read: the facts are then taken from the top of the file by hand (looseHeaders), and a message with no
// subject, no From or no body simply has none of them.
//
// The one-time links of an email about signing in are taken out of the words before anything is made from them
// (domain/mail/signInLinks.ts), so none is in a snippet, in the text kept for searching or in the text the page shows.
//
// Nothing here makes HTML. A message's HTML part is turned into plain text (htmlToText in domain/mail/archive.ts) and
// only text is ever drawn.
import PostalMime from 'postal-mime'
import type { Address, Email } from 'postal-mime'
import {
  ATTACHMENTS_SHOWN_MAX,
  HEADER_MAX,
  SUBJECT_MAX,
  TEXT_SHOWN_MAX,
  bodyText,
  cutText,
  htmlToText,
  isLikelyJunk,
  oneLine,
  safeText,
  searchTextOf,
  snippetOf,
} from '../../../domain/mail/archive'
import { cutSignInLinks } from '../../../domain/mail/signInLinks'
import { fileWithoutLinks } from './archiveLinks'

/** What the archive's row holds about a message, from its content. */
export interface ArchiveFacts {
  headerFrom: string | null
  headerTo: string | null
  headerCc: string | null
  subject: string | null
  hasAttachments: boolean
  snippet: string
  /** The first 2,000 characters of the text on one line, for the list's words search; the snippet is the first 300 of the same text. */
  searchText: string
  /** The Worker's simple junk flag (isLikelyJunk in domain/mail/archive.ts). */
  likelyJunk: boolean
}

/** One attachment as the page lists it: its place among the message's attachments, its name, its kind and its size, never its content. */
export interface AttachmentLine {
  /** Its place in the message's list of attachments, from 0; the download route asks for it by this number. */
  index: number
  name: string
  type: string
  size: number
}

/** What the page shows of one stored message. */
export interface PageRead extends ArchiveFacts {
  /** The Date header as the sender wrote it, or null. */
  date: string | null
  replyTo: string | null
  messageId: string | null
  /** The message's text, safe to draw as text; empty when it has none. */
  text: string
  /** Whether the text was cut to what the page shows. */
  textCut: boolean
  /** Whether the text was made from the message's HTML, because it had no plain part. */
  fromHtml: boolean
  attachments: AttachmentLine[]
  /** More attachments than the list holds. */
  attachmentsMore: number
  /** False when the parser could not read the file and the facts came from its first lines. */
  parsed: boolean
}

type Raw = ArrayBuffer | Uint8Array | string

/**
 * The largest message the Worker parses as it arrives, in bytes. A bigger one is filed from the top of its file alone, with no
 * snippet, so a very large message with attachments never costs the Worker the time to decode it before it has been passed on
 * (the message is passed on first all the same: see workers/mail-archive/src/index.ts).
 */
export const PARSE_MAX_BYTES = 8 * 1024 * 1024

/** The largest stored message the page decodes to show its text; a bigger one is shown from its headers alone. */
export const PAGE_PARSE_MAX_BYTES = 30 * 1024 * 1024

const sizeOf = (raw: Raw): number => (typeof raw === 'string' ? raw.length : raw.byteLength)

/** Display text of an address list: "Name <a@b>, c@d", one line, cut. */
export function addressLine(list: readonly Address[] | Address | undefined): string | null {
  if (!list) return null
  const items = Array.isArray(list) ? list : [list]
  const parts: string[] = []
  for (const item of items as Address[]) {
    if (item.group) {
      const inner = item.group.map((m) => (m.name ? `${m.name} <${m.address}>` : m.address)).join(', ')
      parts.push(`${item.name}: ${inner}`)
    } else if (item.address || item.name) {
      parts.push(item.name && item.address ? `${item.name} <${item.address}>` : item.address || item.name)
    }
  }
  const joined = oneLine(parts.join(', '), HEADER_MAX)
  return joined || null
}

/** Whether a part counts as an attachment: it names a file or is not shown inline. */
function isAttachment(part: Email['attachments'][number]): boolean {
  return part.disposition === 'attachment' || !!part.filename || (part.disposition !== 'inline' && !part.related && !part.contentId)
}

const asBytes = (raw: Raw): Uint8Array => (typeof raw === 'string' ? new TextEncoder().encode(raw) : raw instanceof Uint8Array ? raw : new Uint8Array(raw))

/**
 * The top of a message read by hand: its header block, unfolded, as a lowercase-name map of the first value of each.
 * Used only when the parser throws. Reads at most the first 64 KiB, and stops at the first blank line.
 */
export function looseHeaders(raw: Raw): Map<string, string> {
  const head = new TextDecoder().decode(asBytes(raw).subarray(0, 65536))
  const block = head.split(/\r?\n\r?\n/, 1)[0] ?? ''
  const found = new Map<string, string>()
  let name = ''
  for (const line of block.split(/\r?\n/)) {
    if (/^[ \t]/.test(line) && name) {
      found.set(name, `${found.get(name) ?? ''} ${line.trim()}`)
      continue
    }
    const colon = line.indexOf(':')
    if (colon <= 0 || /\s/.test(line.slice(0, colon))) {
      name = ''
      continue
    }
    name = line.slice(0, colon).toLowerCase()
    if (!found.has(name)) found.set(name, line.slice(colon + 1).trim())
    else name = ''
  }
  return found
}

/** The words after the header block of a message read by hand, undecoded: only for a message the parser found no headers in. */
function looseBody(raw: Raw): string {
  const head = new TextDecoder().decode(asBytes(raw).subarray(0, 65536))
  const at = head.search(/\r?\n\r?\n/)
  return at < 0 ? '' : head.slice(at).trim()
}

function factsFromLoose(raw: Raw): ArchiveFacts {
  const headers = looseHeaders(raw)
  const pick = (name: string, max: number) => {
    const value = headers.get(name)
    return value ? oneLine(value, max) || null : null
  }
  // Read undecoded, a long line may be split by a "=" at its end; joined, a link in it is whole again.
  const body = looseBody(raw).replace(/=\r?\n/g, '')
  const words = cutSignInLinks(/^text\/html/i.test(headers.get('content-type') ?? '') ? htmlToText(body) : body)
  const subject = pick('subject', SUBJECT_MAX)
  const hasAttachments = /^multipart\/(mixed|signed)/i.test(headers.get('content-type') ?? '')
  return {
    headerFrom: pick('from', HEADER_MAX),
    headerTo: pick('to', HEADER_MAX),
    headerCc: pick('cc', HEADER_MAX),
    subject,
    hasAttachments,
    snippet: snippetOf(words),
    searchText: searchTextOf(words),
    // The words of a message read by hand are not trusted to say it is empty, so only the sender's checks can flag it.
    likelyJunk: isLikelyJunk({ authResults: headers.get('authentication-results') ?? null, subject, text: null, hasAttachments }),
  }
}

/** Whether the parser found none of the three headers that name a message, which a stray line at the top can cause. */
const noHeaders = (facts: ArchiveFacts): boolean => facts.headerFrom === null && facts.headerTo === null && facts.subject === null

/** The parser's facts, or, when it found no headers in a message that has them, what the first lines give. */
function bestFacts(email: Email, raw: Raw): ArchiveFacts {
  const facts = factsFromEmail(email)
  if (!noHeaders(facts)) return facts
  const loose = factsFromLoose(raw)
  return noHeaders(loose) ? facts : { ...loose, hasAttachments: loose.hasAttachments || facts.hasAttachments, likelyJunk: loose.likelyJunk || facts.likelyJunk }
}

function factsFromEmail(email: Email): ArchiveFacts {
  const subject = email.subject ? oneLine(email.subject, SUBJECT_MAX) || null : null
  const hasAttachments = email.attachments.some(isAttachment)
  const words = cutSignInLinks(bodyText(email))
  // The first Authentication-Results header is the one the receiving server wrote; a sender's own come after it.
  const authResults = email.headers.find((h) => h.key === 'authentication-results')?.value ?? null
  return {
    headerFrom: addressLine(email.from),
    headerTo: addressLine(email.to),
    headerCc: addressLine(email.cc),
    subject,
    hasAttachments,
    snippet: snippetOf(words),
    searchText: searchTextOf(words),
    likelyJunk: isLikelyJunk({ authResults, subject, text: words, hasAttachments }),
  }
}

/**
 * The facts the archive files for a message, from its raw bytes. Never throws: a message the parser cannot read gets
 * what its first lines give, and a message the loose reading cannot read either gets empty facts.
 */
export async function parseForArchive(raw: Raw): Promise<ArchiveFacts> {
  try {
    if (sizeOf(raw) > PARSE_MAX_BYTES) return { ...factsFromLoose(raw), snippet: '', searchText: '' }
    return bestFacts(await PostalMime.parse(raw), raw)
  } catch {
    try {
      return factsFromLoose(raw)
    } catch {
      return { headerFrom: null, headerTo: null, headerCc: null, subject: null, hasAttachments: false, snippet: '', searchText: '', likelyJunk: false }
    }
  }
}

/** What the page shows of a stored message, from its raw bytes. Never throws. */
export async function readForPage(raw: Raw, textMax?: number): Promise<PageRead> {
  try {
    if (sizeOf(raw) > PAGE_PARSE_MAX_BYTES) throw new RangeError('too large to decode')
    const email = await PostalMime.parse(raw)
    const facts = bestFacts(email, raw)
    const plain = (email.text ?? '').trim()
    const fromHtml = !plain && !!(email.html ?? '').trim()
    const max = textMax ?? TEXT_SHOWN_MAX
    const whole = safeText(cutSignInLinks(bodyText(email)), Number.MAX_SAFE_INTEGER)
    const text = cutText(whole, max)
    const listed = email.attachments.filter(isAttachment)
    return {
      ...facts,
      date: email.date ? oneLine(email.date, 100) || null : null,
      replyTo: addressLine(email.replyTo),
      messageId: email.messageId ? oneLine(email.messageId, 300) || null : null,
      text,
      textCut: text.length < whole.length,
      fromHtml,
      attachments: listed.slice(0, ATTACHMENTS_SHOWN_MAX).map((part, index) => ({
        index,
        name: oneLine(part.filename ?? '', 200) || 'Unnamed file',
        type: oneLine(part.mimeType, 100),
        size: typeof part.content === 'string' ? part.content.length : part.content.byteLength,
      })),
      attachmentsMore: Math.max(0, listed.length - ATTACHMENTS_SHOWN_MAX),
      parsed: true,
    }
  } catch {
    const facts = factsFromLoose(raw)
    return { ...facts, date: null, replyTo: null, messageId: null, text: '', textCut: false, fromHtml: false, attachments: [], attachmentsMore: 0, parsed: false }
  }
}

/** One attachment taken out of a stored message, to be served as a download. */
export type AttachmentRead =
  | { status: 'ok'; name: string; type: string; bytes: Uint8Array }
  | { status: 'missing' }
  | { status: 'too_large' }
  | { status: 'unreadable' }
  /** It holds a sign-in link that could not be taken out. */
  | { status: 'withheld' }

/**
 * One attachment of a stored message, by its place in the list readForPage gives (so only one of the first
 * ATTACHMENTS_SHOWN_MAX is ever served). Never throws: a file the parser cannot read, or too large to decode, and a place with
 * no attachment, come back as a status.
 */
export async function readAttachment(raw: Raw, index: number): Promise<AttachmentRead> {
  if (!Number.isInteger(index) || index < 0 || index >= ATTACHMENTS_SHOWN_MAX) return { status: 'missing' }
  if (sizeOf(raw) > PAGE_PARSE_MAX_BYTES) return { status: 'too_large' }
  try {
    const part = (await PostalMime.parse(raw)).attachments.filter(isAttachment)[index]
    if (!part) return { status: 'missing' }
    const name = oneLine(part.filename ?? '', 200) || 'Unnamed file'
    const type = oneLine(part.mimeType, 100)
    const content = typeof part.content === 'string' ? new TextEncoder().encode(part.content) : new Uint8Array(part.content)
    const bytes = await fileWithoutLinks(content, type, name)
    return bytes ? { status: 'ok', name, type, bytes } : { status: 'withheld' }
  } catch {
    return { status: 'unreadable' }
  }
}
