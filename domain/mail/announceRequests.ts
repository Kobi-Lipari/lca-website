// domain/mail/announceRequests.ts
//
// A representative's request that LCA announce an event (decision 96 (5)),
// as announce_requests holds it (migration 0076), and since WS16 part 3,
// change F, how its state reads and the words for it. The status column has
// no CHECK, since a later migration could not rebuild the table to change
// one, so ANNOUNCE_REQUEST_STATUSES is the one list, checked in code.
//
// - The state as anyone who may manage the event reads it, REQUEST_STATES:
//   none, asked, being written, being sent (marked for sending, its count
//   not yet written) and sent. A withdrawn or declined request reads as none
//   with its closed reason, words written plainly when it closed.
// - DECLINE_REASONS: the fixed sentences LCA's senders choose from when they
//   decline a request. No free text, so a decline carries only words LCA
//   chose (change F, open choice F).
// - The refusals of the requests' endpoint, each saying that nothing was
//   saved, and the plain line for why an event cannot be asked for.
// Pure, so the site, the server and the tests can read it. The
// scheduled-jobs worker does not import it: the email it sends when a
// request's announcement has gone has its words in
// functions/utils/email.ts. test/unit/mail-event-facts.test.ts and
// test/unit/announce-requests.test.ts hold it.

import { formatDate, zonedParts } from '../format/date'

/** Asked, being written, sent, withdrawn by the representative, or declined by LCA. */
export const ANNOUNCE_REQUEST_STATUSES = ['asked', 'being_written', 'sent', 'withdrawn', 'declined'] as const
export type AnnounceRequestStatus = (typeof ANNOUNCE_REQUEST_STATUSES)[number]

/**
 * A request's state as the event's managers read it: none (never asked, or withdrawn or declined, with the reason),
 * asked, being written, being sent (its letter marked for sending, the count not written yet), or sent.
 */
export const REQUEST_STATES = ['none', 'asked', 'being_written', 'being_sent', 'sent'] as const
export type RequestState = (typeof REQUEST_STATES)[number]

/** The sentences LCA's senders choose from when they decline a request: words LCA chose, never typed. */
export const DECLINE_REASONS = [
  'LCA cannot announce this event.',
  'LCA has already announced this event.',
  "The event's details need fixing first. Change them, then ask again.",
  'This event is over.',
] as const
export type DeclineReason = (typeof DECLINE_REASONS)[number]

/** The decline email's subject and heading, naming the event (S3 of the letter page plan). */
export const declinedSubject = (eventName: string): string => `LCA will not announce ${eventName}`
/** Its first line; the reason follows it, word for word as the event page shows it. */
export const declinedLine = (eventName: string): string => `Your request for LCA to announce ${eventName} was declined.`
/** Its footer: why the person gets it. */
export const DECLINED_FOOTER = 'You get this because you asked LCA to announce this event.'

/** Whether a text is one of DECLINE_REASONS exactly. */
export const isDeclineReason = (text: unknown): text is DeclineReason => typeof text === 'string' && (DECLINE_REASONS as readonly string[]).includes(text)

const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** A stored time (UTC, as datetime('now') writes it) as its Central day in full words: "Saturday, January 9, 2027"; '' for one not read. */
export function longDay(stored: string | number | Date): string {
  const parts = zonedParts(stored, { stored: 'utc' })
  if (!parts) return ''
  const weekday = WEEKDAYS_LONG[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()]
  return `${weekday}, ${MONTHS_LONG[parts.month - 1]} ${parts.day}, ${parts.year}`
}

/** A stored time as its short Central day with the year: "Sat, Jan 9, 2027". */
export const shortDay = (stored: string): string => formatDate(stored, { year: true, stored: 'utc' })

/** The closed reason written when a manager withdraws a request, on the Central day it was withdrawn. */
export const withdrawnReason = (nowMs: number): string => `This request was withdrawn on ${longDay(nowMs)}.`

/** "1 person" or "412 people". */
export const peopleWords = (count: number): string => `${count.toLocaleString('en-US')} ${count === 1 ? 'person' : 'people'}`

/** The words for the request's state, as the status line draws them. */
export const BEING_WRITTEN_WORDS = 'Being written'
export const BEING_SENT_WORDS = 'Being sent'
/** A request whose announcement was marked but reached no one: it ended because the event passed, was stopped, or nothing went. */
export const SENT_TO_NO_ONE_WORDS = 'This announcement went to no one. LCA will look into it.'
export const askedWords = (askedAt: string): string => `Asked on ${shortDay(askedAt)}`
export const sentWords = (count: number, sentAt: string): string => `Sent to ${peopleWords(count)} on ${shortDay(sentAt)}`

/** The one line for a request's state, or null for none with no reason. */
export function requestStateWords(read: { state: RequestState; askedAt?: string | null; sentCount?: number | null; sentAt?: string | null; closedReason?: string | null }): string | null {
  switch (read.state) {
    case 'asked':
      return read.askedAt ? askedWords(read.askedAt) : 'Asked'
    case 'being_written':
      return BEING_WRITTEN_WORDS
    case 'being_sent':
      return BEING_SENT_WORDS
    case 'sent':
      if (!read.sentCount || !read.sentAt) return SENT_TO_NO_ONE_WORDS
      return sentWords(read.sentCount, read.sentAt)
    case 'none':
      return read.closedReason && read.closedReason.trim() !== '' ? read.closedReason : null
  }
}

/** The row's columns the state is read from. */
export interface RequestStateRow {
  status: string
  sent_count: number | null
}

/** The state a stored request reads as: a sent request with no count yet is being sent; a closed one reads as none. */
export function requestStateOf(row: RequestStateRow | null): RequestState {
  if (!row) return 'none'
  if (row.status === 'asked') return 'asked'
  if (row.status === 'being_written') return 'being_written'
  if (row.status === 'sent') return row.sent_count === null ? 'being_sent' : 'sent'
  return 'none'
}

/** Why an event cannot be asked for now, as a plain line: the keys of WHY_NOT. */
export type AskFault = 'awaitingApproval' | 'hidden' | 'past' | 'gone' | 'unusable' | 'full' | 'open'

/** The plain line for each, which the event pages show beside the button (change G). */
export const WHY_NOT: Record<AskFault, string> = {
  awaitingApproval: 'LCA has to approve this event before it can be announced.',
  hidden: 'This event is hidden on the site.',
  past: 'This event is over.',
  gone: 'This event no longer exists.',
  unusable: "This event's details cannot be used: check its name and its dates.",
  full: 'This event has already had two announcements, the most it may have.',
  open: 'This event already has a request open.',
}

/** A refusal of a request in words that say nothing was saved. */
const nothingSaved = (words: string): string => `${words} Nothing was saved.`

/** The 409 for asking about an event that cannot be asked for now. */
export const askRefusalWords = (fault: AskFault): string => nothingSaved(WHY_NOT[fault])

/** The 400 for a partner listing named for a request (change F, open choice B): only a tournament has someone who manages it. */
export const LISTING_ASK_WORDS = 'Only a tournament on this site can be asked for. Nothing was saved.'
/** The 400 for a request that names no tournament, or names one the wrong way. */
export const NO_EVENT_ASK_WORDS = 'That event was not found. Nothing was saved.'
/** The 400 for a draft whose words are empty or the untouched starter. */
export const EMPTY_DRAFT_WORDS = 'Write the announcement under its headings before you save it. Nothing was saved.'
/** The 409 for a save once LCA has started on the announcement. */
export const STARTED_WORDS = 'LCA has started on this announcement, so it cannot be changed here. Nothing was saved.'
/** The 409 for a save or a withdrawal of a request that is closed. */
export const CLOSED_WORDS = 'This request is closed, so it cannot be changed. Nothing was saved.'
/** The 409 for a save made from an older read. */
export const CHANGED_WORDS = 'This request was saved somewhere else after you opened it, so your words were not saved.'
/** The 429 for too many requests opened from one account in an hour (a save is not counted). */
export const ASK_BUSY_WORDS = 'Too many requests from this account. Try again in an hour. Nothing was saved.'
/** The 503 when requests cannot be counted now (the shared rate limiter has no key). */
export const ASK_CANNOT_NOW_WORDS = 'Requests cannot be taken right now. Try again later. Nothing was saved.'
/** The 409 for a withdrawal once LCA has started on the announcement: only LCA's senders may decline it then. */
export const STARTED_NO_WITHDRAW_WORDS = 'LCA has started on this announcement, so it cannot be withdrawn here. Nothing was saved.'
/** The 400 for a decline whose reason is not one of DECLINE_REASONS. */
export const DECLINE_REASON_WORDS = 'Choose one of the reasons offered. Nothing was saved.'
/** The 409 for a Start from a request that is no longer waiting, or was saved after it was read. */
export const REQUEST_NOT_WAITING_WORDS = 'This request was changed, withdrawn or started by someone else, so no letter was started. Nothing was saved.'
