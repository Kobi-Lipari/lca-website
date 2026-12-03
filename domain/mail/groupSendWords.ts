// domain/mail/groupSendWords.ts
//
// The plain words a person reads after a group send they started: "Email all
// entrants" on an event's page, and the email to everyone waiting for an
// event's registration to open, which the activity log shows. Shared by the
// server and the page, so both say the same.

export interface GroupSendCounts {
  sent: number
  failed: number
  /** Not sent yet, and still to be sent by a later run. */
  left: number
}

/** When the addresses still to go are sent, by which send it is. */
export type LeftWhen = 'minutes' | 'morning'

const LEFT_WHEN_WORDS: Record<LeftWhen, string> = {
  minutes: 'They go out within the next few minutes.',
  morning: "They go out with the next morning's reminders.",
}

/** "Sent to 41. 2 could not be sent." with, when some are still to go, how many and when they go. */
export function groupSendWords(counts: GroupSendCounts, leftWhen: LeftWhen = 'minutes'): string {
  const parts: string[] = []
  if (counts.sent > 0) parts.push(`Sent to ${counts.sent}.`)
  else parts.push(counts.left > 0 ? 'Nothing sent yet.' : 'Nothing was sent.')
  if (counts.failed > 0) parts.push(`${counts.failed} could not be sent.`)
  if (counts.left > 0) parts.push(`${counts.left} still to go. ${LEFT_WHEN_WORDS[leftWhen]}`)
  return parts.join(' ')
}

/** How long a second press of the same message is refused, and how many sends one person may start for one event in a day. */
export const SAME_MESSAGE_MINUTES = 10
export const ENTRANT_SENDS_PER_DAY = 5

/** Why a press of "Send announcement" was refused, in the words the page shows. */
export const ENTRANT_SEND_REFUSED_WORDS = {
  sending: "An email to this event's entrants is still going out. Wait for it to finish before sending another.",
  same: `This same email went to this event's entrants in the last ${SAME_MESSAGE_MINUTES} minutes, so it was not sent again.`,
  cap: `You have started ${ENTRANT_SENDS_PER_DAY} emails to this event's entrants in the last 24 hours, the most allowed. You can send another once 24 hours have passed since the first of them.`,
} as const

export type EntrantSendRefusal = keyof typeof ENTRANT_SEND_REFUSED_WORDS
