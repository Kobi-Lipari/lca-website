// domain/mail/notDelivered.ts
//
// The Not delivered list (decision 107): the addresses mail no longer goes to, counted from the cutover to Amazon SES,
// when pull request 152 went live (Friday, November 27, 2026, 9:29 PM CST, decision 84). Shared by the two endpoints
// under functions/api/admin/mail/not-delivered and the panel on Group email, so the start and the words cannot drift.
import { sendAtWords } from './sendLater'

/** When the list starts, as the database writes a time (UTC): Friday, November 27, 2026, 9:29 PM CST. */
export const NOT_DELIVERED_SINCE = '2026-11-28 03:29:00'

/** Why an address is on the list: a mailbox that does not exist, an LCA admin's stop, or a spam report. */
export const NOT_DELIVERED_REASONS = ['bounce', 'admin', 'complaint'] as const
export type NotDeliveredReason = (typeof NOT_DELIVERED_REASONS)[number]

/** The reasons Clear may take away: a stop on the address itself. A spam report is the person's own choice and stays. */
export const CLEARABLE_REASONS: readonly NotDeliveredReason[] = ['bounce', 'admin']

/** Above this share of bounced messages Amazon reviews the account, and above the next it may pause sending (per cent). */
export const AMAZON_REVIEW_PERCENT = 5
export const AMAZON_PAUSE_PERCENT = 10

/** The bounce rate as a percentage with one decimal, or null before any message has gone. */
export function bounceRatePercent(bounces: number, sent: number): number | null {
  if (!Number.isFinite(sent) || sent <= 0 || !Number.isFinite(bounces) || bounces < 0) return null
  return Math.round((bounces / sent) * 1000) / 10
}

/** A time the database wrote ("YYYY-MM-DD HH:MM:SS", UTC) in Central words, "Friday, November 27, 2026 at 9:29 PM"; null for one not in form. */
export function storedTimeWords(stored: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}):\d{2}$/.exec(stored)
  return m ? sendAtWords(`${m[1]}:00`)?.when ?? null : null
}
