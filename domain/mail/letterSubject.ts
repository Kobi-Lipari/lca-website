// domain/mail/letterSubject.ts
//
// The subject a letter starts with (WS16 part 3, change D), one rule for
// both kinds: the newsletter's is its month's (defaultSubject in
// ./letter.ts), as before; a club tournament announcement's is its event's
// name and dates, in the form of the look's band (eventDates in
// ./tournamentLayout.ts), "Sample Winter Open, Sat, Jan 9, 2027". Start
// writes it, and holdsWords (functions/utils/mail/issues.ts) compares a
// letter's subject to it, so an announcement nobody touched reads as
// untouched and is reused rather than set aside.
//
// The announcement's subject is cleaned as the subject field takes one
// (plainField in domain/contracts/newsletter.ts): each hidden character it
// refuses becomes a space, spaces run together, and the ends are trimmed;
// then it is cut to SUBJECT_MAX by cutting the name on a word, so its dates
// stay and a long event name never makes a later save fail. Pure, so the
// site, the server and the worker can all read it.
// test/unit/mail-letter-subject.test.ts holds it.

import { isEventFacts, storedFacts, type EventFacts } from './eventFacts'
import { SUBJECT_MAX, defaultSubject } from './letter'
import type { LetterKind } from './letterKinds'
import { eventDates } from './tournamentLayout'

/**
 * Whether a character is one the subject field refuses (holdsControl in domain/contracts/newsletter.ts): one below a
 * space, delete, U+0080 to U+009F, the line and paragraph separators, or one of the nine that force the direction of
 * what follows.
 */
function hidden(code: number): boolean {
  if (code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029) return true
  return (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)
}

/** Text as the subject field takes it: hidden characters made spaces, spaces run together, trimmed. */
function plain(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i += 1) out += hidden(text.charCodeAt(i)) ? ' ' : text.charAt(i)
  return out.replace(/\s+/g, ' ').trim()
}

/** The name held to `room` characters: cut at its last space within them, else at `room` with no half of a pair kept. */
function cutName(name: string, room: number): string {
  if (name.length <= room) return name
  const space = name.lastIndexOf(' ', room)
  let cut = space > 0 ? name.slice(0, space) : name.slice(0, room)
  if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1)
  return cut.replace(/[\s,]+$/, '')
}

/** An announcement's subject: its event's name and dates, "Sample Winter Open, Sat, Jan 9 to Sun, Jan 10, 2027". */
export function announcementSubject(facts: Pick<EventFacts, 'name' | 'startDate' | 'endDate'>): string {
  const dates = eventDates(facts.startDate, facts.endDate)
  const name = cutName(plain(facts.name), SUBJECT_MAX - dates.length - 2)
  return name === '' ? dates : `${name}, ${dates}`
}

/**
 * The subject a Start gives a letter of `kind`: the newsletter's month's; an announcement's from its stored facts
 * (event_json), or none when they cannot be used.
 */
export function startSubject(kind: LetterKind, monthLabel: string, eventJson: string | null): string {
  if (kind === 'newsletter') return defaultSubject(monthLabel)
  const facts = storedFacts(eventJson)
  return isEventFacts(facts) ? announcementSubject(facts) : ''
}
