// src/areas/admin/newsletter/laterWords.ts
//
// The newsletter page's words for sending later (ws16-sending-next.md, Part 1,
// "The words on the page"), and the small reckoning of times they need. Every
// time is read in Central time through domain/mail/sendLater.ts, the same rules
// the server and the scheduled-jobs worker use, so the page and the server
// never name a different day. A date always carries its weekday, a time reads
// "9:00 AM", and no sentence says "we".
//
// Pure: the caller gives "now", and nothing here reads the clock or a row.

import { CLOSE_MINUTES, GIVE_UP_HOURS, NOT_SENT_YET_MINUTES, centralDayTime, fromSendAt, sendAtWords, suggestNext, type SuggestedTime } from '@domain/mail/sendLater'
import { zonedParts } from '@domain/format/date'
import type { ApiNewsletterLater } from '@/lib/api'
import { NEWSLETTER_KIND_WORDS, type KindWords } from './kindWords'

const LONG_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

const MINUTE_MS = 60_000
const DAY_FORM = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_FORM = /^([01]\d|2[0-3]):([0-5]\d)$/
const pad = (n: number) => String(n).padStart(2, '0')

/** A time as the table keeps its times (UTC, in the form datetime('now') writes), as an instant; NaN for anything else. */
export function storedMs(stored: string): number {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(stored)) return Number.NaN
  return Date.parse(`${stored.replace(' ', 'T')}Z`)
}

/** The weekday of a day "YYYY-MM-DD", 0 for Sunday; null for one not in form. */
function weekdayOf(day: string): { weekday: number; year: number; month: number; date: number } | null {
  const m = DAY_FORM.exec(day)
  if (!m) return null
  const [year, month, date] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(year, month - 1, date))
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== date) return null
  return { weekday: d.getUTCDay(), year, month, date }
}

/** "9:00 AM" from a time "09:00" on the 24-hour clock; null for one not in form. */
export function clockWords(time: string): string | null {
  const m = TIME_FORM.exec(time)
  if (!m) return null
  const hour = Number(m[1])
  return `${hour % 12 === 0 ? 12 : hour % 12}:${m[2]} ${hour < 12 ? 'AM' : 'PM'}`
}

/** "Monday, December 7, 2026" from a day "2026-12-07", or without the year; null for a day that does not exist. */
export function dayWords(day: string, withYear = true): string | null {
  const d = weekdayOf(day)
  if (!d) return null
  return `${LONG_WEEKDAYS[d.weekday]}, ${LONG_MONTHS[d.month - 1]} ${d.date}${withYear ? `, ${d.year}` : ''}`
}

/** "Monday, December 7 at 9:00 AM" for a day and a time as the boxes hold them; null when either cannot be read. */
export function dayTimeWords(day: string, time: string): string | null {
  const on = dayWords(day, false)
  const at = clockWords(time)
  return on && at ? `${on} at ${at}` : null
}

/** The button that gives the time: it says exactly what it does, "Schedule for Monday, December 7 at 9:00 AM". */
export function scheduleButtonWords(day: string, time: string, changing = false): string {
  const when = dayTimeWords(day, time)
  if (!when) return changing ? 'Change the time' : 'Schedule it'
  return changing ? `Change to ${when}` : `Schedule for ${when}`
}

/** Today's Central day, "2026-12-01", the earliest the day box lets a person pick. */
export function todayCentral(nowMs: number): string {
  const p = zonedParts(nowMs)
  return p ? `${p.year}-${pad(p.month)}-${pad(p.day)}` : ''
}

/** What the boxes are filled with: the next date in the same place in the month as the last newsletter sent (decision 88), or none. */
export function suggestedTime(lastSentAt: string | null | undefined, nowMs: number): SuggestedTime | null {
  if (!lastSentAt) return null
  const ms = storedMs(lastSentAt)
  return Number.isFinite(ms) ? suggestNext(ms, nowMs) : null
}

/** The line beside the boxes when the clocks skip the last send's time on the day offered, and 3:00 AM is filled in. */
export const CLOCK_SKIPPED = 'The clocks go forward an hour that night, so 3:00 AM is filled in.'

/** A letter's time read for the boxes: its Central day and time, or null. */
export const boxesOf = (sendAt: string) => centralDayTime(sendAt)

/** Where a scheduled letter's time stands at `nowMs`, by its time alone: open for changes, closed, past its time. */
export type LaterPhase = 'open' | 'closed' | 'due'

export function phaseAt(sendAt: string, nowMs: number): LaterPhase | null {
  const ms = fromSendAt(sendAt)
  if (!Number.isFinite(ms)) return null
  if (nowMs >= ms) return 'due'
  return nowMs >= ms - CLOSE_MINUTES * MINUTE_MS ? 'closed' : 'open'
}

/**
 * Whether a save of a letter with this time would be refused as closed for changes (rule 8): from CLOSE_MINUTES before
 * its time until GIVE_UP_HOURS after it, as the server's own save refuses it.
 */
export function closedForSaving(sendAt: string, nowMs: number): boolean {
  const ms = fromSendAt(sendAt)
  return Number.isFinite(ms) && nowMs >= ms - CLOSE_MINUTES * MINUTE_MS && nowMs <= ms + GIVE_UP_HOURS * 60 * MINUTE_MS
}

/** The instants the page's words change at for a letter with this time: when it closes, its time, and 15 minutes past it. */
export function turnsAt(sendAt: string): number[] {
  const ms = fromSendAt(sendAt)
  if (!Number.isFinite(ms)) return []
  return [ms - CLOSE_MINUTES * MINUTE_MS, ms, ms + NOT_SENT_YET_MINUTES * MINUTE_MS]
}

/** The head's line: "Scheduled for Monday, December 7, 2026 at 9:00 AM by Player One". */
export function scheduledWords(sendAt: string, by: string | null): string {
  const when = sendAtWords(sendAt)?.when
  const lead = when ? `Scheduled for ${when}` : 'Scheduled'
  return by ? `${lead} by ${by}` : lead
}

/** The bar's short form, on two lines there: "Sends" over "Mon, Dec 7 at 9:00 AM". */
export function shortWhen(sendAt: string): string {
  const parts = centralDayTime(sendAt)
  const d = parts ? weekdayOf(parts.day) : null
  const at = parts ? clockWords(parts.time) : null
  if (!parts || !d || !at) return ''
  return `${SHORT_WEEKDAYS[d.weekday]}, ${SHORT_MONTHS[d.month - 1]} ${d.date} at ${at}`
}

/** Before it closes (rule 8): "It can be changed until 8:50 AM." */
export function changeableUntil(sendAt: string): string {
  const words = sendAtWords(sendAt)
  return words ? `It can be changed until ${words.closes}.` : ''
}

/** In the last 10 minutes (rule 8): "Going at 9:00 AM as it stands. To change it, change the time." */
export function goingAsItStands(sendAt: string): string {
  const words = sendAtWords(sendAt)
  return words ? `Going at ${words.time} as it stands. To change it, change the time.` : ''
}

/** From its time until a run picks it up: "It goes out within 5 minutes of 9:00 AM." */
export function goingNow(sendAt: string): string {
  const words = sendAtWords(sendAt)
  return words ? `It goes out within 5 minutes of ${words.time}.` : ''
}

/**
 * Words typed in the last 10 minutes, which the page does not try to save, or a save the server refused as closed: the
 * saved line says this alone, since the head's line already says it goes as it stands and how to change it.
 */
export const CLOSED_NOT_SAVED = 'Your latest changes are not saved.'

/** "Send now" in the last 10 minutes with words typed since it closed: what goes, and why those words do not. */
export const CLOSED_SEND_NOW = 'The letter is closed for changes, so these words were not saved and the letter as scheduled goes now.'

/** Rule 15, before its time: the same words as the last one sent. */
export function sameWordsBefore(sendAt: string): string {
  const words = sendAtWords(sendAt)
  const by = words ? ` by ${words.closes}` : ' before its time'
  return `This letter has the same words as the last one sent. If it is not changed${by}, it will not be sent and becomes a draft.`
}

/** Rule 15, in the last 10 minutes: it will be held at its time unless the time is changed and the words with it. */
export function sameWordsClosed(sendAt: string): string {
  const words = sendAtWords(sendAt)
  const at = words ? ` at ${words.time}` : ''
  return `This letter has the same words as the last one sent, so${at} it will not be sent and becomes a draft. To change it, change the time.`
}

/** Rule 15, in the last 10 minutes, for words the letter started with: held at its time unless the time is changed and the words with it. */
export function startedWordsClosed(sendAt: string): string {
  const words = sendAtWords(sendAt)
  const at = words ? ` at ${words.time}` : ''
  return `This letter has the same words it started with, so${at} it will not be sent and becomes a draft. To change it, change the time.`
}

/** Rule 16, in the Send's window: warned, never refused. */
export const SAME_AS_LAST = 'This letter has the same words as the last newsletter sent.'
export const SAME_AS_LAST_LATER = 'This letter has the same words as the last newsletter sent. If its words are not changed by 10 minutes before its time, it will not be sent.'
/** Rules 13 and 16: the words the letter was given at its Start (or a starter untouched, or none), which the worker holds as unchanged. */
export const SAME_AS_STARTED = 'This letter has the same words it started with.'
export const SAME_AS_STARTED_LATER = 'This letter has the same words it started with. If they are not changed by 10 minutes before its time, it will not be sent.'
export const SENT_RECENTLY = 'Another newsletter went out in the last 12 hours.'

/** "Scheduled by Player One on Monday, November 23, 2026", from when the time was given, a stored UTC time. */
export function scheduledByWords(by: string | null, scheduledAt: string): string {
  const p = zonedParts(scheduledAt, { stored: 'utc' })
  const on = p ? dayWords(`${p.year}-${pad(p.month)}-${pad(p.day)}`) : null
  const who = by ?? 'someone whose account is gone'
  return on ? `Scheduled by ${who} on ${on}` : `Scheduled by ${who}`
}

/** What the bar says once a time is given, changed or taken away. */
export function scheduledSaid(sendAt: string, changed: boolean): string {
  const when = sendAtWords(sendAt)?.when
  if (!when) return changed ? 'The time was changed.' : 'Scheduled.'
  const closes = sendAtWords(sendAt)?.closes
  return changed ? `The time is now ${when}.` : `Scheduled for ${when}. It can be changed and tested until ${closes}.`
}
export const STOPPED_SAID = 'It will not be sent. It is a draft again.'

/** The chooser's words while the letter on the page holds a time (decision 56, answer 3). */
export function chooserScheduled(sendAt: string): string {
  const when = sendAtWords(sendAt)?.when
  return `This letter is scheduled${when ? ` for ${when}` : ''}. A new letter can be started once it has gone, or after "Do not send it".`
}

/** Who a letter goes to, in the question's one line, from what is stored or chosen: typed addresses named by count alone when they are not shown. */
export function keptLine(listCount: number, alsoEnded: boolean, extras: number, shown: boolean, words: KindWords = NEWSLETTER_KIND_WORDS): string {
  const more: string[] = []
  if (alsoEnded) more.push('past members')
  if (extras > 0) {
    const kind = shown ? 'extra' : 'typed'
    more.push(extras === 1 ? `1 ${kind} address` : `${extras.toLocaleString('en-US')} ${kind} addresses`)
  }
  const list = `${listCount.toLocaleString('en-US')} on ${words.list}`
  return more.length === 0 ? list : `${listCount.toLocaleString('en-US')} on the list, plus ${more.join(' and ')}`
}

/** Said when the boxes are not both filled, or the day is before today, before anything is asked of the server. */
export const PICK_BOTH = 'Pick a day and a time.'
export const PICK_LATER_DAY = 'Pick today or a later day.'

/** Why the boxes cannot be sent as they are, or null: the server says the rest in its own words. */
export function boxesRefusal(day: string, time: string, minDay: string): string | null {
  if (day === '' || time === '') return PICK_BOTH
  if (minDay !== '' && day < minDay) return PICK_LATER_DAY
  return null
}

/**
 * The words under the scheduled line, by where its time stands now: one sentence, or two with the same words' warning,
 * the last one sent named before the words it started with when both are so.
 */
export function laterNote(later: ApiNewsletterLater, nowMs: number): string {
  const sendAt = later.schedule?.sendAt
  if (!sendAt) return ''
  if (later.status === 'not_sent_yet') return later.heldReason ?? ''
  const phase = phaseAt(sendAt, nowMs)
  if (phase === 'due') return later.heldReason ?? goingNow(sendAt)
  if (phase === 'closed') return later.sameAsLastSent ? sameWordsClosed(sendAt) : later.sameAsStarted ? startedWordsClosed(sendAt) : goingAsItStands(sendAt)
  return later.sameAsLastSent ? sameWordsBefore(sendAt) : later.sameAsStarted ? SAME_AS_STARTED_LATER : changeableUntil(sendAt)
}
