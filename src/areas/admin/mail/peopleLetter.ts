// src/areas/admin/mail/peopleLetter.ts
//
// The words and small rules of the Email page's letter to chosen people (PeopleLetter.tsx) that need no screen: who it
// goes to in one line, what Review and send asks, what holds a send or a test back, and a picked Central day and time
// made the text POST /api/admin/campaigns takes as sendAt, by the same rules the server checks it with
// (domain/mail/sendLater.ts), and the send list the people picker and Group email both count. Pure: the caller gives
// "now".

import { centralInstant, checkSendAt, timeRefusalWords } from '@domain/mail/sendLater'
import { ApiError, type ApiCampaignRecipient } from '@/lib/api'

const count = (n: number) => n.toLocaleString('en-US')

/** The id a typed address carries in the send list, so it is told apart from a member's. */
const TYPED_PREFIX = 'ext:'

/** The send list: the members picked by name, then the typed addresses that are not theirs. */
export function sendList(picked: readonly ApiCampaignRecipient[], typed: readonly string[]): ApiCampaignRecipient[] {
  const members = [...picked]
  const onList = new Set(members.map((r) => r.email.toLowerCase()))
  const extra = typed.filter((e) => !onList.has(e)).map((e) => ({ id: `${TYPED_PREFIX}${e}`, email: e, full_name: e }))
  return [...members, ...extra]
}

/** Whether a row of the send list is a typed address rather than a member. */
export function isTyped(row: ApiCampaignRecipient): boolean {
  return row.id.startsWith(TYPED_PREFIX)
}

/** Who the letter goes to, in one line: "3 members picked by name and 2 typed addresses". */
export function whoWords(members: number, typed: number): string {
  const parts: string[] = []
  if (members > 0) parts.push(`${count(members)} ${members === 1 ? 'member' : 'members'} picked by name`)
  if (typed > 0) parts.push(`${count(typed)} typed ${typed === 1 ? 'address' : 'addresses'}`)
  return parts.length === 0 ? 'Nobody yet' : parts.join(' and ')
}

/**
 * Said beside who a letter goes to while it has typed addresses: the page finds members by name alone and cannot tell
 * whether a typed address is a member's, so it claims no exact number; the server sends each person once.
 */
export const TWICE_ONCE = 'Anyone on the list twice gets it once.'

/** Review and send's question in words of this letter (SendQuestion.tsx `letter`). */
export const PEOPLE_QUESTION = {
  goesTo: 'the people in To',
  cannotTakeBack: 'A sent email cannot be taken back.',
  laterNote: 'Until then, its time can be changed, or it can be stopped. It closes for changes 10 minutes before its time.',
} as const

/** What holds Review and send back, in words, or null when it may ask. */
export function sendHeldWords(subject: string, bodyHtml: string, people: number): string | null {
  const noSubject = subject.trim() === ''
  const noWords = !hasWords(bodyHtml)
  if (noSubject && noWords) return 'Add a subject and write the letter before sending.'
  if (noSubject) return 'Add a subject before sending.'
  if (noWords) return 'Write the letter before sending.'
  if (people === 0) return 'Add at least one person in To before sending.'
  return null
}

/** What holds a test back, in words, or null when it may go. */
export function testHeldWords(subject: string, bodyHtml: string, ownEmail: string): string | null {
  if (subject.trim() === '' || !hasWords(bodyHtml)) return 'Add a subject and write the letter before sending a test.'
  if (ownEmail === '') return 'Your account has no email address, so no test can be sent.'
  return null
}

/** Whether a letter holds any words: the editor's empty letter is an empty paragraph. */
export function hasWords(bodyHtml: string): boolean {
  return bodyHtml.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() !== '' || /<hr\b/i.test(bodyHtml)
}

/** A picked Central day and time as POST and PUT take it, or why it cannot be, in words. */
export type PickedTime = { ok: true; sendAt: string } | { ok: false; words: string }

/**
 * A Central day "YYYY-MM-DD" and time "HH:MM" made send_at's text by centralInstant, then checked as the server checks
 * it (checkSendAt): more than 10 minutes ahead and within a year. The refusal is the same words the server would give.
 */
export function pickedTime(day: string, time: string, nowMs: number): PickedTime {
  const instant = centralInstant(day, time, nowMs)
  if (!instant.ok) return { ok: false, words: timeRefusalWords(instant.refusal) }
  const checked = checkSendAt(instant.sendAt, nowMs)
  return checked.ok ? { ok: true, sendAt: checked.sendAt } : { ok: false, words: checked.words }
}

/** Why a call failed, in the server's words where it gave some, else `fallback`. */
export function refusalWords(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.message ? err.message : err instanceof Error && err.message ? err.message : fallback
}

/** What the page says once a letter is stopped, when the server gives no words of its own. */
export const STOPPED_LINE = 'Stopped. It will not be sent.'
