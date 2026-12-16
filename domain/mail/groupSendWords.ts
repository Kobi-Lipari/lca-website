// domain/mail/groupSendWords.ts
//
// The plain words a person reads after a group send they started: "Email all
// entrants" on an event's page, and the email to everyone waiting for an
// event's registration to open, which the activity log shows; and what Group
// email's Stop did. Shared by the server and the page, so both say the same.

export interface GroupSendCounts {
  sent: number
  failed: number
  /** Not sent yet, and still to be sent by a later run. */
  left: number
}

/** When the addresses still to go are sent, by which send it is. */
export type LeftWhen = 'minutes' | 'morning'

/** When what is left goes, as the sender reads it right after the send: for one address, then for more. */
const LEFT_NOW: Record<LeftWhen, [string, string]> = {
  minutes: ['It goes out within the next few minutes.', 'They go out within the next few minutes.'],
  morning: ["It goes out with the next morning's reminders.", "They go out with the next morning's reminders."],
}

/** The same, as the activity log reads it later, when it may long since have gone. */
const LEFT_PAST: Record<LeftWhen, string> = {
  minutes: 'to go out a few minutes later.',
  morning: "for the next morning's reminders.",
}

/**
 * "Sent to 41. 2 could not be sent." with, when some are still to go, how many and when they go. The activity log
 * asks for `past`, since its row is written once and read long after.
 */
export function groupSendWords(counts: GroupSendCounts, leftWhen: LeftWhen = 'minutes', tense: 'now' | 'past' = 'now'): string {
  const parts: string[] = []
  if (counts.sent > 0) parts.push(`Sent to ${counts.sent}.`)
  else parts.push(counts.left > 0 && tense === 'now' ? 'Nothing sent yet.' : 'Nothing was sent.')
  if (counts.failed > 0) parts.push(`${counts.failed} could not be sent.`)
  if (counts.left > 0) {
    const one = counts.left === 1
    parts.push(tense === 'now'
      ? `${counts.left} still to go. ${LEFT_NOW[leftWhen][one ? 0 : 1]}`
      : `${counts.left} ${one ? 'was' : 'were'} left ${LEFT_PAST[leftWhen]}`)
  }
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

/**
 * What Group email's Stop did, as its status line says it: how many had been sent it before the stop, and how many
 * were not ("Stopped. 12 people were sent it. 30 were not.").
 */
export function groupStopWords(counts: { stopped: number; sent: number }): string {
  const got = counts.sent === 1 ? '1 person was sent it.' : `${counts.sent} people were sent it.`
  const missed = counts.stopped === 1 ? '1 was not.' : `${counts.stopped} were not.`
  return `Stopped. ${got} ${missed}`
}
