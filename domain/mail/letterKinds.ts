// domain/mail/letterKinds.ts
//
// The two kinds of letter the Newsletter page's endpoints, the engine's list
// helpers and the scheduled-jobs worker serve (WS16 part 3, change A,
// decision 96): the LCA newsletter, and a club tournament announcement,
// which goes on LCA tournament email. Each kind is one list; a request names
// its kind with ?kind=, and no kind is the newsletter, so every request made
// before the kinds is answered as it was. LIST_KINDS in ./lists says what a
// list is in mail_lists.kind and is another thing; this map has its own
// name. Pure, so the site, the server and the worker can all read it.
// test/unit/mail-letter-kinds.test.ts holds it.

import { LIST_SENDERS } from './addresses'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from './lists'
import { GIVE_UP_HOURS } from './sendLater'

/** The kinds of letter, as ?kind= names them: the newsletter, and a club tournament announcement. */
export const LETTER_KINDS = ['newsletter', 'tournament'] as const
export type LetterKind = (typeof LETTER_KINDS)[number]

/** The kind a request that names none is: the newsletter. */
export const DEFAULT_LETTER_KIND: LetterKind = 'newsletter'

/** Each kind's list. */
export const LETTER_KIND_LISTS: Readonly<Record<LetterKind, string>> = {
  newsletter: NEWSLETTER_LIST_ID,
  tournament: TOURNAMENTS_LIST_ID,
}

/** The kind a list's letters are, or null for a list that is neither. */
export function kindOfList(listId: string): LetterKind | null {
  return LETTER_KINDS.find((kind) => LETTER_KIND_LISTS[kind] === listId) ?? null
}

/**
 * The kind the query's ?kind= values name, as URLSearchParams.getAll gives them: none is the newsletter; one value
 * must be a kind's own name exactly. Null for anything else, two values among it.
 */
export function parseLetterKind(values: readonly string[]): LetterKind | null {
  if (values.length === 0) return DEFAULT_LETTER_KIND
  if (values.length > 1) return null
  return LETTER_KINDS.find((kind) => kind === values[0]) ?? null
}

/**
 * Whether a list has a sender written in LIST_SENDERS. A list with none sends nothing: no test, no send, no time given,
 * and the worker's later phase waits. Both kinds' lists have one since change C wrote LCA tournament email's; the guard
 * stays for any list added later.
 */
export function listHasSender(listId: string): boolean {
  return LIST_SENDERS[listId] !== undefined
}

/**
 * The 409 for a tournament announcement asked of Group email's tab or of a test to a typed address (change C): an
 * announcement is drawn in its own look from its event's facts, which only the Newsletter page's letter carries.
 */
export const TOURNAMENT_FROM_PAGE_WORDS = 'Not sent: tournament announcements are sent from the Newsletter page, started from an event.'

/** The 400 for a Start from a starter of the other kind of letter (change D): STARTER_KINDS in ./letter. */
export const STARTER_OTHER_KIND_WORDS = 'This starter is for another kind of letter. Nothing was saved.'

/** The 400 for a ?kind= that names no kind. */
export const UNKNOWN_KIND_WORDS = 'Unknown kind of letter. Use newsletter or tournament.'

/** The 409 for a send or a test asked on a list with no sender. */
export const NO_SENDER_WORDS = 'Not sent: this kind of letter cannot be sent yet.'

/** The 409 for a time given to a letter on a list with no sender. */
export const NO_SENDER_SCHEDULE_WORDS = 'Not scheduled: this kind of letter cannot be sent yet.'

/** Why a due letter on a list with no sender waits, as the worker writes it to held_reason and its run. */
export const NO_SENDER_WAITING_WORDS = 'Not sent yet: this kind of letter cannot be sent yet. It is tried again every 5 minutes.'

/** Why a letter on a list with no sender became a draft again at the give-up time, in place of the plain too-late words. */
export const NO_SENDER_HELD_WORDS = `Not sent: this kind of letter cannot be sent yet, and it could not go out within ${GIVE_UP_HOURS} hours of its time.`
