// domain/mail/addresses.ts
//
// Every From address, display name and reply-to address the site sends
// with, in one place. Today's three values were moved here word for word:
// the sender of record and the reply-to address from
// functions/utils/email.ts, with their comments, and the display name that
// email.ts and functions/utils/admin/campaigns.ts wrote into the From line
// of every message. Nothing is imported here, so the site, the server and
// the daily-emails worker can all read this file.
//
// The FROM_EMAIL and REPLY_TO_EMAIL bindings still override the event
// sender and the reply-to, as before. Each LCA list's From address and
// display name is here too, in LIST_SENDERS, in the forms decided once,
// together, from the address map on Wednesday, November 11, 2026 (decisions
// 36 and 37, and Q44 of the WS16 brief section); the change that first
// sends on a list writes its entry, so every sender is set in this one
// file.
// test/unit/mail-seam-bytes.test.ts holds the bytes of today's requests as
// literal strings, so a change here that moved event mail's bytes turns it
// red.

/** Sender of record. Every transport falls back to this when FROM_EMAIL
 *  is unset, which is the normal case for the cron Worker. */
export const DEFAULT_FROM = 'noreply@louisianachess.org'

/** The association's address on its own domain (decision 129). Mail to it reaches the shared inbox. */
export const DEFAULT_REPLY_TO = 'info@louisianachess.org'

/** The display name in front of the From address, on every message the site sends today. */
export const SENDER_NAME = 'Louisiana Chess Association'

/** The sender of one LCA list: the bare From address, and the display name in front of it. */
export interface ListSender {
  from: string
  name: string
}

/**
 * Each LCA list's sender, keyed by the list's id as domain/mail/lists.ts names it (written out here, since this file
 * imports nothing), in the forms decisions 36 and 37 set on Wednesday, November 11, 2026. The newsletter's:
 * Louisiana Chess Association <newsletter@news.louisianachess.org>. LCA tournament email's, written by WS16 part 3,
 * change C, the change that first draws an email on that list (the address map's choice 2): LCA Tournaments
 * <tournaments@news.louisianachess.org>. Replies to list mail go where Group email's replies go, REPLY_TO_EMAIL or
 * DEFAULT_REPLY_TO above: for club tournament announcements, LCA's mailbox until clubs have addresses (decision 79,
 * 4.2 a).
 */
export const LIST_SENDERS: Readonly<Record<string, ListSender | undefined>> = {
  'lca-newsletter': { from: 'newsletter@news.louisianachess.org', name: 'Louisiana Chess Association' },
  'lca-tournaments': { from: 'tournaments@news.louisianachess.org', name: 'LCA Tournaments' },
}
