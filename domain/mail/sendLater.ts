// domain/mail/sendLater.ts
//
// The rules of sending the newsletter later that need no database and no
// clock (ws16-sending-next.md, Part 1, rules 10, 11, 13 and 25). Pure: the
// caller gives "now", and nothing here reads or writes a row. The schedule
// endpoint, the five-minute worker and the page all read it.
//
// - centralInstant makes a typed Central day and time ("2026-12-07",
//   "09:00") an instant. lcaTimeToMs refuses nothing: for 2:30 AM on
//   Sunday, March 14, 2027, when the clocks go forward, it gives 3:30 AM.
//   So the instant is read back in Central and refused when what comes back
//   is not what was typed. A time that comes twice (1:00 AM to 1:59 AM on
//   Sunday, November 7, 2027) means the first, as lcaTimeToMs already gives.
//   timeRefusalWords says a refusal in words for a person.
// - toSendAt and fromSendAt are the one way send_at is written and read:
//   UTC, "YYYY-MM-DD HH:MM:00", the form of the table's other times, so SQL
//   compares it with datetime('now') as text. A value in any other form
//   compares wrongly all day and the letter goes hours late.
// - suggestNext offers the next date in the same place in the month as the
//   last newsletter sent (the first Monday, say) at the same time, rounded
//   down to the quarter hour, read in Central so an evening send keeps its
//   Central day (decision 88).
// - wordsHash and isUnchanged answer "nobody changed it": a letter whose
//   words are the same as one the caller names (the last one sent, what its
//   own Start wrote, a built-in starter untouched, or nothing) is held, not
//   sent (decision 88). Subject, month and inbox line are not read, on
//   purpose: a Start sets them without anyone writing a word.
// - HELD_WORDS and WAITING_WORDS say why a scheduled letter did not go, as
//   the worker writes it and the page shows it (rules 17 to 19), and
//   timeStanding reads from send_at alone whether a letter is still
//   scheduled, not sent yet, or past the 6 hours, so a worker that stopped
//   cannot leave a letter looking scheduled for ever.
// - Since a letter to chosen people may be sent later too (Group email,
//   POST /api/admin/campaigns with sendAt, migration 0090), checkSendAt
//   takes its time as send_at's own text and checks it by the same rules,
//   more than CLOSE_MINUTES ahead and within LATEST_DAYS; CAMPAIGN_HELD_WORDS
//   says why one was not sent at its time; and scheduledForWords names one
//   that waits, as Sent shows it.

import { lcaTimeToMs } from '../format/centralTime'
import { zonedParts, LONG_WEEKDAYS, LONG_MONTHS } from '../format/date'

const MINUTE_MS = 60_000

// ---------------------------------------------------------------- The time

/** Why a typed day and time cannot be the letter's time. */
export type TimeRefusalReason =
  /** Not a day "YYYY-MM-DD" and a time "HH:MM" on the 24-hour clock, exactly. */
  | 'bad-form'
  /** A day the calendar does not have, such as February 30. */
  | 'no-such-day'
  /** An hour the clocks skip that day, such as 2:30 AM on Sunday, March 14, 2027. */
  | 'no-such-hour'
  /** At or before now. */
  | 'in-the-past'

/** A refusal, with the day and time as typed so the words can name them. */
export interface TimeRefusal {
  reason: TimeRefusalReason
  day: string
  time: string
}

/** A typed Central day and time made the letter's time, or refused. */
export type CentralInstant =
  | { ok: true; ms: number; sendAt: string }
  | { ok: false; refusal: TimeRefusal }

/** A day and a time exactly as the page's boxes send them. Before 1970 is refused too: Date.UTC reads a year under 100 as 1900 and more. */
const DAY_FORM = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const TIME_FORM = /^([01]\d|2[0-3]):([0-5]\d)$/

function isRealDay(year: number, month: number, day: number): boolean {
  const d = new Date(Date.UTC(year, month - 1, day))
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
}

function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * The instant a Central day and time (both already in form) name, or NaN when the clocks skip that time that day: the
 * instant lcaTimeToMs gives, read back in Central, must be the day and time typed.
 */
function wallClockMs(day: string, time: string): number {
  const ms = lcaTimeToMs(`${day} ${time}`)
  const back = Number.isFinite(ms) ? zonedParts(ms) : null
  if (!back || back.hour === undefined || back.minute === undefined) return Number.NaN
  const asRead = `${back.year}-${pad(back.month)}-${pad(back.day)} ${pad(back.hour)}:${pad(back.minute)}`
  return asRead === `${day} ${time}` ? ms : Number.NaN
}

/**
 * A Central day "YYYY-MM-DD" and time "HH:MM" (24-hour), exactly that form, made an instant and the text send_at
 * stores, or refused: not in that form; a day that does not exist; an hour the clocks skip that day; at or before
 * `nowMs`. A time that comes twice when the clocks go back means the first, the earlier instant.
 */
export function centralInstant(day: string, time: string, nowMs: number): CentralInstant {
  const refuse = (reason: TimeRefusalReason): CentralInstant => ({ ok: false, refusal: { reason, day, time } })
  // A "now" that is not a number would let any time through as still to come. It is the caller's fault, never the
  // person's, so it takes the plain refusal rather than a reason of its own.
  if (!Number.isFinite(nowMs)) return refuse('bad-form')
  const d = DAY_FORM.exec(day)
  if (!d || !TIME_FORM.test(time) || Number(d[1]) < 1970) return refuse('bad-form')
  if (!isRealDay(Number(d[1]), Number(d[2]), Number(d[3]))) return refuse('no-such-day')
  const ms = wallClockMs(day, time)
  if (!Number.isFinite(ms)) return refuse('no-such-hour')
  if (ms <= nowMs) return refuse('in-the-past')
  const sendAt = toSendAt(ms)
  return sendAt === null ? refuse('bad-form') : { ok: true, ms, sendAt }
}

/** "2:30 AM", from a time already in form. */
function clockWords(time: string): string {
  const hour = Number(time.slice(0, 2))
  const h = hour % 12 === 0 ? 12 : hour % 12
  return `${h}:${time.slice(3, 5)} ${hour < 12 ? 'AM' : 'PM'}`
}

/** "Sunday, March 14, 2027", from a day already in form that exists. */
function dayWords(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return `${LONG_WEEKDAYS[weekdayOf(year, month, date)]}, ${LONG_MONTHS[month - 1]} ${date}, ${year}`
}

/** A refusal of centralInstant in words for a person, naming the day and time where they can be named. */
export function timeRefusalWords(refusal: TimeRefusal): string {
  switch (refusal.reason) {
    case 'no-such-day': {
      const d = DAY_FORM.exec(refusal.day)
      if (!d) break
      return `There is no ${LONG_MONTHS[Number(d[2]) - 1]} ${Number(d[3])}, ${d[1]}. Pick another day.`
    }
    case 'no-such-hour':
      if (!DAY_FORM.test(refusal.day) || !TIME_FORM.test(refusal.time)) break
      return `There is no ${clockWords(refusal.time)} on ${dayWords(refusal.day)}: the clocks go forward an hour that night. Pick another time.`
    case 'in-the-past':
      if (!DAY_FORM.test(refusal.day) || !TIME_FORM.test(refusal.time)) break
      return `${dayWords(refusal.day)} at ${clockWords(refusal.time)} has already passed. Pick a later time.`
    case 'bad-form':
      break
  }
  return 'The day or the time could not be read. Pick a day and a time.'
}

// ----------------------------------------------------------- send_at's form

const SEND_AT_FORM = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):00$/

/**
 * The text send_at holds for an instant: UTC, "YYYY-MM-DD HH:MM:00", the form datetime('now') writes. Null for an
 * instant that is not a whole minute, since a scheduled time never has seconds.
 */
export function toSendAt(ms: number): string | null {
  if (!Number.isFinite(ms) || ms % MINUTE_MS !== 0) return null
  const iso = new Date(ms).toISOString()
  if (!/^\d{4}-/.test(iso)) return null
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}:00`
}

/** The instant a send_at text names, read as UTC; NaN for anything not exactly in the form toSendAt writes. */
export function fromSendAt(text: string): number {
  const m = SEND_AT_FORM.exec(text)
  if (!m) return Number.NaN
  const [year, month, day, hour, minute] = m.slice(1).map(Number)
  if (!isRealDay(year, month, day) || hour > 23 || minute > 59) return Number.NaN
  return Date.UTC(year, month - 1, day, hour, minute)
}

/**
 * How long before its time a scheduled letter closes for changes (rule 8): from then a save is refused, while the time
 * can still be changed and "Do not send it" still works. As SQL's datetime modifier too, so the two cannot drift.
 */
export const CLOSE_MINUTES = 10
export const CLOSE_MODIFIER = `+${CLOSE_MINUTES} minutes`

/** "Monday, December 7, 2026" and "9:00 AM", read in Central, for an instant; null for one that cannot be read. */
function centralWords(ms: number): { day: string; time: string } | null {
  const parts = Number.isFinite(ms) ? zonedParts(ms) : null
  if (!parts || parts.hour === undefined || parts.minute === undefined) return null
  return {
    day: dayWords(`${parts.year}-${pad(parts.month)}-${pad(parts.day)}`),
    time: clockWords(`${pad(parts.hour)}:${pad(parts.minute)}`),
  }
}

/**
 * A send_at text in words, read in Central, as a refusal or the page names it: "Monday, December 7, 2026 at 9:00 AM",
 * and `closes`, the time it closes for changes, "8:50 AM". Null for a text not in send_at's form.
 */
export function sendAtWords(sendAt: string): { when: string; time: string; closes: string } | null {
  const ms = fromSendAt(sendAt)
  const at = centralWords(ms)
  const closes = centralWords(ms - CLOSE_MINUTES * MINUTE_MS)
  if (!at || !closes) return null
  return { when: `${at.day} at ${at.time}`, time: at.time, closes: closes.time }
}

// --------------------------------------- A letter to chosen people, later

/**
 * How far ahead a letter to chosen people may be given a time: a year. A time further off is far more likely a slip
 * of the year than a plan, and the letter's people and words would be a year old when it went.
 */
export const LATEST_DAYS = 365

/** Why a time given as send_at's text cannot be a letter to chosen people's time. */
export type SendAtRefusalReason =
  /** Not "YYYY-MM-DD HH:MM:SS" in UTC, or a day or hour that does not exist. */
  | 'bad-form'
  /** Seconds other than 00: a scheduled time is a whole minute, as toSendAt writes it. */
  | 'not-whole-minute'
  /** At or before now. */
  | 'in-the-past'
  /** Not more than CLOSE_MINUTES ahead, so it would be closed for changes as soon as it was given. */
  | 'too-soon'
  /** More than LATEST_DAYS ahead. */
  | 'too-far'

/** A time given as send_at's text, taken with its instant, or refused in words for a person. */
export type SendAtCheck =
  | { ok: true; ms: number; sendAt: string }
  | { ok: false; reason: SendAtRefusalReason; words: string }

const ANY_SECONDS_FORM = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:(\d{2})$/

/**
 * A letter to chosen people's time, given as send_at's own text (UTC, "YYYY-MM-DD HH:MM:00", which centralInstant
 * gives for a typed Central day and time), checked by the newsletter's rules: in that form; a whole minute; still to
 * come; and, since changing the time or stopping the letter closes CLOSE_MINUTES before it goes, more than that ahead,
 * so it can still be changed or stopped once given; and no more than LATEST_DAYS ahead. Each refusal is in words that
 * name the time in Central.
 */
export function checkSendAt(text: unknown, nowMs: number): SendAtCheck {
  const refuse = (reason: SendAtRefusalReason, words: string): SendAtCheck => ({ ok: false, reason, words })
  const unreadable = 'The time could not be read. Pick a day and a time.'
  if (typeof text !== 'string' || !Number.isFinite(nowMs)) return refuse('bad-form', unreadable)
  const seconds = ANY_SECONDS_FORM.exec(text)
  if (seconds && seconds[1] !== '00') return refuse('not-whole-minute', 'Pick a time on the minute, with no seconds.')
  const ms = fromSendAt(text)
  const when = sendAtWords(text)?.when
  if (!Number.isFinite(ms) || !when) return refuse('bad-form', unreadable)
  if (ms <= nowMs) return refuse('in-the-past', `${when} has already passed. Pick a later time.`)
  if (ms <= nowMs + CLOSE_MINUTES * MINUTE_MS) {
    return refuse('too-soon', `${when} is too soon. Pick a time more than ${CLOSE_MINUTES} minutes from now.`)
  }
  if (ms > nowMs + LATEST_DAYS * 24 * 60 * MINUTE_MS) return refuse('too-far', `${when} is more than a year away. Pick a time within a year.`)
  return { ok: true, ms, sendAt: text }
}

/** How Sent names a letter to chosen people that waits for its time: "Scheduled for Tuesday, December 15, 2026 at 7:00 PM"; null for a text not in form. */
export function scheduledForWords(sendAt: string): string | null {
  const when = sendAtWords(sendAt)?.when
  return when ? `Scheduled for ${when}` : null
}

/** A send_at text as the Central day "YYYY-MM-DD" and time "HH:MM" the page's boxes and the activity log use; null for one not in form. */
export function centralDayTime(sendAt: string): { day: string; time: string } | null {
  const ms = fromSendAt(sendAt)
  const parts = Number.isFinite(ms) ? zonedParts(ms) : null
  if (!parts || parts.hour === undefined || parts.minute === undefined) return null
  return { day: `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`, time: `${pad(parts.hour)}:${pad(parts.minute)}` }
}

// ------------------------------------------------------ The suggested date

/** Which one of the month a weekday is: the first to the fourth, or the last (a fifth is read as the last). */
export type PlaceInMonth = 1 | 2 | 3 | 4 | 'last'

/** The next date offered, as the page's boxes take it. */
export interface SuggestedTime {
  /** The Central day, "YYYY-MM-DD". */
  day: string
  /** The Central time, "HH:MM" on the 24-hour clock. */
  time: string
  /** The weekday, 0 for Sunday to 6 for Saturday. */
  weekday: number
  /** Which one of the month it is. */
  which: PlaceInMonth
  /** True when the last send's time does not exist on this day, as the clocks go forward, and 3:00 AM is offered. */
  clockSkipped: boolean
}

/** The day of the month of the `which` `weekday` in a month. */
function placeInMonth(year: number, month: number, weekday: number, which: PlaceInMonth): number {
  const first = 1 + ((weekday - weekdayOf(year, month, 1) + 7) % 7)
  if (which !== 'last') return first + 7 * (which - 1)
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return first + 7 * Math.floor((daysInMonth - first) / 7)
}

/**
 * The next day and time in the same place in the month as the last newsletter sent, strictly after `nowMs`: the same
 * weekday, the same one of the month (first to fourth, or the last, which a fifth is read as), and the same time
 * rounded down to the quarter hour, all read in Central. When that time does not exist on that day, 3:00 AM, with
 * `clockSkipped`. Null when no newsletter has been sent.
 */
export function suggestNext(lastSentMs: number | null, nowMs: number): SuggestedTime | null {
  if (lastSentMs === null || !Number.isFinite(lastSentMs) || !Number.isFinite(nowMs)) return null
  const last = zonedParts(lastSentMs)
  const now = zonedParts(nowMs)
  if (!last || last.hour === undefined || last.minute === undefined || !now) return null
  const weekday = weekdayOf(last.year, last.month, last.day)
  const which: PlaceInMonth = last.day > 28 ? 'last' : (Math.ceil(last.day / 7) as 1 | 2 | 3 | 4)
  const wanted = `${pad(last.hour)}:${pad(last.minute - (last.minute % 15))}`
  // This month's day may still be to come; next month's always is, since every month has a first to fourth and a last.
  for (let step = 0; step < 3; step++) {
    const index = now.year * 12 + (now.month - 1) + step
    const year = Math.floor(index / 12)
    const month = (index % 12) + 1
    const day = `${year}-${pad(month)}-${pad(placeInMonth(year, month, weekday, which))}`
    let time = wanted
    let ms = wallClockMs(day, time)
    const clockSkipped = !Number.isFinite(ms)
    if (clockSkipped) {
      time = '03:00'
      ms = wallClockMs(day, time)
    }
    if (ms > nowMs) return { day, time, weekday, which, clockSkipped }
  }
  return null
}

// ------------------------------------------------------ "Nobody changed it"

/**
 * What an editor may write its own way, dropped from a cleaned letter: every line break, every run of spaces between
 * two tags, and then every empty paragraph. The starter check in functions/utils/mail/issues.ts uses exactly these
 * steps, so the two cannot drift.
 */
export function dropEditorForm(html: string): string {
  return html
    .replace(/<br>/g, '')
    .replace(/(<\/?[a-z][a-z0-9]*(?: [^<>]*)?>)[ \t\n\f\r]+(?=<\/?[a-z])/g, '$1')
    .replace(/<p><\/p>/g, '')
}

/**
 * A line break while sameWordsForm reads a letter: a character the cleaner never lets through (it removes every
 * control character below a space but tab, line feed, form feed and carriage return), so dropEditorForm keeps it.
 */
const BREAK = '\u0001'

/** The tags that start or end a block of a letter: a space just inside or between them is not a word's space. */
const BLOCK = '(?:p|h2|h3|ul|ol|li)'

/**
 * A cleaned letter's body as "the same words" compares it: a non-breaking space (the character, &nbsp;,
 * &NonBreakingSpace;, &#160; or &#xa0;, with or without leading zeros) made a space; each line break held aside while
 * dropEditorForm drops what an editor may write its own way, then made a space; every run of white space made one
 * space; a space at the start or end of a block (a paragraph, heading, list or list item) or between two blocks
 * dropped; the empty paragraphs that leaves dropped; and the ends trimmed. So Enter pressed at the end, or a
 * non-breaking space for a space, is not a change; but a line break between two words keeps them two words, so
 * "<strong>Chess</strong><br><em>Club</em>" is not "<strong>Chess</strong><em>Club</em>". The starter check
 * (untouchedStarter in functions/utils/mail/issues.ts) keeps dropping a line break outright.
 */
export function sameWordsForm(bodyHtml: string): string {
  const held = bodyHtml
    .replace(/\u00a0|&nbsp;|&NonBreakingSpace;|&#0*160;|&#x0*a0;/gi, ' ')
    .replace(/<br>/gi, BREAK)
  return dropEditorForm(held)
    .split(BREAK).join(' ')
    .replace(/\s+/g, ' ')
    .replace(new RegExp(`(<${BLOCK}>|</${BLOCK}>) `, 'g'), '$1')
    .replace(new RegExp(` (?=<${BLOCK}>|</${BLOCK}>)`, 'g'), '')
    .replace(/<p><\/p>/g, '')
    .trim()
}

/** The hash of the empty letter: SHA-256 of no text. */
export const EMPTY_WORDS_HASH = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

/** The SHA-256, in lower-case hex, of a letter's body in the form sameWordsForm gives. */
export async function wordsHash(bodyHtml: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sameWordsForm(bodyHtml)))
  let out = ''
  for (const byte of new Uint8Array(digest)) out += byte.toString(16).padStart(2, '0')
  return out
}

/**
 * Whether nobody changed the letter: its body's words hash to one of `knownHashes`, which the caller gives (the last
 * one sent, what the letter's own Start wrote, each built-in starter untouched, and EMPTY_WORDS_HASH). Subject, month
 * and inbox line are not part of it.
 */
export async function isUnchanged(bodyHtml: string, knownHashes: Iterable<string>): Promise<boolean> {
  const hash = await wordsHash(bodyHtml)
  for (const known of knownHashes) if (known === hash) return true
  return false
}

// ------------------------------------------------------ When it cannot go

/**
 * How long after its time a scheduled letter is still tried (rule 19, decision 56, answer 8): past it, the letter
 * becomes a draft again and is not sent. As SQL's datetime modifier too, so the worker and the page cannot drift.
 */
export const GIVE_UP_HOURS = 6
export const GIVE_UP_MODIFIER = `-${GIVE_UP_HOURS} hours`

/**
 * SQL for "this letter holds a time", the one test every check that a letter is scheduled makes: a time is set and it is
 * not more than GIVE_UP_HOURS past, so a letter the worker never held is a draft everywhere once that has passed (rule
 * 19). `column` is the send_at column as the statement names it, such as "i.send_at", and `modifier` how far back the
 * time may be: GIVE_UP_MODIFIER, or longer by the time email was paused (functions/utils/mail/emailPauses.ts).
 */
export const holdsTimeSql = (column: string, modifier: string = GIVE_UP_MODIFIER): string => `(${column} IS NOT NULL AND ${column} >= datetime('now', '${modifier}'))`

/** How long after its time a letter not yet sent reads "Not sent yet" on the page, whatever the worker last wrote (rule 19). */
export const NOT_SENT_YET_MINUTES = 15

/**
 * Why a scheduled letter was not sent and became a draft again, as held_reason keeps it and the page and the held
 * email show it, each one sentence: too late (rule 19), and the causes that waiting cannot mend (rule 17, decision 90,
 * choice 5).
 */
export const HELD_WORDS = {
  tooLate: `Not sent: it could not go out within ${GIVE_UP_HOURS} hours of its time.`,
  unchanged: 'Not sent: its words are the same as the last newsletter sent, or as when it was started.',
  noSubject: 'Not sent: it has no subject.',
  noWords: 'Not sent: it has no words of its own yet.',
  noSubjectOrWords: 'Not sent: it has no subject and no words of its own yet.',
  schedulerMayNotSend: 'Not sent: the person who scheduled it may no longer send the newsletter.',
  schedulerGone: 'Not sent: the account of the person who scheduled it no longer exists.',
  // Decision 91: judged by the person who added the typed addresses, not by whoever gave the time last.
  extrasNotAllowed: 'Not sent: it also goes to extra addresses, and the person who added them is no longer an LCA admin or the president.',
  nobody: 'Not sent: nobody on the list would get it.',
  tooLarge: 'Not sent: it is too large to send as one email.',
  recent: 'Not sent: another newsletter reached people in the 12 hours before its time.',
} as const

export type HeldCause = keyof typeof HELD_WORDS

/**
 * Why a letter to chosen people given a time was not sent at it, as the five-minute worker writes held_reason
 * (functions/utils/admin/campaignLater.ts) and Sent shows it, each one sentence. The newsletter's causes where they
 * fit, worded for a letter that is not the newsletter: too late; sending later turned off since; the person who
 * gave the time gone, or no longer one who may send it, as requireListMailer asks of a person who sends now;
 * for a letter with typed addresses, the same of the person who typed them; nobody left to send it to; and a start
 * that failed in three runs in a row.
 */
export const CAMPAIGN_HELD_WORDS = {
  tooLate: HELD_WORDS.tooLate,
  laterOff: 'Not sent: sending later was turned off before its time.',
  schedulerGone: HELD_WORDS.schedulerGone,
  schedulerMayNotSend: 'Not sent: the person who scheduled it may no longer send email to chosen people.',
  // Typed addresses are judged by the person who typed them, the letter's maker, as the newsletter's are (decision 91).
  typerMayNotSend: 'Not sent: the person who added the typed addresses is no longer an LCA admin or the president.',
  typerGone: 'Not sent: the account of the person who added the typed addresses no longer exists.',
  nobody: 'Not sent: none of the people it was to go to still has an account, and it had no typed addresses.',
  notStarted: 'Not sent: the site could not start sending it, three times in a row.',
} as const

export type CampaignHeldCause = keyof typeof CAMPAIGN_HELD_WORDS

/** The kinds of letter whose words differ (WS16 part 3, change A): the newsletter, and a club tournament announcement. */
export type HeldWordsKind = 'newsletter' | 'tournament'

/**
 * HELD_WORDS for a club tournament announcement (WS16 part 3, change A): the same causes and the same sentences, with
 * "tournament announcement" where the newsletter's name its kind. The newsletter's stay as they are, byte for byte.
 */
const TOURNAMENT_HELD_WORDS: Readonly<Record<HeldCause, string>> = {
  ...HELD_WORDS,
  unchanged: 'Not sent: its words are the same as the last tournament announcement sent, or as when it was started.',
  schedulerMayNotSend: 'Not sent: the person who scheduled it may no longer send the tournament announcement.',
  recent: 'Not sent: another tournament announcement reached people in the 12 hours before its time.',
}

/** The held words for a kind of letter: HELD_WORDS for the newsletter, its own nouns for a tournament announcement. */
export function heldWordsOf(kind: HeldWordsKind): Readonly<Record<HeldCause, string>> {
  return kind === 'tournament' ? TOURNAMENT_HELD_WORDS : HELD_WORDS
}

/**
 * Why a club tournament announcement was not sent and became a draft again, for causes of its own (WS16 part 3, change
 * B, decision 90 (5)): it carries no event; since change C, its stored facts cannot be used (isEventFacts in
 * ./eventFacts refuses them); its club is gone while its facts name one; its event cannot be announced
 * (gone, a partner listing no longer on the calendar, since change D a partner listing that is one of LCA's own events,
 * hidden on the site, still waiting for LCA's approval, or over by the letter's time); its event's details differ from the copy taken at Start; or its event already had two
 * announcements (decision 96 (7)). Kept beside TOURNAMENT_HELD_WORDS, so HELD_WORDS keeps its keys and words.
 */
export const ANNOUNCEMENT_HELD_WORDS = {
  noEvent: 'Not sent: it is not tied to an event. Start a new announcement and choose its event.',
  eventUnusable: "Not sent: this event's details cannot be used. Take the event's details again, then schedule it again.",
  noClub: 'Not sent: its club no longer exists. Start a new announcement from its event.',
  eventGone: 'Not sent: its event no longer exists. Nothing more can be sent for it.',
  listingGone: 'Not sent: its listing is no longer on the calendar. If the dates changed, start a new announcement from the listing as it is now.',
  listingIsLca: "Not sent: its listing is one of LCA's own events. Start a new announcement from the tournament instead.",
  eventHidden: 'Not sent: its event is hidden on the site. Schedule it again once the event shows.',
  eventAwaitingApproval: "Not sent: its event is still waiting for LCA's approval. Schedule it again once the event is approved.",
  eventPast: 'Not sent: its event is over by the time it was to go. Nothing more can be sent for it.',
  eventChanged: "Not sent: the event's details have changed since this letter was started. Check the letter, take the new details, and schedule it again.",
  eventFull: 'Not sent: its event has already had two announcements, the most it may have. Nothing more can be sent for it.',
} as const

export type AnnouncementCause = keyof typeof ANNOUNCEMENT_HELD_WORDS

/** Any cause a scheduled letter is held for: the newsletter's and an announcement's own. */
export type LaterCause = HeldCause | AnnouncementCause

/** Send now refused for an announcement's own cause, 409, nothing sent: the same causes, each ending in what to do now. */
export const ANNOUNCEMENT_SEND_WORDS: Readonly<Record<AnnouncementCause, string>> = {
  noEvent: 'Not sent: it is not tied to an event. Start a new announcement and choose its event.',
  eventUnusable: "Not sent: this event's details cannot be used. Take the event's details again.",
  noClub: 'Not sent: its club no longer exists. Start a new announcement from its event.',
  eventGone: 'Not sent: its event no longer exists. Nothing more can be sent for it.',
  listingGone: 'Not sent: its listing is no longer on the calendar. If the dates changed, start a new announcement from the listing as it is now.',
  listingIsLca: "Not sent: its listing is one of LCA's own events. Start a new announcement from the tournament instead.",
  eventHidden: 'Not sent: its event is hidden on the site. Send it once the event shows.',
  eventAwaitingApproval: "Not sent: its event is still waiting for LCA's approval. Send it once the event is approved.",
  eventPast: 'Not sent: its event is already over. Nothing more can be sent for it.',
  eventChanged: "Not sent: the event's details have changed since this letter was started. Check the letter, take the new details, then send it.",
  eventFull: 'Not sent: its event has already had two announcements, the most it may have. Nothing more can be sent for it.',
}

/** A time refused for an announcement's own cause, 409, nothing saved, judged at the time asked for. */
export const ANNOUNCEMENT_SCHEDULE_WORDS: Readonly<Record<AnnouncementCause, string>> = {
  noEvent: 'Not scheduled: it is not tied to an event. Start a new announcement and choose its event.',
  eventUnusable: "Not scheduled: this event's details cannot be used. Take the event's details again.",
  noClub: 'Not scheduled: its club no longer exists. Start a new announcement from its event.',
  eventGone: 'Not scheduled: its event no longer exists. Nothing more can be sent for it.',
  listingGone: 'Not scheduled: its listing is no longer on the calendar. If the dates changed, start a new announcement from the listing as it is now.',
  listingIsLca: "Not scheduled: its listing is one of LCA's own events. Start a new announcement from the tournament instead.",
  eventHidden: 'Not scheduled: its event is hidden on the site. Schedule it once the event shows.',
  eventAwaitingApproval: "Not scheduled: its event is still waiting for LCA's approval. Schedule it once the event is approved.",
  eventPast: 'Not scheduled: its event is over by that time. Pick a time on or before its last day, if one is still to come.',
  eventChanged: "Not scheduled: the event's details have changed since this letter was started. Check the letter, take the new details, then schedule it.",
  eventFull: 'Not scheduled: its event has already had two announcements, the most it may have. Nothing more can be sent for it.',
}

/** A send now or a time refused for an announcement's own cause, in that ask's own words. */
export function announcementRefusalWords(cause: AnnouncementCause, asked: 'send' | 'schedule'): string {
  return asked === 'schedule' ? ANNOUNCEMENT_SCHEDULE_WORDS[cause] : ANNOUNCEMENT_SEND_WORDS[cause]
}

/**
 * Why a scheduled letter has not gone yet while waiting may mend it (rule 18): it stays scheduled and is tried again at
 * each five-minute run until GIVE_UP_HOURS after its time. `notPickedUp` is the page's own words for a letter
 * NOT_SENT_YET_MINUTES past its time with no reason written.
 */
export const WAITING_WORDS = {
  sending: 'Not sent yet: another newsletter is still sending. It is tried again every 5 minutes.',
  keyMissing: "Not sent yet: the site's mail link key is missing. It is tried again every 5 minutes.",
  keyDiffers: "Not sent yet: the site's mail link key has changed since it was scheduled. It is tried again every 5 minutes.",
  notPickedUp: `Not sent yet. It is tried again every 5 minutes until ${GIVE_UP_HOURS} hours after its time.`,
} as const

/** WAITING_WORDS for a club tournament announcement: the same, with its own noun where the newsletter's names its kind. */
const TOURNAMENT_WAITING_WORDS: Readonly<Record<keyof typeof WAITING_WORDS, string>> = {
  ...WAITING_WORDS,
  sending: 'Not sent yet: another tournament announcement is still sending. It is tried again every 5 minutes.',
}

/** The waiting words for a kind of letter: WAITING_WORDS for the newsletter, its own noun for a tournament announcement. */
export function waitingWordsOf(kind: HeldWordsKind): Readonly<Record<keyof typeof WAITING_WORDS, string>> {
  return kind === 'tournament' ? TOURNAMENT_WAITING_WORDS : WAITING_WORDS
}

/**
 * Where a letter's time stands at `nowMs`, read from send_at alone (rule 19): 'scheduled' until NOT_SENT_YET_MINUTES
 * past it, 'not_sent_yet' from then, and 'too_late' from GIVE_UP_HOURS past it, when the letter counts as a draft
 * whether or not the worker has run. `giveUpMs` is GIVE_UP_HOURS, or longer by the time email was paused. Null for a
 * text not in send_at's form.
 */
export function timeStanding(sendAt: string, nowMs: number, giveUpMs: number = GIVE_UP_HOURS * 60 * MINUTE_MS): 'scheduled' | 'not_sent_yet' | 'too_late' | null {
  const ms = fromSendAt(sendAt)
  if (!Number.isFinite(ms)) return null
  if (nowMs > ms + giveUpMs) return 'too_late'
  if (nowMs >= ms + NOT_SENT_YET_MINUTES * MINUTE_MS) return 'not_sent_yet'
  return 'scheduled'
}
