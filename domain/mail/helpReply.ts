// domain/mail/helpReply.ts
//
// An emailed reply about a help request is filed with that request (the
// helpReplies switch). The plain rules, shared by the site's server, which
// writes the reply address into the email it sends about a request, and the
// mail archive Worker, which reads that address on the reply when it arrives.
// Pure functions and constants; this file imports nothing.
//
// How it works. The emails the site sends a person about their help request
// say "just reply to this email". With the switch on, those emails carry a
// reply address with the request's id after a plus sign, such as
// info+help-ticket-1766000000000-ab12cd@louisianachess.org. Mail to a
// plus address arrives like any other: it is kept in the mail archive and
// passed on to the shared inbox as always. The Worker then also adds the
// reply's words to the request as a message from the person, and reopens the
// request, so the conversation is in one place.
//
// A reply is filed only when all of this holds, and otherwise it is simply
// mail in the inbox and the archive, as before:
// - the address carries a tag that names a request that exists;
// - the message's From address is the address the request was made with;
// - it is not an automatic reply (an out-of-office note) and not likely junk;
// - it has words of its own once the quoted earlier message is cut off;
// - the same message has not been filed already, and the request has not
//   had its day's share of emailed replies.
//
// Nothing new is stored: the reply is a row of support_messages, like a
// reply written on the site, whose id begins with MAIL_MESSAGE_PREFIX.

/** What follows the plus sign in a reply address, before the request's id. */
export const HELP_TAG = 'help-'

/** The start of the id of a message that was filed from an email. */
export const MAIL_MESSAGE_PREFIX = 'msg-mail-'

/** The longest reply filed, in characters: the limit of a reply written on the site. */
export const HELP_REPLY_MAX = 10_000

/** The most emailed replies filed on one request in 24 hours. */
export const HELP_REPLIES_PER_DAY = 10

/** A request's id as the site makes them: lowercase letters, digits and hyphens. */
const TICKET_ID = /^[a-z0-9][a-z0-9-]{4,78}[a-z0-9]$/

/** Whether a message's id says it was filed from an email. */
export const isMailMessage = (id: unknown): boolean => typeof id === 'string' && id.startsWith(MAIL_MESSAGE_PREFIX)

/**
 * The reply address for a request: the base address with the tag and the request's id after a plus sign. Null when
 * the base is not a plain address (it already has a plus sign, or is not an address) or the id is not one the tag can
 * carry, so the caller keeps its usual reply address.
 */
export function helpReplyAddress(base: string, ticketId: string): string | null {
  const at = base.lastIndexOf('@')
  if (at <= 0 || at === base.length - 1 || base.includes('+') || /\s/.test(base)) return null
  if (!TICKET_ID.test(ticketId)) return null
  const local = `${base.slice(0, at)}+${HELP_TAG}${ticketId}`
  // The part before the @ may be 64 characters at most.
  if (local.length > 64) return null
  return `${local}${base.slice(at)}`
}

/** The request an address names, or null: the id after "+help-" in the part before the @. */
export function helpTicketOf(address: string): string | null {
  const lower = address.trim().toLowerCase()
  const at = lower.lastIndexOf('@')
  if (at <= 0) return null
  const local = lower.slice(0, at)
  const plus = local.indexOf('+')
  if (plus <= 0) return null
  const tag = local.slice(plus + 1)
  if (!tag.startsWith(HELP_TAG)) return null
  const id = tag.slice(HELP_TAG.length)
  return TICKET_ID.test(id) ? id : null
}

/** The longest From line read for its address; a real one is far shorter. */
export const FROM_LINE_MAX = 2000

/** The bare address of a From line, lowercased: "Ada Example <Ada@Example.org>" gives "ada@example.org". Null when there is none, more than one, or the line is longer than FROM_LINE_MAX. */
export function fromAddress(header: string | null | undefined): string | null {
  if (!header || header.length > FROM_LINE_MAX) return null
  const found = header.match(/[^\s<>(),;:"]+@[^\s<>(),;:"]+/g) ?? []
  const unique = [...new Set(found.map((a) => a.toLowerCase()))]
  return unique.length === 1 ? unique[0] : null
}

/** The headers that mark an automatic reply, as a reader gives them: a name in lowercase to its value, or null. */
export type HeaderRead = (name: string) => string | null

/**
 * Whether the message says it was sent by a machine: an out-of-office note, a delivery report or a list. Such a
 * message is never filed, so two automatic senders cannot write to a request in turn.
 */
export function isAutomatic(header: HeaderRead): boolean {
  const auto = (header('auto-submitted') ?? '').trim().toLowerCase()
  if (auto && auto !== 'no') return true
  const precedence = (header('precedence') ?? '').trim().toLowerCase()
  if (['bulk', 'junk', 'list', 'auto_reply'].includes(precedence)) return true
  if (header('x-autoreply') || header('x-autorespond') || header('x-auto-response-suppress') || header('list-id')) return true
  return false
}

/** A line that begins the quoted earlier message in the common mail programs. */
const QUOTE_STARTS: readonly RegExp[] = [
  /^On .+ wrote:$/,
  /^-{2,}\s*Original Message\s*-{2,}$/i,
  /^-{2,}\s*Forwarded message\s*-{2,}$/i,
  /^_{10,}$/,
  /^From: .+/,
  /^Sent from my .+/,
]

/**
 * The reply's own words: the text up to where the quoted earlier message begins (a line such as "On ... wrote:", an
 * "Original Message" rule, or the first run of lines that start with ">"), trimmed and cut to HELP_REPLY_MAX. A
 * message that is only a quotation gives "".
 */
export function replyWords(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let end = lines.length
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    // "On Sat, Oct 24, 2026 at 9:00 AM Someone <a@b>" may wrap onto the next line before "wrote:".
    const joined = i + 1 < lines.length ? `${line} ${lines[i + 1].trim()}` : line
    if (line.startsWith('>') || QUOTE_STARTS.some((start) => start.test(line)) || (line.startsWith('On ') && QUOTE_STARTS[0].test(joined))) {
      end = i
      break
    }
  }
  const own = lines.slice(0, end).join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return own.length > HELP_REPLY_MAX ? own.slice(0, HELP_REPLY_MAX) : own
}

/** Why a reply was not filed; the Worker logs the word alone, never an address or any of the message's words. */
export type HelpReplyVerdict = 'filed' | 'off' | 'no_tag' | 'no_ticket' | 'other_sender' | 'automatic' | 'junk' | 'no_words' | 'already' | 'too_many'

/** What the rule reads of a message and of the request its address names. */
export interface HelpReplyFacts {
  /** The request the address names, or null when it names none that exists. */
  ticketEmail: string | null
  /** The message's From line. */
  headerFrom: string | null
  automatic: boolean
  likelyJunk: boolean
  /** The message's text. */
  text: string
  /** How many emailed replies the request has had in the last 24 hours. */
  filedToday: number
}

/** Whether the reply is filed, by the rules at the top of this file, in their order; and its words when it is. */
export function helpReplyVerdict(facts: HelpReplyFacts): { verdict: HelpReplyVerdict; words: string } {
  const no = (verdict: HelpReplyVerdict) => ({ verdict, words: '' })
  if (facts.ticketEmail === null) return no('no_ticket')
  const sender = fromAddress(facts.headerFrom)
  if (!sender || sender !== facts.ticketEmail.trim().toLowerCase()) return no('other_sender')
  if (facts.automatic) return no('automatic')
  if (facts.likelyJunk) return no('junk')
  const words = replyWords(facts.text)
  if (!words) return no('no_words')
  if (facts.filedToday >= HELP_REPLIES_PER_DAY) return no('too_many')
  return { verdict: 'filed', words }
}

/** The id of the message a reply is filed as: the prefix and a fingerprint of the email, so the same email is filed once. */
export function mailMessageId(fingerprint: string): string {
  return `${MAIL_MESSAGE_PREFIX}${fingerprint}`
}
