// domain/mail/archive.ts
//
// The mail archive's plain rules, written once for the archive Worker (workers/mail-archive), the site's server
// (functions/api/admin/mail-archive) and the Mail archive page: how a stored file is named, what a snippet is, how a
// message's text is made safe to show, and where a message is passed on to. Pure functions and constants; this file
// imports nothing. The MIME parser is in functions/utils/mail/archiveParse.ts, so the site's bundle never takes it in.

/** How many messages a page of the archive lists. */
export const ARCHIVE_PAGE_SIZE = 25

/** The longest snippet kept with a message, in characters. */
export const SNIPPET_MAX = 300

/** The most of a message's text kept for the list's words search, in characters (migration 0112); the snippet above is only what the list shows. */
export const SEARCH_TEXT_MAX = 2000

/** The longest header text kept in the database (From, To, Cc), in characters. */
export const HEADER_MAX = 1000

/** The longest subject kept in the database, in characters. */
export const SUBJECT_MAX = 500

/** The most of a message's text the page shows, in characters; the original file holds the rest. */
export const TEXT_SHOWN_MAX = 100_000

/** The most attachment names the page lists for one message. */
export const ATTACHMENTS_SHOWN_MAX = 25

/** The fewest and the most characters of the reason an LCA admin writes to remove a message. */
export const REMOVE_REASON_MIN = 10
export const REMOVE_REASON_MAX = 500

/** The messages the archive keeps and the way they came. Only 'in' is written today. */
export type ArchiveDirection = 'in' | 'out'

/** Where a message stands with the people it was passed on to. */
export type ForwardStatus = 'pending' | 'forwarded' | 'partial' | 'failed'

/** The words of each forward status, as the page says them. */
export const FORWARD_WORDS: Record<ForwardStatus, string> = {
  pending: 'Being passed on',
  forwarded: 'Passed on to everyone',
  partial: 'Passed on to some, not all',
  failed: 'Could not be passed on; sent back to the sender',
}

/**
 * What to do about a message that did not reach everyone, as the page says it under the status; null when there is nothing
 * to do. The usual cause is a person on the Forwarding addresses tab, or the shared inbox, that is not yet a verified
 * destination address in Cloudflare Email Routing: Cloudflare passes mail on to verified addresses only.
 */
export const FORWARD_HELP: Record<ForwardStatus, string | null> = {
  pending: null,
  forwarded: null,
  partial: 'It is kept here and reached at least one inbox. Someone it should go to did not get it. The usual cause is a person on the Forwarding addresses tab who has not yet confirmed their address with Cloudflare (Email, Email Routing, Destination addresses must show Verified).',
  failed: 'No inbox took it, so the sender was told it did not arrive. It is still kept here. The usual cause is that the shared inbox and the people on the Forwarding addresses tab are not yet verified in Cloudflare (Email, Email Routing, Destination addresses).',
}

export const isForwardStatus = (value: unknown): value is ForwardStatus =>
  value === 'pending' || value === 'forwarded' || value === 'partial' || value === 'failed'

/** A message's id: 32 lowercase hex digits, the file's name in the bucket. */
export const ARCHIVE_ID = /^[0-9a-f]{32}$/

/** A file's key in the bucket: mail/YYYY/MM/<id>.eml. Anything else is never asked of the bucket. */
export const ARCHIVE_KEY = /^mail\/\d{4}\/(?:0[1-9]|1[0-2])\/[0-9a-f]{32}\.eml$/

export const isArchiveId = (value: unknown): value is string => typeof value === 'string' && ARCHIVE_ID.test(value)

export const isArchiveKey = (value: unknown): value is string => typeof value === 'string' && ARCHIVE_KEY.test(value)

/** A new random id: 32 hex digits from a random UUID. */
export function newArchiveId(): string {
  return crypto.randomUUID().replace(/-/g, '')
}

/** The key a message received at `when` (UTC) is stored under: mail/YYYY/MM/<id>.eml. */
export function archiveKey(id: string, when: Date): string {
  const year = String(when.getUTCFullYear()).padStart(4, '0')
  const month = String(when.getUTCMonth() + 1).padStart(2, '0')
  return `mail/${year}/${month}/${id}.eml`
}

/** A time as the database stores it: "2026-12-16 15:04:05", UTC. */
export function storedTime(when: Date): string {
  return when.toISOString().slice(0, 19).replace('T', ' ')
}

/** The year and month a stored time falls in, "2026-12", or null for a value that is not one. */
export function storedMonth(stored: string): string | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}[ T]/.exec(stored)
  return match ? `${match[1]}-${match[2]}` : null
}

// ── Addresses ────────────────────────────────────────────────────────────────

/**
 * One address, as written in the database and compared: trimmed, lowercased, and the plain address of "Name <a@b>"
 * when one is given. Not a validity check: a value with no "@" comes back as it is, lowercased.
 */
export function normalizeAddress(value: string): string {
  const text = value.trim()
  const angled = /<([^<>]*)>\s*$/.exec(text)
  return (angled ? angled[1] : text).trim().toLowerCase()
}

/** The address without a "+tag" in its name, "chair+dues@x.org" to "chair@x.org"; the address itself when it has none. */
export function withoutPlusTag(address: string): string {
  const at = address.lastIndexOf('@')
  if (at <= 0) return address
  const plus = address.indexOf('+')
  if (plus <= 0 || plus > at) return address
  return address.slice(0, plus) + address.slice(at)
}

// ── Text ─────────────────────────────────────────────────────────────────────

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', copy: '(c)',
  // Signs a message about money, a date or a place is likely to hold, and the spaces and marks mail programs write by name.
  euro: '\u20ac', pound: '\u00a3', yen: '\u00a5', cent: '\u00a2', reg: '(R)', trade: '(TM)', deg: '\u00b0', bull: '*', middot: '\u00b7', times: 'x',
  laquo: '"', raquo: '"', sbquo: "'", bdquo: '"', ensp: ' ', emsp: ' ', thinsp: ' ', shy: '', zwnj: '', zwj: '',
  frac12: '1/2', frac14: '1/4', frac34: '3/4',
}

// The accented letters of Western European names, by the names HTML gives them, in the order of their code points from 192
// (Agrave) to 255 (yuml). Their case is part of the name: Eacute is the capital and eacute the small letter.
const LETTER_NAMES =
  'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig '
  + 'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'
const LETTER_ENTITIES = new Map<string, string>(LETTER_NAMES.split(' ').map((name, at) => [name, String.fromCharCode(192 + at)]))
// 215 and 247 are the signs for times and divided by, not letters; times is read as a plain x above.
LETTER_ENTITIES.delete('times')
LETTER_ENTITIES.set('divide', '/')

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
      if (!Number.isFinite(code) || code < 32 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return ' '
      return String.fromCodePoint(code)
    }
    // Only a name the table itself holds: "constructor" and the like are names every object answers to, and are not characters.
    const name = body.toLowerCase()
    return LETTER_ENTITIES.get(body) ?? (Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name] : whole)
  })
}

/**
 * The words of an HTML message as plain text, for a message that has no plain part: scripts, styles and comments are
 * dropped, block ends become line breaks, every other tag is removed and the common entities are read. The result is
 * only ever drawn as text, never as HTML, so this is a reading aid and not a sanitizer.
 */
export function htmlToText(html: string): string {
  const withoutHidden = dropHiddenParts(dropComments(html))
  // No tag ends after the last ">", so only the text up to it is read for tags: every "<" there finds an end. All tags
  // are read in that one pass, each replaced by what it stands for, so no later reading meets a "<" whose end an earlier
  // replacement took away, and the work grows with the length of the message however it is written.
  const end = withoutHidden.lastIndexOf('>') + 1
  return decodeEntities(withoutHidden.slice(0, end).replace(/<[^>]*>/g, breakFor) + withoutHidden.slice(end))
}

/**
 * What one tag stands for in the plain text: a line break for a break or the end or start of a block, a tab for the end of a
 * table's cell, so the words of two cells never run together ("Entry fee" and "$25" are not "Entry fee$25"), else nothing.
 */
function breakFor(tag: string): string {
  if (/^<\/t[dh]\s*>$/i.test(tag)) return '\t'
  return /^<br\s*\/?>$/i.test(tag)
    || /^<\/(p|div|li|tr|h[1-6]|blockquote|table|ul|ol)\s*>$/i.test(tag)
    || /^<(p|div|li|tr|h[1-6]|blockquote)\b/i.test(tag)
    ? '\n'
    : ''
}

/** The text with each HTML comment made a space; a comment that never ends is left as it is. One pass. */
function dropComments(html: string): string {
  let out = ''
  let at = 0
  for (;;) {
    const open = html.indexOf('<!--', at)
    const close = open < 0 ? -1 : html.indexOf('-->', open + 4)
    if (close < 0) return out + html.slice(at)
    out += `${html.slice(at, open)} `
    at = close + 3
  }
}

/** The text with each script, style, head and title made a space; one that never ends is left as it is. One pass. */
function dropHiddenParts(html: string): string {
  const opening = /<(script|style|head|title)\b/gi
  const unclosed = new Set<string>()
  let out = ''
  let at = 0
  for (let open = opening.exec(html); open; open = opening.exec(html)) {
    const name = open[1].toLowerCase()
    if (unclosed.has(name)) continue
    const closing = new RegExp(`</${name}\\s*>`, 'gi')
    closing.lastIndex = opening.lastIndex
    if (!closing.exec(html)) {
      unclosed.add(name)
      continue
    }
    out += `${html.slice(at, open.index)} `
    at = closing.lastIndex
    opening.lastIndex = at
  }
  return out + html.slice(at)
}

// Control characters other than tab and line breaks, the zero-width and direction-control characters that can make
// text read as something else, and lone surrogates.
// eslint-disable-next-line no-control-regex
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/g

/** Cuts to at most `max` characters (code points), never in the middle of one. */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text
  // A character is one or two UTF-16 units, so 2 * max units hold at least max characters; the rest is never walked.
  const chars = Array.from(text.slice(0, max * 2))
  return chars.length <= max ? text.slice(0, max * 2) : chars.slice(0, max).join('')
}

/** A line without the spaces and tabs at its end, found from the end, so a long run of them is read once. */
function withoutEndSpaces(line: string): string {
  let end = line.length
  while (end > 0 && (line[end - 1] === ' ' || line[end - 1] === '\t')) end -= 1
  return line.slice(0, end)
}

/**
 * Text made safe to show: line breaks made plain, hidden and direction-control characters removed, long runs of blank
 * lines shortened, and cut to `max` characters. Shown only as text; nothing here makes HTML.
 */
export function safeText(text: string, max: number = TEXT_SHOWN_MAX): string {
  const plain = text
    .replace(/\r\n?/g, '\n')
    .replace(/\u2028|\u2029/g, '\n')
    .replace(HIDDEN, '')
    .split('\n')
    .map(withoutEndSpaces)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return cutText(plain, max)
}

/** One line of text: every run of white space and line break becomes one space. Used for headers shown in a list. */
export function oneLine(text: string, max: number): string {
  return cutText(text.replace(HIDDEN, '').replace(/\s+/g, ' ').trim(), max)
}

/** The snippet kept with a message: its text on one line, at most SNIPPET_MAX characters. */
export function snippetOf(text: string): string {
  return oneLine(text, SNIPPET_MAX)
}

/** The text kept for the words search: a message's text on one line, at most SEARCH_TEXT_MAX characters. */
export function searchTextOf(text: string): string {
  return oneLine(text, SEARCH_TEXT_MAX)
}

/**
 * Whether the receiving server's own check of the sender failed, from the top Authentication-Results header (the one the
 * server above this Worker wrote; a sender cannot put a header above it). Only a plain failure counts: "spf=fail" or
 * "dkim=fail". Not "softfail", "neutral", "none" or an error, which happen to honest mail, and not a failure of one check
 * when a signature (dkim=pass) or the policy as a whole (dmarc=pass) still passed, as with mail that went through a list.
 */
export function authenticationFailed(header: string | null | undefined): boolean {
  const text = (header ?? '').toLowerCase()
  if (!text) return false
  return /\b(?:spf|dkim)\s*=\s*fail\b/.test(text) && !/\b(?:dkim|dmarc)\s*=\s*pass\b/.test(text)
}

/**
 * The simple junk flag the Worker files with each message (mail_archive.likely_junk), for the list's "Hide likely junk" box.
 * It is deliberately conservative: it flags a message only when one of two plain things is true, and says nothing otherwise.
 *   1. The sender failed a basic check: the top Authentication-Results header says spf=fail or dkim=fail and nothing in it
 *      passed dkim or dmarc (see authenticationFailed). A message with no such header is never flagged for this.
 *   2. The message is empty: no subject, no words and no attachment. `text` is null when the words could not be read (a message
 *      too large to decode, or one the parser could not read), and then this second rule never applies.
 * Nothing is ever deleted or hidden by default; the flag only lets a reader leave these out of the list.
 */
export function isLikelyJunk(message: { authResults: string | null; subject: string | null; text: string | null; hasAttachments: boolean }): boolean {
  if (authenticationFailed(message.authResults)) return true
  if (message.text === null) return false
  return !(message.subject ?? '').trim() && !message.text.trim() && !message.hasAttachments
}

/**
 * What a message says, as text: the plain part when it has one with words in it, otherwise the HTML part read as text,
 * otherwise nothing.
 */
export function bodyText(parts: { text?: string | null; html?: string | null }): string {
  const plain = (parts.text ?? '').trim()
  if (plain) return plain
  const html = (parts.html ?? '').trim()
  return html ? htmlToText(html) : ''
}

// ── Where a message goes ─────────────────────────────────────────────────────

/** Reads a stored destinations list: a JSON array of addresses; anything else is an empty list. */
export function readDestinations(stored: string | null | undefined): string[] {
  if (!stored) return []
  try {
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((v): v is string => typeof v === 'string').map(normalizeAddress).filter((v) => v.includes('@'))
  } catch {
    return []
  }
}

/**
 * Everyone a message is passed on to: the addresses its route names, then the shared inbox, each once. The shared inbox
 * is always last and always there, so no message is only ever in one person's box; an address with no route (an empty
 * list) goes to the shared inbox alone. An empty shared inbox leaves only the route's people.
 */
export function forwardPlan(routed: readonly string[], sharedInbox: string): string[] {
  const seen = new Set<string>()
  const plan: string[] = []
  for (const raw of [...routed, sharedInbox]) {
    const address = normalizeAddress(raw ?? '')
    if (!address.includes('@') || seen.has(address)) continue
    seen.add(address)
    plan.push(address)
  }
  return plan
}

/**
 * The status a forwarding run ends in: 'forwarded' when every destination took the message, 'partial' when some did,
 * 'failed' when none did (the Worker then gives the message back, so it is bounced and not lost).
 */
export function forwardStatusOf(accepted: number, tried: number): ForwardStatus {
  if (tried === 0 || accepted === 0) return 'failed'
  return accepted === tried ? 'forwarded' : 'partial'
}

// ── Forwarding addresses (the rows of mail_archive_routes an LCA admin or the President edits) ───────────────

/** The domain of the association's own addresses: the only addresses that have a route. */
export const ARCHIVE_DOMAIN = 'louisianachess.org'

/** The most people one address may be passed on to, besides the shared inbox. */
export const ROUTE_MAX_PEOPLE = 5

/** The most addresses that may have a route. */
export const ROUTES_MAX = 200

/** The part of an LCA address before the @: letters, digits, dots, hyphens and underscores, starting and ending with a letter or digit. */
const LOCAL_PART = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/

/**
 * A plain email address: one @, a name of the characters mail uses without quoting, a domain with at least one dot and no
 * empty part. Deliberately stricter than the standard, so nothing odd is stored as somewhere to forward mail to.
 */
const EMAIL = /^[a-z0-9._%+-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/

/**
 * The full LCA address a typed address means: "president" or "President@LouisianaChess.org" is "president@louisianachess.org".
 * Null for anything else: another domain, a +tag, a space, or an empty name.
 */
export function routeAddressOf(input: string): string | null {
  const text = input.trim().toLowerCase()
  const at = text.indexOf('@')
  const local = at < 0 ? text : text.slice(0, at)
  if (at >= 0 && text.slice(at + 1) !== ARCHIVE_DOMAIN) return null
  return LOCAL_PART.test(local) && !local.includes('..') ? `${local}@${ARCHIVE_DOMAIN}` : null
}

/** The part before the @ of a route's address: its name, as the page and the activity log say it. */
export const routeNameOf = (address: string): string => address.slice(0, address.indexOf('@'))

/** Whether a text is an address mail may be passed on to: a plain email address (trimmed, any case), not at an LCA address. */
export function isRouteDestination(input: string): boolean {
  const text = input.trim().toLowerCase()
  return text.length <= 254 && EMAIL.test(text) && !text.endsWith(`@${ARCHIVE_DOMAIN}`)
}

/** Why a typed address or person cannot be used, in words for the page; null when it can. */
export function routeAddressProblem(input: string): string | null {
  return routeAddressOf(input) ? null : `Write the part before the @ of an @${ARCHIVE_DOMAIN} address, such as "president": letters, digits, dots, hyphens and underscores.`
}

/** Why one person's address cannot be used, in words; null when it can. */
export function routeDestinationProblem(input: string): string | null {
  const text = input.trim().toLowerCase()
  if (text.endsWith(`@${ARCHIVE_DOMAIN}`)) return `${input.trim()} is an @${ARCHIVE_DOMAIN} address. Mail passed on to it would come straight back here. Use the person's own email address.`
  return isRouteDestination(input) ? null : `${input.trim() || 'An empty line'} is not an email address.`
}

/** The people typed in one box, one to a line or separated by commas, semicolons or spaces, each trimmed, lowercased and once. */
export function splitPeople(text: string): string[] {
  const seen = new Set<string>()
  const people: string[] = []
  for (const piece of text.split(/[\s,;]+/)) {
    const person = piece.trim().toLowerCase()
    if (person && !seen.has(person)) {
      seen.add(person)
      people.push(person)
    }
  }
  return people
}
