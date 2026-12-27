// domain/mail/keptMail.ts
//
// The words for mail set off by a person's action that did not go, shared by
// the code that writes the activity row (functions/utils/mail/kept.ts) and
// the activity log that shows it. Pure: no database, no clock.
//
// A row of the log names the kind of email, its subject, why it did not go,
// how many sends were made, and the address with most of it hidden
// (hiddenAddress), never the full address. The words are written with the
// row, so the log shows them as they were.

/** The kinds of email that are kept and tried again when the service turns them away for a passing reason. */
export const KEPT_KINDS = [
  'registration_confirmation',
  'membership_confirmation',
  'waitlist_offer',
  'support_reply',
  'support_ticket',
  'support_note',
  'refund_note',
  'reminder',
] as const

export type KeptKind = (typeof KEPT_KINDS)[number]

/** Each kind as the activity log names it. */
export const KEPT_KIND_WORDS: Record<KeptKind, string> = {
  registration_confirmation: 'Registration confirmation',
  membership_confirmation: 'Membership confirmation',
  waitlist_offer: 'Waitlist spot offer',
  support_reply: 'Reply to a support message',
  support_ticket: 'New support message',
  support_note: 'Support follow-up',
  refund_note: 'Refund note to the organizers',
  reminder: 'Event reminder',
}

/**
 * Why an email finally did not go. A verdict on the address is not among them: such an email is neither kept nor
 * written down, since nothing may store or tell anyone that a mailbox is refused (addressRefused in
 * functions/utils/mail/outcome.ts).
 * - refused: the service refused this email, and another try would meet the same answer.
 * - unknown: no clear answer came, so the email may have gone. It is not sent again, so nobody gets it twice.
 * - still_refused: the service turned it away for a passing reason at every try.
 */
export const NOT_SENT_REASONS = ['refused', 'unknown', 'still_refused'] as const

export type NotSentReason = (typeof NOT_SENT_REASONS)[number]

export const NOT_SENT_WORDS: Record<NotSentReason, string> = {
  refused: 'The mail service refused it.',
  unknown: 'No clear answer came, so it may have gone. It was not sent again.',
  still_refused: 'The mail service turned it away at every try.',
}

/** The address with most of it hidden: its first letter, then the domain, as "p***@example.org". */
export function hiddenAddress(address: string): string {
  const at = address.lastIndexOf('@')
  if (at < 1) return '***'
  return `${address[0]}***${address.slice(at)}`
}

/** One activity row's detail in words, as the log shows it: "Registration confirmation to p***@example.org: ..." */
export function notSentWords(kind: KeptKind, to: string, reason: NotSentReason, tries: number): string {
  const times = tries > 1 ? ` Tried ${tries} times.` : ''
  return `${KEPT_KIND_WORDS[kind]} to ${to}: ${NOT_SENT_WORDS[reason]}${times}`
}

/** The detail an activity row of an email not sent carries: the kind, the hidden address, the reason, the tries and the words. */
export function notSentDetail(kind: KeptKind, address: string, reason: NotSentReason, tries: number) {
  const to = hiddenAddress(address)
  return { kind, to, reason, tries, words: notSentWords(kind, to, reason, tries) }
}
