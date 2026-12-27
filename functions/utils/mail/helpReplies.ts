// functions/utils/mail/helpReplies.ts
//
// An emailed reply about a help request, filed with that request (HELP_REPLIES_ON; the rules are in
// domain/mail/helpReply.ts). Two halves:
//
// - helpReplyTo gives the reply address the site writes into the emails it sends a person about their request, or
//   undefined while the switch is unset or the address cannot carry the request's id, so the email keeps its usual one;
// - fileHelpReply is called by the mail archive Worker for a message it has already kept and passed on. It reads the
//   request the address names and, when the rules allow, adds the reply's words to it as a message from the person
//   and reopens the request, in one batch. It never throws for a message it does not file: it answers why, in one word.
//
// The message it writes is a support_messages row like one written on the site: sender_type 'member' when the
// request belongs to an account, else 'guest', and an id made from a fingerprint of the email, so the same email
// arriving twice is filed once (the id is the table's key). No table or column is added.
import { DEFAULT_REPLY_TO } from '../../../domain/mail/addresses'
import {
  HELP_REPLY_MAX, MAIL_MESSAGE_PREFIX, helpReplyAddress, helpReplyVerdict, helpTicketOf, isAutomatic, mailMessageId,
  type HeaderRead, type HelpReplyVerdict,
} from '../../../domain/mail/helpReply'
import { readForPage } from './archiveParse'
import { HELP_REPLIES_ON } from './helpRepliesSwitch'

/** The reply address for an email about this request, or undefined to keep the usual one. */
export function helpReplyTo(env: { REPLY_TO_EMAIL?: string }, ticketId: string): string | undefined {
  if (!HELP_REPLIES_ON) return undefined
  return helpReplyAddress(env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO, ticketId) ?? undefined
}

/** A fingerprint of the email: its Message-ID when it has one, else its bytes, as 32 hex digits of SHA-256. */
async function fingerprint(messageId: string | null, raw: ArrayBuffer): Promise<string> {
  const source = messageId && messageId.trim() ? new TextEncoder().encode(messageId.trim()) : raw
  const digest = await crypto.subtle.digest('SHA-256', source)
  return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export interface HelpReplyMail {
  /** The address the message arrived at, as the envelope gives it. */
  to: string
  /** The message's bytes. */
  raw: ArrayBuffer
  /** Reads one of the message's headers by its lowercase name. */
  header: HeaderRead
  /** The archive's junk flag for the message. */
  likelyJunk: boolean
}

/** Files the reply with the request its address names, when the rules allow; answers what was done in one word. */
export async function fileHelpReply(db: D1Database, mail: HelpReplyMail): Promise<HelpReplyVerdict> {
  if (!HELP_REPLIES_ON) return 'off'
  const ticketId = helpTicketOf(mail.to)
  if (!ticketId) return 'no_tag'

  const ticket = await db.prepare('SELECT id, email, member_id FROM support_tickets WHERE id = ?').bind(ticketId)
    .first<{ id: string; email: string; member_id: string | null }>()
  const read = await readForPage(mail.raw, HELP_REPLY_MAX * 4)
  const today = ticket
    ? await db.prepare(
        `SELECT COUNT(*) AS n FROM support_messages WHERE ticket_id = ? AND id LIKE ? AND created_at > datetime('now', '-1 day')`,
      ).bind(ticket.id, `${MAIL_MESSAGE_PREFIX}%`).first<{ n: number }>()
    : null
  const { verdict, words } = helpReplyVerdict({
    ticketEmail: ticket ? ticket.email : null,
    // The From line as the message carries it, which may name more than one address; the parser's reading keeps only
    // the first, so it is used only when the line itself is not given.
    headerFrom: mail.header('from') ?? read.headerFrom,
    automatic: isAutomatic(mail.header),
    likelyJunk: mail.likelyJunk || read.likelyJunk,
    text: read.text,
    filedToday: today?.n ?? 0,
  })
  if (verdict !== 'filed' || !ticket) return verdict

  const id = mailMessageId(await fingerprint(read.messageId, mail.raw))
  // The message, written once however often the same email arrives: its id is the table's key.
  const written = await db.prepare(
    `INSERT OR IGNORE INTO support_messages (id, ticket_id, sender_id, sender_type, body) VALUES (?, ?, ?, ?, ?)`,
  ).bind(id, ticket.id, ticket.member_id, ticket.member_id ? 'member' : 'guest', words).run()
  if ((written.meta?.changes ?? 0) === 0) return 'already'
  // A reply reopens the request, as a reply written on the site does.
  await db.prepare(`UPDATE support_tickets SET status = 'open', updated_at = datetime('now') WHERE id = ?`).bind(ticket.id).run()
  return 'filed'
}
