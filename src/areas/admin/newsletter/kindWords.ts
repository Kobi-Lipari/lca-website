// src/areas/admin/newsletter/kindWords.ts
//
// The Newsletter page's words that name the kind of email (WS16 part 3,
// change E), in one table: the newsletter's, each exactly as the page wrote
// it before the kinds, and a club tournament announcement's own. The parts
// of the page read the table of the kind on show through KindContext, whose
// default is the newsletter, so a part drawn with no kind given is drawn as
// it always was. The plain functions that write such words (laterWords.ts,
// useSend.ts) take the table as an argument, the newsletter's by default.
// test/unit/admin-newsletter-kind-words.test.ts holds every newsletter
// entry to the words the page had.
//
// The subject a letter starts with is one rule of the kind and its event's
// facts here too (untouchedSubject), read from domain/mail/letterSubject.ts,
// so the page's untouched subject, its holdsWords and the server's agree.

import { createContext, useContext } from 'react'
import { startSubject } from '@domain/mail/letterSubject'
import type { LetterKind } from '@domain/mail/letterKinds'

export type { LetterKind }

/** The words of one kind. */
export interface KindWords {
  kind: LetterKind
  /** The page's title in the browser's tab. */
  pageTitle: string
  /** The page's heading and the last step of its crumb. */
  heading: string
  /** The kind's link in the page's head. */
  linkName: string
  /** A start from a past letter that is gone. */
  startNotFound: string
  /** A send that went to nobody, or one that could not be made for a reason the page cannot name. */
  sendFailed: string
  /** Stop's question's title. */
  stopTitle: string
  /** The kind's list, in a sentence: "the LCA newsletter list". */
  list: string
  /** The kind's list at the head of a line: "The LCA newsletter list". */
  List: string
  /** Who turned the kind off, in More options' line. */
  turnedOff: string
  /** A sent letter of the kind, in the Send's question: "A sent newsletter cannot be taken back." */
  cannotTakeBack: string
  /** Rule 16's warning, in the Send's window and with a time. */
  sameAsLast: string
  sameAsLastLater: string
  /** The 12-hour gap's warning. */
  sentRecently: string
  /** What the saved line says another person did while one of this kind was sending. */
  sentOne: string
  /** The past letters of the kind, as the chooser heads them. */
  lastLetters: string
  readingLast: string
  lastUnread: string
  keptUnder: string
  /** The blank letter's line in the chooser. */
  blankLine: string
  /** Who a past letter went to, by number. */
  people: (n: number) => string
  /** The letter's list of its parts. */
  jump: string
  /** The send's refusal while one of this kind is sending. */
  alreadySending: string
  /** Nobody on the kind's list. */
  nobodyOnList: string
  /** The kind goes out through Amazon SES, which this site does not send through yet. */
  waitsForSes: string
}

const count = (n: number) => n.toLocaleString('en-US')

/** The newsletter's words, each as the page wrote it before the kinds. */
export const NEWSLETTER_KIND_WORDS: KindWords = {
  kind: 'newsletter',
  pageTitle: 'Admin · Newsletter',
  heading: 'Newsletter',
  linkName: 'Newsletter',
  startNotFound: 'That newsletter could not be found, so no letter was started.',
  sendFailed: 'The newsletter could not be sent. Try again in a moment.',
  stopTitle: 'Stop the newsletter?',
  list: 'the LCA newsletter list',
  List: 'The LCA newsletter list',
  turnedOff: 'who turned the newsletter off',
  cannotTakeBack: 'A sent newsletter cannot be taken back.',
  sameAsLast: 'This letter has the same words as the last newsletter sent.',
  sameAsLastLater: 'This letter has the same words as the last newsletter sent. If its words are not changed by 10 minutes before its time, it will not be sent.',
  sentRecently: 'Another newsletter went out in the last 12 hours.',
  sentOne: 'sent a newsletter',
  lastLetters: 'Your last newsletters',
  readingLast: 'Reading your last newsletters...',
  lastUnread: 'Your last newsletters could not be read.',
  keptUnder: 'Your words are kept under Your last newsletters.',
  blankLine: "Just the month's band and an empty page.",
  people: (n) => `${count(n)} ${n === 1 ? 'member' : 'members'}`,
  jump: 'In this issue',
  alreadySending: 'The newsletter is already sending. Wait for it to finish.',
  nobodyOnList: 'Nobody is on the newsletter list right now.',
  waitsForSes: 'The newsletter goes out through Amazon SES, which this site does not send through yet. You can write it and send yourself a test.',
}

/** A club tournament announcement's words. */
export const TOURNAMENT_KIND_WORDS: KindWords = {
  kind: 'tournament',
  pageTitle: 'Admin · Tournament announcements',
  heading: 'Tournament announcements',
  linkName: 'Tournament announcements',
  startNotFound: 'That announcement could not be found, so no letter was started.',
  sendFailed: 'The tournament announcement could not be sent. Try again in a moment.',
  stopTitle: 'Stop the announcement?',
  list: 'the LCA tournament email list',
  List: 'The LCA tournament email list',
  turnedOff: 'who turned LCA tournament email off',
  cannotTakeBack: 'A sent announcement cannot be taken back.',
  sameAsLast: 'This letter has the same words as the last announcement sent.',
  sameAsLastLater: 'This letter has the same words as the last announcement sent. If its words are not changed by 10 minutes before its time, it will not be sent.',
  sentRecently: 'Another announcement went out in the last 12 hours.',
  sentOne: 'sent a tournament announcement',
  lastLetters: 'Your last announcements',
  readingLast: 'Reading your last announcements...',
  lastUnread: 'Your last announcements could not be read.',
  keptUnder: 'Your words are kept under Your last announcements.',
  blankLine: "Just the event's band and an empty page.",
  people: (n) => `${count(n)} ${n === 1 ? 'person' : 'people'}`,
  jump: 'In this email',
  alreadySending: 'A tournament announcement is already sending. Wait for it to finish.',
  nobodyOnList: 'Nobody is on the LCA tournament email list right now.',
  waitsForSes: 'Tournament announcements go out through Amazon SES, which this site does not send through yet. You can write one and send yourself a test.',
}

/** Each kind's words. */
export const KIND_WORDS: Readonly<Record<LetterKind, KindWords>> = { newsletter: NEWSLETTER_KIND_WORDS, tournament: TOURNAMENT_KIND_WORDS }

/** The kind the parts of the page are drawn for; the newsletter where none is given. */
export const KindContext = createContext<LetterKind>('newsletter')

/** The words of the kind on show. */
export function useKindWords(): KindWords {
  return KIND_WORDS[useContext(KindContext)]
}

/**
 * The subject a Start gives a letter of `kind`, the one rule the page asks wherever it needs it: the newsletter's
 * month's, and an announcement's from its event's stored facts as the server gives them (`announcement.event`), or ''
 * when they cannot be used. It is startSubject itself, given the facts as the server's own JSON would give them.
 */
export function untouchedSubject(kind: LetterKind, monthLabel: string, event: Record<string, unknown> | null | undefined): string {
  return startSubject(kind, monthLabel, kind === 'tournament' && event ? JSON.stringify(event) : null)
}
