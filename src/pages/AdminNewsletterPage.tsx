// src/pages/AdminNewsletterPage.tsx
//
// The LCA newsletter's own page, /admin/newsletter (WS16 part two, page
// step 4): the page approved, board Newsletter-Page-4 (decision 51),
// on a computer. The route is registered only with the switch mailPage on
// (src/App.tsx), so with it off nobody reaches this page.
//
// Who is let in: whoever the server lets send the newsletter
// (requireListMailer): the LCA admins, the President seat's holder whatever
// their role (decision 79), and whoever holds the Media manager seat, an
// officer or LCA Observer among them (decision 52). The route lets in
// Admin's roles, the President seat's holder, and the media manager on the
// server's answer, which it hands down; an LCA Observer without either seat
// reads why here, and an officer without the seat is sent to Admin. Nobody here sees a "View only" badge. A media
// manager or president whom mediaManagerMayCall or presidentMayCall refuses
// (only while their constant is set; both ship unset) is told so in the
// newsletter tab's own words, with the way to set it up, and no call is made.
//
// The page: the head with the saved line (NewsletterHead), From and
// Subject, the tools and the letter (LetterEditor), the size controls, at
// the side what members will get with the count, and the bar at the foot
// (FootBar, page step 5): More options (MoreOptions), with the letter's
// inbox preview line, who gets it and where replies go, then the three
// numbered steps. The first opens the chooser of templates and past
// newsletters (TemplateChooser, page step 5's second part): "Use this" saves
// the words on the page first, or with nothing to save reads that the
// server's letter is still the page's, asks once before a letter that holds
// words is replaced, reads again once it is answered, and starts the new
// letter, which the server keeps the old one for; a letter someone else has
// changed since starts nothing, and the saved line says who changed it and
// when. The new letter is drawn afresh, More options closed, the focus on
// the first step, and a moment later the saved line says which choice it
// came from. A letter set aside, used again for its own month, brings back
// its own subject with its words. The first step wiggles once as the page
// opens on a letter that holds no words.
// Step 2, "Send a test to me" (page step 6), saves the words on the page
// first by the chooser's own path, then asks for a test of the stored letter
// to the person's own address, and the bar's status line says what came of
// it in words. Step 3, Send, sends the saved letter to the newsletter list
// after one plain question (useSend.ts and SendQuestion.tsx); while it
// cannot send, it is drawn quiet and a press on it says why there. Saving,
// starting and the test are useIssue's. Help, in
// the head once the letter is on the page, opens a walkthrough of the page
// in six steps (HelpWalkthrough.tsx).
//
// By the window's width, at the site's own breakpoints: from 1024 pixels up
// the computer's page, the letter with the email beside it; under 1024 the
// tablet's (board P19), the letter the whole width with the big tools, From
// and Subject stacked, and "See the email" at the head's right opening the
// email as a sheet; under 768 the phone's (board P20), the same with the
// phone's own tools and head, "See the email" in the bar at the foot beside
// "Pick a template", and More options at the page's end. Each is drawn by
// the stylesheet, so the page is right at every width and as a window turns,
// with nothing to wait for, but for what stands on one side of 768 pixels or
// the other, the bar's buttons, the head's "See the email" and More options'
// place, which the page draws by the browser's own media query
// (useTabletScreen), as the site's header does.
//
// Sending later (ws16-sending-next.md, Part 1; decisions 51, 56, 88 and
// 91), with mailLater on and the server's own switch giving the letter's time
// in its read: the Send's question has "Schedule it" beside its last button
// (SendQuestion.tsx), filled with the next date in the same place in the
// month as the last newsletter sent. A letter given a time reads so in the
// head, for when and by whom, with when it closes for changes (LaterLine,
// SendLater.tsx), and Send's own box holds its button, whose three choices
// change the day or time, send it now through the same question, or "Do not
// send it" (FootBar.tsx). Everyone who may send sees it and may write on it
// until it closes, 10 minutes before its time; from then the words on the
// page are not saved, and the head says so. Past its time the page reads the
// letter again every minute, so the send is followed when the site makes it.
// While it holds a time, the chooser says so and starts nothing. A media
// manager on a letter whose stored choice holds typed addresses sees how many
// and never which, and sends to them as stored (keepStoredExtras).
//
// Tournament announcements (WS16 part 3, change E), with mailTournaments on:
// the head carries the two kinds as links, kept in the address
// (?kind=tournament; none or anything else is the newsletter, and so is
// every address with the switch off), and each kind is its own desk, drawn
// afresh under the kind as its key, so no letter, count, history, schedule
// or preview crosses between them. Leaving a kind goes through the leave
// question as any link does. For the tournament kind: with no announcement
// open, the page draws the head and the start step alone (the chooser in
// place, with the event first and the last announcements); with one open,
// the From row names LCA Tournaments and the club, the band the event, the
// preview the tournament look; changed details or a lasting cause are said
// above the letter, with "Take the new details"; a known refusal opens no
// Send question; the Send's question names the announcement; and Help has
// its own cards. A 404 for the kind says it is not available yet.
//
// Bigger box fills the window with the letter: the page itself, its head
// then the letter's top with "Show the email", is the dialog, so the saved
// line in the head is one element whatever the letter's size.

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { isEventFacts } from '@domain/mail/eventFacts'
import { defaultSubject } from '@domain/mail/letter'
import { TOURNAMENT_WORDS as LOOK_WORDS, eventDates } from '@domain/mail/tournamentLayout'
import {
  SEND_CHANGED,
  SEND_NO_SUBJECT,
  SEND_NO_SUBJECT_OR_WORDS,
  SEND_NO_WORDS,
  TEST_NO_WORDS,
} from '@domain/mail/newsletterWords'
import { LIST_MAILERS_ONLY } from '@domain/mail/senders'
import { useAuth } from '@/contexts/auth-context'
import { holdsPresidentSeat, mediaManagerMayCall, presidentMayCall } from '@/areas/admin/roles'
import { useMediaManagerAnswer } from '@/areas/admin/mediaManagerAnswer'
import { CountCard } from '@/areas/admin/newsletter/CountCard'
import { addedLine } from '@/areas/admin/newsletter/countLine'
import { WhoGetsIt } from '@/areas/admin/newsletter/WhoGetsIt'
import { FootBar, SheetSendRow, type BarSaid, type FocusCarry, type FocusHold, type ScheduledView } from '@/areas/admin/newsletter/FootBar'
import { ChangeTime, LaterLine } from '@/areas/admin/newsletter/SendLater'
import {
  CLOSED_SEND_NOW,
  STOPPED_SAID,
  boxesOf,
  chooserScheduled,
  clockWords,
  dayWords,
  keptLine,
  phaseAt,
  scheduledSaid,
  suggestedTime,
  todayCentral,
} from '@/areas/admin/newsletter/laterWords'
import { FromSubjectRow } from '@/areas/admin/newsletter/FromSubjectRow'
import { AnnouncementNotice } from '@/areas/admin/newsletter/AnnouncementNotice'
import { TOURNAMENT_FROM_WORDS, announcesWords, heldNow, kindPath, type AnnouncementAbout } from '@/areas/admin/newsletter/announcement'
import { KIND_WORDS, KindContext, useKindWords, type KindWords, type LetterKind } from '@/areas/admin/newsletter/kindWords'
import { LetterEditor } from '@/areas/admin/newsletter/LetterEditor'
import { MoreOptions } from '@/areas/admin/newsletter/MoreOptions'
import { NewsletterHead, SavedLineNotice, type SavedLineProps } from '@/areas/admin/newsletter/NewsletterHead'
import { EmailSheet, SidePreview, type PreviewView, type TournamentLook } from '@/areas/admin/newsletter/SidePreview'
import { TemplateChooser, type ChooserBusy, type Choice } from '@/areas/admin/newsletter/TemplateChooser'
import { holdsWords, monthNow, useIssue, type Issue, type LetterDraft, type RetakeOutcome, type SavedFirst, type ScheduleOutcome, type SendNamed, type StartOutcome, type TestOutcome } from '@/areas/admin/newsletter/useIssue'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useTabletScreen, useWideScreen } from '@/hooks/useWideScreen'
import { HelpWalkthrough } from '@/areas/admin/newsletter/HelpWalkthrough'
import { sentWords, useNewsletterSend, type NewsletterSend } from '@/areas/admin/newsletter/useSend'
import { SendQuestion, type SendAsking, type SendChoice, type SendQuestionWords } from '@/areas/admin/newsletter/SendQuestion'
import { LetterStateLine } from '@/areas/admin/newsletter/LetterState'
import { ApiError, sendNewsletterIssue, stopNewsletter } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

/** The newsletter tab's own words for a sender asked for a second factor, read only while a constant is set (src/pages/AdminEmailPage.tsx). */
const SECOND_FACTOR_LINE = 'Set up two-factor sign-in to send group email.'

/** How far the server's clock may stand behind this browser's before a send it made after a press reads as older. */
const CLOCK_ALLOWANCE_MS = 60_000

/** Whether a send's row, stored as "2026-11-16 08:05:00" in UTC, was made at or after a press, within the allowance. */
function madeSince(createdAt: string, pressedAt: number) {
  const made = Date.parse(`${createdAt.replace(' ', 'T')}Z`)
  return Number.isFinite(made) && made >= pressedAt - CLOCK_ALLOWANCE_MS
}

/** How long the side preview waits after the last change before it draws the letter again. */
const PREVIEW_PAUSE_MS = 400

/**
 * How long after a start's letter is drawn its saved line waits before it says which choice it came from: a quarter of
 * a second, so the line's polite region, drawn afresh with the letter, is on the page empty first, as a screen reader
 * says only a change to a region already there.
 */
const STARTED_PAUSE_MS = 250

/**
 * The one key this page keeps in the browser: that its Help has opened by itself once. The page's own, not the Group
 * email tab's 'lca-newsletter-help'. Nothing about it is stored on the server.
 */
const HELP_SHOWN_KEY = 'lca-newsletter-page-help'

/** Whether Help has opened by itself in this browser before; a browser that refuses storage reads as yes, so Help starts closed. */
function helpShownBefore(): boolean {
  try {
    return window.localStorage.getItem(HELP_SHOWN_KEY) !== null
  } catch {
    return true
  }
}

/**
 * Writes the key, and says whether it held. A browser that reads its storage but refuses to write to it (full, or some
 * private windows) would otherwise open Help by itself on every visit; it counts as already shown, and opens Help from
 * its button alone.
 */
function rememberHelpShown(): boolean {
  try {
    window.localStorage.setItem(HELP_SHOWN_KEY, 'shown')
    return true
  } catch {
    return false
  }
}

/**
 * The page's ground under the head: the board's desk, a warm tint over the site's own ground, in every look. Each
 * control the keyboard reaches keeps room above it for the site's sticky header, which today's header does not ask the
 * page to keep, and below it for the bar at the window's foot, so a control reached by Tab is scrolled clear of both:
 * 96 pixels, the bar's 76 and 20 clear; on a phone 144, the bar's 71 and the new look's tab bar under it, 57, whose own
 * room the site gives up while the letter or a field has the focus. The bar's own controls keep their own (FootBar): none
 * below, and above, the room for the header counted once with the room the page itself keeps for the new look's header.
 */
const DESK_GROUND = 'min-h-[calc(100dvh-var(--header-h,64px))] bg-lca-gold/20 [&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mb-24 max-md:[&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mb-36 [&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mt-24'

/** The page before its letter is on it, with the room at its foot the bar takes once the letter is. */
const DESK = `${DESK_GROUND} pb-20`

/** The page with its letter: a column whose last part, the bar, stands at its foot however short the letter is. */
const DESK_WITH_BAR = `${DESK_GROUND} flex flex-col`

/** The page while the letter fills the window: the whole window, scrolling inside itself, its controls kept clear as on the page. */
const BIGGER = 'fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-background [&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mb-24 [&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mt-24'

/**
 * Why no letter was started when the words on the page could not be saved first, or were still being saved after the
 * wait, or the server's letter was found to be someone else's newer one, or could not be read; the saved line's own
 * notice says the rest. A press after an earlier refusal with nothing typed since says who and when are on the saved
 * line, since the chooser, opened again, shows no notice of what came before it opened.
 */
const NOT_SAVED_FIRST: Record<Exclude<SavedFirst, 'saved'>, string> = {
  failed: 'Your words could not be saved, so no letter was started. Try again in a moment.',
  refused: 'Your words could not be saved, so no letter was started.',
  conflict: 'Your words could not be saved, so no letter was started.',
  stopped: 'Your words here are not saved, so no letter was started. Copy anything you want to keep first.',
  'changed-before': 'No new letter was started: someone else has changed, replaced or sent this letter. Close this to see who and when.',
  waiting: 'Your words are still being saved, so no letter was started. Try again in a moment.',
  changed: 'No new letter was started.',
  unchecked: 'Could not start a new letter. Try again in a moment.',
}

/** Why a start that went to the server did not put a new letter on the page, in the chooser's own words. */
function startFailedWords(outcome: Exclude<StartOutcome, { kind: 'started' } | { kind: 'busy' }>, words: KindWords = KIND_WORDS.newsletter): string {
  if (outcome.kind === 'refused') return 'No new letter was started.'
  if (outcome.kind === 'not-found') return words.startNotFound
  return outcome.words !== '' ? outcome.words : 'Could not start a new letter. Try again in a moment.'
}

/** The test's words when someone else has changed, replaced or sent the letter: the saved line at the page's top says who and when. */
const TEST_CHANGED = 'No test was sent: someone else has changed, replaced or sent this letter.'

/** The test's words for a test that could not be asked for, or got no answer the page can read. */
const TEST_FAILED = 'The test could not be sent. Try again in a moment.'

/** What Send, drawn and not yet available, says on a press: Help's own sentence for card 6, true whichever service sends. */
const SEND_NOT_HERE_YET = 'Sending to members from this page is not available yet.'

/**
 * Why no test was sent when the words on the page could not be saved first, by saveFirst's answer, in the chooser's
 * own words for the same answers; the saved line says the rest, as it does for any save.
 */
const TEST_NOT_SAVED: Record<Exclude<SavedFirst, 'saved'>, string> = {
  failed: 'Your words could not be saved, so no test was sent. Try again in a moment.',
  refused: 'Your words could not be saved, so no test was sent.',
  conflict: 'Your words could not be saved, so no test was sent.',
  stopped: 'Your words here are not saved, so no test was sent. Copy anything you want to keep first.',
  'changed-before': TEST_CHANGED,
  waiting: 'Your words are still being saved, so no test was sent. Try again in a moment.',
  changed: TEST_CHANGED,
  unchecked: TEST_FAILED,
}

/** Nothing was sent since someone else moved the letter: the server's own words. The head's line says who and when. */
const SEND_CHANGED_HERE = SEND_CHANGED

/** The page's Send could not be made, for a reason the page cannot name. */
const SEND_FAILED = 'The newsletter could not be sent. Try again in a moment.'

/** Why nothing was sent when the words on the page could not be saved first, made as TEST_NOT_SAVED is. */
const SEND_NOT_SAVED: Record<Exclude<SavedFirst, 'saved'>, string> = {
  failed: 'Your words could not be saved, so nothing was sent. Try again in a moment.',
  refused: 'Your words could not be saved, so nothing was sent.',
  conflict: 'Your words could not be saved, so nothing was sent.',
  stopped: 'Your words here are not saved, so nothing was sent. Copy anything you want to keep first.',
  'changed-before': SEND_CHANGED_HERE,
  waiting: 'Your words are still being saved, so nothing was sent. Try again in a moment.',
  changed: SEND_CHANGED_HERE,
  unchecked: SEND_FAILED,
}

/** What the letter lacks, in the server's own words for the same answer. */
const SEND_GAP = { subject: SEND_NO_SUBJECT, words: SEND_NO_WORDS, both: SEND_NO_SUBJECT_OR_WORDS } as const

/** An announcement, read again just before the question, could not be read (change E). */
const LETTER_UNREAD = 'The letter could not be read again, so nothing was sent. Try again in a moment.'

/** The count, read again just before the question, could not be read. */
const SEND_COUNT_UNREAD = 'The number of people who will get it could not be read, so nothing was sent. Try again in a moment.'
/** The Send question's own words when a count for its choice could not be read: nothing was pressed yet, and Count again is beside it. */
const QUESTION_COUNT_UNREAD = 'The number of people who will get it could not be read. Press Count again in a moment.'

/** The list alone: nobody added for one send. */
const NO_ONE_ADDED: SendChoice = { alsoEnded: false, extraEmails: [] }
const widens = (choice: SendChoice) => choice.alsoEnded || choice.extraEmails.length > 0

/** Stop's question, in the Group email tab's own words for it (AdminEmailPage.tsx), split into a title and a description. */
const STOP_QUESTION: SendQuestionWords = {
  title: 'Stop the newsletter?',
  description: 'Addresses not yet reached won\'t get it.',
  no: 'Keep sending',
  yes: 'Stop sending',
}

/** Stop's question for a tournament announcement (change E): the same, naming what it stops, its event's dates and its club. */
function stopQuestion(words: KindWords, about: AnnouncementAbout | null): SendQuestionWords {
  if (words.kind === 'newsletter') return STOP_QUESTION
  // Its club and event not read: the question names the announcement alone, and claims nothing of its event.
  if (about === null) return { ...STOP_QUESTION, title: words.stopTitle }
  return { ...STOP_QUESTION, title: words.stopTitle, description: `The announcement from ${about.sender} stops. ${announcesWords(about)} Addresses not yet reached won't get it.` }
}

/** What "Take the new details" says when it put no letter on the page, by what it came to (change E). */
const RETAKE_NOT_SAVED: Record<Exclude<SavedFirst, 'saved'>, string> = {
  failed: "Your words could not be saved, so the event's details were not taken. Try again in a moment.",
  refused: "Your words could not be saved, so the event's details were not taken.",
  conflict: "Your words could not be saved, so the event's details were not taken.",
  stopped: "Your words here are not saved, so the event's details were not taken. Copy anything you want to keep first.",
  'changed-before': "The event's details were not taken: someone else has changed, replaced or sent this letter. The saved line says who and when.",
  waiting: "Your words are still being saved, so the event's details were not taken. Try again in a moment.",
  changed: "The event's details were not taken: someone else has changed, replaced or sent this letter. The saved line says who and when.",
  unchecked: "The event's details could not be taken. Try again in a moment.",
}
function retakeWords(outcome: Exclude<RetakeOutcome, { kind: 'taken' } | { kind: 'busy' } | { kind: 'gone' }>): string {
  switch (outcome.kind) {
    case 'not-saved':
      return RETAKE_NOT_SAVED[outcome.first]
    case 'refused':
      return outcome.words !== '' ? outcome.words : "The event's details could not be taken. Try again in a moment."
    case 'conflict':
      return "The event's details were not taken: someone else has changed, replaced or sent this letter. The saved line says who and when."
    case 'unread':
      return "The event's details were taken, but the letter could not be read again."
  }
}

/** Why a page for the tournament kind cannot be drawn while the server's switch is off: its 404, in words. */
const NOT_AVAILABLE = 'Tournament announcements are not available yet.'

/** The kind the address asks for: ?kind=tournament with mailTournaments on; anything else, and everything with it off, the newsletter. */
function kindAsked(params: URLSearchParams): LetterKind {
  const asked = params.getAll('kind')
  return FEATURES.mailTournaments && asked.length === 1 && asked[0] === 'tournament' ? 'tournament' : 'newsletter'
}

/** The event an announcement's checked facts name, for its band, its question and its Stop; null for facts that cannot be drawn. */
function eventOf(announcement: Issue['announcement']): { name: string; dates: string; city: string | null; club: string | null } | null {
  const facts = announcement?.event ?? null
  if (!isEventFacts(facts)) return null
  return { name: facts.name, dates: eventDates(facts.startDate, facts.endDate), city: facts.city, club: announcement?.clubName ?? null }
}
/** Stop's question is about the send on its way, not a count: it is open while this is not null. */
const STOP_ASKING: SendAsking = { willGet: 0, subject: '' }

/** What the Send's question is asked for: the Send's own, opened on Day and Time ("Schedule it again"), or "Send now". */
type AskMode = 'send' | 'schedule' | 'now'

/** How often the page reads the clock while a letter holds a time, so its words change as it closes and at its time. */
const LATER_TICK_MS = 15_000
/** How often the page reads the letter again once its time has come, until the send is made or it is held. */
const LATER_READ_MS = 60_000

/** Why no time was given, changed or taken away, in words, for an answer the server did not word itself. */
const SCHEDULE_FAILED = 'The time could not be changed. Try again in a moment.'
const SCHEDULE_CHANGED = 'The time was not changed: someone else has changed, replaced or sent this letter.'
const SCHEDULE_MOVED = 'The time was not changed, since your words changed as it went. Try again.'
const SCHEDULE_EMPTY = 'Write the letter first: there is nothing to schedule yet.'

/** Why no time was given when the words on the page could not be saved first, made as SEND_NOT_SAVED is. */
const SCHEDULE_NOT_SAVED: Record<Exclude<SavedFirst, 'saved'>, string> = {
  failed: 'Your words could not be saved, so the time was not changed. Try again in a moment.',
  refused: 'Your words could not be saved, so the time was not changed.',
  conflict: 'Your words could not be saved, so the time was not changed.',
  stopped: 'Your words here are not saved, so the time was not changed. Copy anything you want to keep first.',
  'changed-before': SCHEDULE_CHANGED,
  waiting: 'Your words are still being saved, so the time was not changed. Try again in a moment.',
  changed: SCHEDULE_CHANGED,
  unchecked: SCHEDULE_FAILED,
}

/** A time that did not happen, in words, for the bar; null when it happened. */
function scheduleFailedWords(outcome: Exclude<ScheduleOutcome, { kind: 'scheduled' } | { kind: 'gone' }>): string {
  switch (outcome.kind) {
    case 'not-saved':
      return SCHEDULE_NOT_SAVED[outcome.first]
    case 'empty':
      return SCHEDULE_EMPTY
    case 'conflict':
      return SCHEDULE_CHANGED
    case 'moved':
      return SCHEDULE_MOVED
    case 'refused':
      return outcome.words !== '' ? outcome.words : SCHEDULE_FAILED
  }
}

/**
 * The time now, read again every LATER_TICK_MS while `active`, so the page's words follow a letter's time; `mark` sets it
 * afresh at a press, as the Send's question opens, so the date it offers is read from that moment.
 */
function useLaterClock(active: boolean): { now: number; mark: () => void } {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => setNow(Date.now()), LATER_TICK_MS)
    return () => window.clearInterval(timer)
  }, [active])
  const mark = useCallback(() => setNow(Date.now()), [])
  return { now, mark }
}

/** What the bar's status line says of a test, in words, or null for a letter that has left the page. */
function testSaid(outcome: TestOutcome): BarSaid | null {
  switch (outcome.kind) {
    case 'sent':
      return { tone: 'sent', words: outcome.to !== '' ? `Test sent to ${outcome.to}.` : 'Test sent to your address.' }
    case 'not-saved':
      return { tone: 'not-sent', words: TEST_NOT_SAVED[outcome.first] }
    case 'empty':
      // The server holds no letter yet, so there is nothing to test: its own words for a letter with no words.
      return { tone: 'not-sent', words: TEST_NO_WORDS }
    case 'conflict':
      return { tone: 'not-sent', words: TEST_CHANGED }
    case 'moved':
      return { tone: 'not-sent', words: 'No test was sent, since your words changed as it went. Send a test again.' }
    case 'refused':
      return { tone: 'not-sent', words: outcome.words !== '' ? outcome.words : TEST_FAILED }
    default:
      return null
  }
}

/**
 * What the email's sheet says of a test while it hides the page, whose bar line is then out of a screen reader's reach:
 * only what the bar has come to say since the sheet opened, once, in a polite line of the sheet's own. A test on its
 * way is heard and not drawn, as on the bar.
 */
function SheetTestNotice({ said }: { said: BarSaid | null }) {
  const [asOpened] = useState(said)
  const now = said !== asOpened ? said : null
  return (
    <p role="status" aria-atomic="true" className={cn('text-[15px] leading-snug text-ink', now && now.tone !== 'busy' && 'mt-2')} data-slot="sheet-test-said">
      {now && <span className={now.tone === 'busy' ? 'sr-only' : undefined}>{now.words}</span>}
    </p>
  )
}

/** Every control the keyboard stops on inside a part of the page, in the page's order. */
function tabStops(root: HTMLElement | null): HTMLElement[] {
  if (!root) return []
  return [...root.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]')].filter(
    (element) =>
      !element.hasAttribute('disabled') &&
      !element.closest('[hidden]') &&
      (element.isContentEditable || element.tabIndex >= 0),
  )
}

/** Where the focus was in a control React took off the page, kept for the control of the same name drawn in its place. */
interface Carried {
  name: string
  start: number | null
  end: number | null
  direction: 'forward' | 'backward' | 'none' | null
}

/** The focus carry with its last step, which the page takes each time it has been drawn. */
interface Carrier extends FocusCarry {
  /**
   * Ends a carry no control of its name took as the page was drawn, so it never moves the focus later; when the focus
   * went with the control and nothing has taken it since, it goes to a control of the same name still on the page.
   */
  settle: () => void
}

/**
 * Gives a control the focus with the browser's own scroll, which brings it into view by the room the page keeps round
 * its controls, clear of the site's header and the bar, and a field's caret and chosen words where they were: set before
 * the focus, so the field shows its words where the caret stands as it takes the focus, since a browser does not scroll
 * to a caret set after it, and set once more after it only where the focus has moved them. A range of chosen words is
 * kept, but is not brought into the field's view.
 */
function takeFocus(element: HTMLElement, was: Carried) {
  const { start, end } = was
  const field = element instanceof HTMLInputElement && start !== null && end !== null
  if (field) element.setSelectionRange(start, end, was.direction ?? 'none')
  element.focus()
  if (field && (element.selectionStart !== start || element.selectionEnd !== end)) element.setSelectionRange(start, end, was.direction ?? 'none')
}

/**
 * Carries the keyboard's focus from a control React takes off the page to the one of the same name drawn in its place,
 * as the window crosses 768 pixels (FootBar's FocusCarry): a field's caret and chosen words go with it. The focus is read
 * as the control is taken off the page, before the page is drawn again, as the Subject's field reads its own. Unlike the
 * Subject's field, which stays where it was, the control drawn in its place may stand elsewhere, in the head or at the
 * page's end where the old one was in the bar, so it takes the focus with the browser's own scroll, which brings it into
 * view. A control drawn in the bar is out of view only where the page is at or near its end above a footer taller than
 * the window, as at a phone's page end, where the bar's top stood at minus 198 pixels at 390 by 844 as measured, and on
 * a short window; there the plain focus brings it into view, and elsewhere it moves the page only where the control
 * stands nearer the header than the room the bar keeps above its controls (FootBar). Each name's ref is the same
 * function each time.
 *
 * A carry lasts only as long as the drawing that took its control off the page, since what the page draws decides
 * every such control: once each control and each effect of that drawing has run, the letter's own among them, a carry
 * no control took is ended. So More options' field, which a press outside it takes off the page before the press moves
 * the focus, leaves nothing behind for the next time it opens. If the focus went with the control and nothing has taken
 * it since, it goes to the control of the same name still on the page, wherever it stands: with the letter made bigger
 * on a phone, the bar's "See the email" gives it to the letter's own "Show the email" as the window grows
 * past 768 pixels, so it stays inside the letter. Where two controls of a name are on the page, the one drawn last is
 * the one found.
 */
function useFocusCarry(): FocusCarry {
  const [carry] = useState<Carrier>(() => {
    let carried: Carried | null = null
    /** The controls of each name on the page, in the order they were drawn. */
    const drawn = new Map<string, HTMLElement[]>()
    const holds = new Map<string, FocusHold>()
    const find = (name: string): HTMLElement | null => {
      const all = drawn.get(name) ?? []
      for (let at = all.length - 1; at >= 0; at--) if (all[at].isConnected) return all[at]
      return null
    }
    return {
      hold(name) {
        const known = holds.get(name)
        if (known) return known
        const hold: FocusHold = (element) => {
          if (!element) return
          drawn.set(name, [...(drawn.get(name) ?? []).filter((other) => other !== element), element])
          if (carried?.name === name) {
            const was = carried
            carried = null
            takeFocus(element, was)
          }
          return () => {
            drawn.set(name, (drawn.get(name) ?? []).filter((other) => other !== element))
            if (element.ownerDocument.activeElement !== element) return
            const field = element instanceof HTMLInputElement ? element : null
            carried = { name, start: field?.selectionStart ?? null, end: field?.selectionEnd ?? null, direction: field?.selectionDirection ?? null }
          }
        }
        holds.set(name, hold)
        return hold
      },
      find,
      settle() {
        const was = carried
        if (!was) return
        carried = null
        const now = document.activeElement
        if (now && now !== document.body) return
        const other = find(was.name)
        if (other) takeFocus(other, was)
      },
    }
  })
  // The carry's last step, each time the page has been drawn: after every effect of the parts inside it, so the letter's
  // own giving of the focus to Bigger box as it is made smaller is left where it is.
  useEffect(() => carry.settle())
  return carry
}

export function AdminNewsletterPage() {
  const [params] = useSearchParams()
  const kind = kindAsked(params)
  usePageTitle(KIND_WORDS[kind].pageTitle)
  // After the kind is changed the focus goes to the page's heading, drawn afresh with the kind's own desk.
  const [shownKind, setShownKind] = useState(kind)
  const [switched, setSwitched] = useState(false)
  if (shownKind !== kind) {
    setShownKind(kind)
    setSwitched(true)
  }
  const { role, seats, assuranceLevel } = useAuth()
  const answer = useMediaManagerAnswer()
  // The LCA admins and the President seat's holder send as themselves (decision 79); anyone else is let in on the
  // server's answer alone.
  const president = holdsPresidentSeat(seats)
  const asThemselves = role === 'lca_admin' || president
  if (!asThemselves && answer.asking) {
    return (
      <div className="mx-auto flex max-w-6xl items-center justify-center px-6 py-24">
        <p role="status" className="text-muted-foreground">Loading...</p>
      </div>
    )
  }
  // An LCA Observer who sends no newsletter reads why, in the page's frame; anyone else is sent to Admin as before.
  if (!asThemselves && !answer.mediaManager && role === 'lca_observer') {
    return (
      <div className={DESK}>
        <NewsletterHead />
        <div className="mx-auto max-w-[1198px] px-4 py-6 sm:px-6">
          <p role="status" className="text-ink">{LIST_MAILERS_ONLY}</p>
        </div>
      </div>
    )
  }
  if (!asThemselves && !answer.mediaManager) return <Navigate to="/admin" replace />
  const mayCall = role === 'lca_admin' || (president ? presidentMayCall(assuranceLevel) : mediaManagerMayCall(answer.secondFactor))
  // Each kind is its own desk, drawn afresh under the kind as its key: no letter, count or history crosses between them.
  return (
    <KindContext.Provider value={kind}>
      <NewsletterDesk key={kind} mayCall={mayCall} kind={kind} focusTitle={switched} />
    </KindContext.Provider>
  )
}

/** The page once the person is let in: the letter's state, the count, and how the side is shown, kept as letters come and go. */
function NewsletterDesk({ mayCall, kind = 'newsletter', focusTitle = false }: { mayCall: boolean; kind?: LetterKind; focusTitle?: boolean }) {
  const issue = useIssue(mayCall, kind)
  // The count, from the call Group email's newsletter tab makes: the addresses the newsletter goes to, for the count
  // card and Send, and those left out, for More options. It is read once as the page opens; with the page's own Send
  // on, it is read again every few seconds while a newsletter is sending (useSend.ts).
  const send = useNewsletterSend(mayCall, kind)
  const words = useKindWords()
  // With mailTournaments on, the head's two kind links; the title takes the focus once after the kind was changed.
  const kinds = FEATURES.mailTournaments ? kind : undefined
  const title = useRef<HTMLHeadingElement>(null)
  // The heading is drawn afresh as the letter is read and drawn, so the focus is given to it again until the read has
  // answered, then let be.
  const owesTitleFocus = useRef(focusTitle)
  useEffect(() => {
    if (!owesTitleFocus.current) return
    title.current?.focus()
    if (issue.status !== 'loading') owesTitleFocus.current = false
  }, [issue.status])
  // The tournament kind's start step with no announcement open: what it is doing, and why a start did not happen.
  const [startBusy, setStartBusy] = useState<ChooserBusy>(null)
  const [startSaid, setStartSaid] = useState('')
  const [view, setView] = useState<PreviewView>('phone')
  const [previewHidden, setPreviewHidden] = useState(false)
  const [replaced, setReplaced] = useState(false)
  /** Takes the focus once, when the line is first drawn, and not again on a later draw. */
  const focusWhenDrawn = useCallback((node: HTMLElement | null) => node?.focus(), [])

  // The server's switch for the kind is off while the page's is on: said in words, with the way back, and nothing more asked.
  if (mayCall && issue.status === 'failed' && issue.notAvailable) {
    return (
      <div className={DESK} data-slot="newsletter-page">
        <NewsletterHead kinds={kinds} titleRef={title} />
        <div className="mx-auto flex max-w-[1198px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-6 sm:px-6">
          <p role="status" className="text-[15px] text-ink">{NOT_AVAILABLE}</p>
          <Link to={kindPath('newsletter')} className="inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-semibold text-ink underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus">
            Back to the newsletter
          </Link>
        </div>
      </div>
    )
  }

  if (!mayCall || issue.status !== 'ready') {
    return (
      <div className={DESK} data-slot="newsletter-page">
        <NewsletterHead kinds={kinds} titleRef={title} />
        <div className="mx-auto max-w-[1198px] px-4 py-6 sm:px-6">
          {!mayCall ? (
            <p className="text-[15px] text-ink">
              <Link to="/account/security" className="inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus">
                {SECOND_FACTOR_LINE}
              </Link>
            </p>
          ) : issue.status === 'loading' ? (
            // After Try again, the focus waits here while the letter is read, then goes into the letter (autoFocus below).
            <p role="status" tabIndex={-1} ref={replaced ? focusWhenDrawn : undefined} className="text-[15px] text-ink outline-none">
              Loading the letter...
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink">
              <p role="alert">
                The letter could not be read.{issue.loadError && ` ${issue.loadError}`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setReplaced(true)
                  issue.reload()
                }}
                className="inline-flex min-h-11 items-center rounded-md px-2 font-semibold underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus"
              >
                Try again
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  // The tournament kind with no announcement open (design read 6): the head, the kind links and the start step alone,
  // the chooser drawn in place with the event first and the last announcements; no From row, count, bar, test or
  // preview, since an announcement is never made by a first save. A start puts its letter on the page.
  if (kind === 'tournament' && issue.state === 'none') {
    const startFromEvent = async (choice: Choice) => {
      if (startBusy !== null || !choice.about) return
      setStartBusy('starting')
      setStartSaid('')
      setReplaced(false)
      const outcome = await issue.start(choice.from, monthNow(), choice.startedFrom, undefined, choice.about)
      if (outcome.kind === 'busy') return
      // Cleared on a start too, so the start step is ready again once this announcement has gone.
      setStartBusy(null)
      if (outcome.kind !== 'started') setStartSaid(startFailedWords(outcome, words))
    }
    return (
      <div className={DESK} data-slot="newsletter-page">
        <NewsletterHead kinds={kinds} titleRef={title} saved={{ line: issue.line, onTryAgain: issue.saveNow, onShowTheirs: () => void issue.showTheirs() }} />
        <div className="mx-auto max-w-[760px] px-4 py-4 sm:px-6">
          <TemplateChooser
            inline
            open
            onClose={() => {}}
            phone={false}
            opener={() => null}
            onUse={(choice) => void startFromEvent(choice)}
            busy={startBusy}
            said={startSaid}
            asking={null}
            onAnswer={() => {}}
            letterBody=""
            letterHasWords={false}
            emptyLink={
              <Link to={kindPath('newsletter')} className="inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-semibold text-ink underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus">
                Back to the newsletter
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  return (
    <NewsletterLetter
      key={issue.letterKey}
      issue={issue}
      kinds={kinds}
      titleRef={title}
      send={send}
      view={view}
      onView={setView}
      previewHidden={previewHidden}
      onPreviewHidden={setPreviewHidden}
      autoFocus={replaced}
      onShowTheirs={() => {
        setReplaced(true)
        void issue.showTheirs()
      }}
      // A letter a start puts on the page gives the focus to the first step, so the letter's own caret is not taken there.
      onStarting={() => setReplaced(false)}
    />
  )
}

/**
 * The chooser's words while the letter on the page holds a time (decision 56, answer 3): a new letter is not started,
 * and the scheduled letter is offered instead, by going back to it.
 */
function ChooserScheduled({ words, onBack }: { words: string; onBack: () => void }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1" data-slot="chooser-scheduled">
      <p className="text-[15px] text-ink">{words}</p>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-semibold text-ink underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus"
      >
        Back to the scheduled letter
      </button>
    </div>
  )
}

interface NewsletterLetterProps {
  issue: Issue
  /** The count and the state of the page's own Send (useSend.ts). */
  send: NewsletterSend
  view: PreviewView
  onView: (view: PreviewView) => void
  previewHidden: boolean
  onPreviewHidden: (hidden: boolean) => void
  autoFocus: boolean
  onShowTheirs: () => void
  /** A start is being sent from the chooser. */
  onStarting: () => void
  /** With mailTournaments on, the kind on show, for the head's links. */
  kinds?: LetterKind
  /** The page title's ref, which takes the focus after the kind is changed. */
  titleRef?: Ref<HTMLHeadingElement>
}

/** One letter on the page, drawn afresh each time a letter takes the place of the one before. */
function NewsletterLetter({ issue, send, view, onView, previewHidden, onPreviewHidden, autoFocus, onShowTheirs, onStarting, kinds, titleRef }: NewsletterLetterProps) {
  const reach = send.reach
  const kindWords = useKindWords()
  const tournament = kindWords.kind === 'tournament'
  // A club tournament announcement's club and event (change E), checked before anything is drawn from them.
  const announcement = tournament ? issue.announcement : null
  const event = eventOf(announcement)
  const look: TournamentLook | undefined = tournament
    ? { clubName: announcement?.clubName ?? null, event: announcement?.event ?? null, factsChanged: announcement?.factsChanged ?? false, unread: announcement === null }
    : undefined
  const eventFacts = announcement?.event ?? null
  /** What the Send, schedule and Stop questions name of an announcement: its sender, its event, the dates and its club. */
  const questionAbout: AnnouncementAbout | null = tournament && announcement !== null ? { sender: TOURNAMENT_FROM_WORDS, event: event?.name ?? '', dates: event?.dates ?? '', club: announcement?.clubName ?? null } : null
  /** "Take the new details": why it put no letter on the page, and the block that says the announcement's refusal words. */
  const [retakeSaid, setRetakeSaid] = useState('')
  const [retakeUnread, setRetakeUnread] = useState(false)
  const warning = useRef<HTMLDivElement>(null)
  const sheetWarning = useRef<HTMLDivElement>(null)
  /** The focus is owed to what says why an announcement cannot go, once the page is drawn from the read that found it. */
  const focusHeldOwed = useRef(false)
  useEffect(() => {
    if (!focusHeldOwed.current) return
    focusHeldOwed.current = false
    focusHeld()
  })
  /** "Read the letter again" for an announcement whose club and event could not be read: why it read nothing, if so. */
  const [readAgainSaid, setReadAgainSaid] = useState('')
  // Whether the bar offers Send: switched on and not waiting for the move to Amazon. Help's step 6 says the same.
  const barSends = send.state !== 'off' && send.state !== 'waits'
  const [month, setMonth] = useState(issue.letter.monthLabel)
  const [subject, setSubject] = useState(issue.letter.subject)
  const [preheader, setPreheader] = useState(issue.letter.preheader)
  // "Add the official LCA logo", on unless the letter holds it off: left out of the draft until then or until a person
  // presses it, so a save leaves the stored choice alone.
  const [logo, setLogo] = useState<boolean | undefined>(issue.letter.logo)
  const [body, setBody] = useState(issue.letter.bodyHtml)
  // The side draws the letter as the editor holds it, never the words as they came, so it starts with the band alone.
  const [preview, setPreview] = useState<LetterDraft>({ ...issue.letter, bodyHtml: '' })
  const [bigger, setBigger] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  // More options is closed whenever the page opens on a letter.
  const [moreOpen, setMoreOpen] = useState(false)
  // The chooser, the page's own as More options is, the question before a letter that holds words is replaced, what the
  // chooser is doing, and why a start did not happen; all closed and empty whenever a letter is drawn.
  const [chooserOpen, setChooserOpen] = useState(false)
  const [asking, setAsking] = useState<Choice | null>(null)
  const [busy, setBusy] = useState<ChooserBusy>(null)
  const [said, setSaid] = useState('')
  // "Send a test to me" while it is on its way, and what the bar's status line says; empty whenever a letter is drawn.
  const [testing, setTesting] = useState(false)
  const [barSaid, setBarSaid] = useState<BarSaid | null>(null)
  // Send's question, with the letter it names, and whether a press is being made: one press at a time, however fast
  // the presses come, and the control it came from, which takes the focus back as the question closes. The question
  // keeps the choice it was asked with, so its words, its number and the send name the same people.
  const [sendAsking, setSendAsking] = useState<(SendAsking & { named: SendNamed; choice: SendChoice; mode: AskMode }) | null>(null)
  // Sending later: a time on its way from the question, the change window, and a choice of the scheduled button at work.
  const [scheduling, setScheduling] = useState(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [changing, setChanging] = useState<{ day: string; time: string } | null>(null)
  const [changePosting, setChangePosting] = useState(false)
  const [changeError, setChangeError] = useState<string | null>(null)
  const [laterBusy, setLaterBusy] = useState(false)
  const [heldBackNote, setHeldBackNote] = useState(false)
  const changedFrom = useRef<HTMLElement | null>(null)
  // Help opened by its own button adds its part on sending later; opened by itself the first time, it is as it was.
  const [helpAsked, setHelpAsked] = useState(false)
  // Sending later, with mailLater on and the server giving the letter's time in its read; null otherwise.
  const laterOn = FEATURES.mailLater && FEATURES.mailPageSend
  const later = laterOn ? issue.later : null
  const timed = later && later.status !== 'draft' ? later.schedule : null
  const { now, mark: markNow } = useLaterClock(timed !== null)
  const { role, seats } = useAuth()
  // Rule 22: typed addresses are shown only to an LCA admin or the President seat's holder; anyone else sees how many.
  const stored = later?.choice ?? null
  const keptCount = stored && stored.extraEmails === null ? stored.extraCount : 0
  // With mailSendWiden on: who the one send adds to the list, the count for it being read again, and why it could not be.
  const sendChoice = useRef<SendChoice>({ alsoEnded: false, extraEmails: [] })
  const countAsk = useRef(0)
  const [countReading, setCountReading] = useState(false)
  const [countError, setCountError] = useState<string | null>(null)
  // Decision 86: "Who gets it", opened from "Add people", holds the choice apart from the Send. The page keeps it while
  // open, with the total the server read for it, and clears it once a send is made or a fresh letter is started; it is
  // never saved anywhere.
  const [whoOpen, setWhoOpen] = useState(false)
  // A letter whose choice is stored with its time, or kept after "Do not send it", opens on that choice (rule 21);
  // typed addresses the person is not shown are kept by count alone (keptCount), never in the choice.
  const [whoChoice, setWhoChoice] = useState<SendChoice>(() => (stored ? { alsoEnded: stored.alsoEnded, extraEmails: stored.extraEmails ?? [] } : NO_ONE_ADDED))
  const [whoTotal, setWhoTotal] = useState<number | null>(null)
  // The box for extra addresses is drawn only for someone the server lets add them: an LCA admin or the president.
  const mayAddAddresses = role === 'lca_admin' || holdsPresidentSeat(seats)
  const pressing = useRef(false)
  const posting = useRef(false)
  const askedFrom = useRef<HTMLElement | null>(null)
  const [stopAsking, setStopAsking] = useState(false)
  // The first step's cue plays once only, as the page opens on its first letter when that letter holds no words, from
  // the moment the letter is drawn until something is written. It is held while Help is open: Help opening by itself
  // turns on in the same update as `drawn`, so the cue first plays as Help closes, if the letter still holds no words
  // and the focus is not in the bar (FootBar's usePickCue), and Help opened over a cue that is playing stops it.
  const [opensEmpty] = useState(() => issue.letterKey === 1 && !holdsWords(issue.letter, kindWords.kind, eventFacts))
  const [drawn, setDrawn] = useState(false)
  // Help's walkthrough, and Help itself, which takes the focus back as it closes.
  const [helpOpen, setHelpOpen] = useState(false)
  const helpButton = useRef<HTMLButtonElement>(null)
  // Under 768 pixels the phone's bar, "See the email" in it, and More options at the page's end.
  const phone = !useTabletScreen()
  const wideScreen = useWideScreen()
  const carry = useFocusCarry()
  const desk = useRef<HTMLDivElement>(null)
  const side = useRef<HTMLDivElement>(null)
  /** The control that opened the email's sheet, which takes the focus back as it closes. */
  const opener = useRef<HTMLButtonElement | null>(null)
  const previewPause = useRef<number | undefined>(undefined)
  /**
   * Whether this letter is still the one on the page: a save or a read made for a start that answers after it has gone
   * starts nothing, and saveFirst then sends no save to learn who changed the letter; a save of the words on the page
   * over one of the page's own saves the read finds still goes, as the page's leave save would.
   */
  const live = useRef(true)
  const words: LetterDraft = { monthLabel: month, subject, preheader, bodyHtml: body, ...(logo !== undefined ? { logo } : {}) }

  useEffect(() => () => window.clearTimeout(previewPause.current), [])

  // A letter drawn with a stored choice that adds anyone: its total is read once, as "Who gets it" reads one.
  const [readStoredTotal] = useState(() => FEATURES.mailSendWiden && laterOn && stored !== null && (stored.alsoEnded || stored.extraCount > 0))
  useEffect(() => {
    if (readStoredTotal) void whoChanged(whoChoice)
    // Once, as the letter is drawn; later choices are read as they are made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readStoredTotal])

  // From a letter's time until it is sent or held, the page reads it again every minute, and the count with it, so the
  // send the site makes is followed here, and a letter not sent yet says why (rule 19).
  const { refreshLater } = issue
  const { reread } = send
  const due = timed !== null && (later?.status === 'not_sent_yet' || phaseAt(timed.sendAt, now) === 'due')
  useEffect(() => {
    if (!due) return
    const timer = window.setInterval(() => {
      void refreshLater()
      void reread()
    }, LATER_READ_MS)
    return () => window.clearInterval(timer)
  }, [due, refreshLater, reread])
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  // A letter a start put on the page: the focus goes at once to the first step, which opened the chooser, drawn afresh
  // with the letter, by a plain focus, which brings it into view; the saved line says which choice it came from, once,
  // STARTED_PAUSE_MS later, by a timer set once and cleared as this letter leaves the page. The line's polite region is
  // drawn afresh with the letter, and this effect runs in the same task as that drawing, before the browser shows a
  // frame, so words put in it at once would come with the region itself, which a screen reader does not say.
  const { startedFrom, sayStarted } = issue
  useEffect(() => {
    if (startedFrom === null) return
    carry.find('pick')?.focus()
    const later = window.setTimeout(sayStarted, STARTED_PAUSE_MS)
    return () => window.clearTimeout(later)
  }, [startedFrom, sayStarted, carry])

  // After a send, this letter is drawn afresh with the one the server now holds open: the focus goes at once to Send's
  // step, and the line the send left (who it goes to) is said STARTED_PAUSE_MS later, once, for the reason given above.
  // A line said later, as the send ends or stops, goes in the status line with no pause, the focus left where it is. A
  // line already said, or one this page never saw begin (a second person opening the page while a send is on its way),
  // is said by no letter.
  const { said: sendSaid, markSaid } = send
  const [saidAtDraw] = useState(() => (send.said?.fresh ? send.said.seq : null))
  useEffect(() => {
    if (sendSaid === null || !sendSaid.fresh) return
    const drawnWith = sendSaid.seq === saidAtDraw
    if (drawnWith) carry.find('send')?.focus()
    const later = window.setTimeout(
      () => {
        setBarSaid({ tone: sendSaid.tone, words: sendSaid.words })
        markSaid()
      },
      drawnWith ? STARTED_PAUSE_MS : 0,
    )
    return () => window.clearTimeout(later)
  }, [sendSaid, saidAtDraw, markSaid, carry])

  // A letter "Take the new details" put on the page (change E): the focus goes to the Subject, which may have moved with
  // the details, and the saved line says they were taken, once, STARTED_PAUSE_MS later, as after a start.
  const { retaken, sayRetaken } = issue
  useEffect(() => {
    if (!retaken) return
    document.querySelector<HTMLElement>('[role="group"][aria-label="Who it is from and its subject"] input, [role="group"][aria-label="Who it is from and its subject"] textarea')?.focus()
    const later = window.setTimeout(sayRetaken, STARTED_PAUSE_MS)
    return () => window.clearTimeout(later)
  }, [retaken, sayRetaken])

  /**
   * "Read the letter again" for an announcement whose club and event could not be read: the letter's read alone, its
   * words on the page kept and their saves going on, then the focus to the Subject, whatever the block becomes.
   */
  async function readAgain() {
    setReadAgainSaid('')
    const read = await issue.refreshLater()
    if (!live.current) return
    if (read === 'failed') return setReadAgainSaid('The letter could not be read again. Try again in a moment.')
    document.querySelector<HTMLElement>('[role="group"][aria-label="Who it is from and its subject"] input, [role="group"][aria-label="Who it is from and its subject"] textarea')?.focus()
  }

  /** "Take the new details": what it came to, said in the block, when it put no letter on the page. */
  async function takeNewDetails() {
    if (issue.retaking) return
    setRetakeSaid('')
    setRetakeUnread(false)
    const outcome = await issue.retake(() => live.current)
    if (!live.current || outcome.kind === 'taken' || outcome.kind === 'busy' || outcome.kind === 'gone') return
    setRetakeUnread(outcome.kind === 'unread')
    setRetakeSaid(retakeWords(outcome))
  }

  /** The words on the page changed: the letter saves after its pause, and the side draws it again after a shorter one. */
  function changed(next: Partial<LetterDraft>) {
    const draft: LetterDraft = {
      monthLabel: next.monthLabel ?? month,
      subject: next.subject ?? subject,
      preheader: next.preheader ?? preheader,
      bodyHtml: next.bodyHtml ?? body,
    }
    const nextLogo = 'logo' in next ? next.logo : logo
    if (nextLogo !== undefined) draft.logo = nextLogo
    issue.edit(draft)
    window.clearTimeout(previewPause.current)
    previewPause.current = window.setTimeout(() => setPreview(draft), PREVIEW_PAUSE_MS)
  }

  /** A new month takes the subject with it while the subject is still the old month's own; a subject a person wrote is kept. */
  function onMonthChange(next: string) {
    const following = subject.trim() === defaultSubject(month)
    const nextSubject = following ? defaultSubject(next) : subject
    setMonth(next)
    if (following) setSubject(nextSubject)
    changed({ monthLabel: next, subject: nextSubject })
  }

  /**
   * While the letter fills the window, the keyboard stays inside it, and Escape gives the page back. A key pressed in
   * something drawn over the letter, such as the "Show their letter?" question or the email's sheet, reaches here
   * through React's tree from outside the page, and is that thing's own: Escape there closes it alone. Whether the key
   * was marked handled is not asked, since the letter's editor marks every Escape as its own.
   */
  function onDeskKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!bigger) return
    if (!desk.current?.contains(event.target as Node)) return
    if (event.key === 'Escape') {
      event.preventDefault()
      setBigger(false)
      return
    }
    if (event.key !== 'Tab') return
    const stops = tabStops(desk.current)
    if (stops.length === 0) return
    const first = stops[0]
    const last = stops[stops.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  /** Opens the email's sheet from the control pressed, which takes the focus back as it closes. */
  function openSheet(from: HTMLButtonElement) {
    opener.current = from
    setSheetOpen(true)
  }

  function onPreheaderChange(next: string) {
    setPreheader(next)
    changed({ preheader: next })
  }

  function onLogoChange(next: boolean) {
    setLogo(next)
    changed({ logo: next })
  }

  /** The first step opens the chooser; More options, at a phone's page end or in the bar, closes as it does. */
  function openChooser() {
    setMoreOpen(false)
    setSaid('')
    setChooserOpen(true)
  }

  // Open on a saved template from My LCA (?templates=open): the chooser opens once, as the letter is first drawn.
  const [asked] = useSearchParams()
  const templatesAsked = useRef(asked.get('templates') === 'open' && !tournament)
  useEffect(() => {
    if (!templatesAsked.current) return
    templatesAsked.current = false
    openChooser()
    // Once, on the first draw; openChooser only sets state.
  }, [])

  /** Escape, Close or a press outside it: never while a letter is being started, which then puts its own letter here. */
  function closeChooser() {
    if (busy !== null) return
    setAsking(null)
    setChooserOpen(false)
  }

  /**
   * The words on the page saved first, or, with nothing to save, the server's letter read to learn that it is still the
   * one the page holds (saveFirst), the chooser saying which it is doing. False when either cannot be had, the chooser
   * then saying why, staying open, since it hides the saved line; and false once this letter has left the page, when
   * nothing is started and saveFirst sends no save to learn who changed the letter.
   */
  async function heldFirst(): Promise<boolean> {
    setBusy('checking')
    const first = await issue.saveFirst(() => setBusy('saving'), () => live.current)
    if (!live.current) return false
    setBusy(null)
    if (first === 'saved') return true
    setSaid(NOT_SAVED_FIRST[first])
    return false
  }

  /**
   * "Use this": nothing is started until the server holds every word on the page as the page knows it (heldFirst), so
   * nothing a person wrote is left only on the page and the question is asked of the letter the server would keep. Then
   * a letter that holds words is replaced only once the question has been answered.
   */
  async function use(choice: Choice) {
    if (busy !== null || asking !== null) return
    // A letter that holds a time is never set aside: the chooser says so and starts nothing (decision 56, answer 3).
    if (timed) return setSaid(chooserScheduled(timed.sendAt))
    setSaid('')
    if (!(await heldFirst())) return
    if (holdsWords(words, kindWords.kind, eventFacts)) setAsking(choice)
    else await begin(choice)
  }

  /** The question's answer. The question may have stood open a while, so "Replace it" asks again that the server's letter is still the page's. */
  function answer(replace: boolean) {
    const choice = asking
    setAsking(null)
    if (replace && choice) void replaceWith(choice)
  }

  async function replaceWith(choice: Choice) {
    if (await heldFirst()) await begin(choice)
  }

  /**
   * The start itself, for the month the page is on, with the subject of its own a letter set aside takes back for its
   * month; on success this letter is replaced, so nothing more is done here, nor for a start asked for while one is on
   * its way, which sends nothing ('busy'): the one on its way says what it comes to.
   */
  async function begin(choice: Choice) {
    setBusy('starting')
    onStarting()
    // An announcement is started for the month now, sent quietly, from the event chosen, its subject the server's.
    const outcome = tournament
      ? await issue.start(choice.from, monthNow(), choice.startedFrom, undefined, choice.about)
      : await issue.start(choice.from, month, choice.startedFrom, choice.subjectBack)
    if (outcome.kind === 'started' || outcome.kind === 'busy') return
    setBusy(null)
    setSaid(startFailedWords(outcome, kindWords))
  }

  /**
   * "Send a test to me": one test at a time, the step saying so while it is on its way and the status line saying it
   * to a screen reader; then what it came to, in words. Nothing is said for a letter that has left the page meanwhile.
   */
  async function sendTest() {
    if (testing) return
    setTesting(true)
    setBarSaid({ tone: 'busy', words: 'Sending a test to your address.' })
    const outcome = await issue.sendTest(() => live.current)
    if (!live.current) return
    setTesting(false)
    setBarSaid(testSaid(outcome))
  }

  /** Send drawn quiet says why on a press: switched off, that it is not here yet; on, while the newsletter goes through Resend, why it waits. */
  function sendNotYet() {
    setBarSaid({ tone: 'note', words: send.state === 'waits' ? kindWords.waitsForSes : SEND_NOT_HERE_YET })
  }

  /** Send did not ask: why, in words, with nothing sent and the focus left on Send. */
  function sendHeld(words: string, tone: BarSaid['tone'] = 'not-sent') {
    pressing.current = false
    send.setLocal(null)
    setBarSaid({ tone, words })
  }

  /**
   * The focus to what says why an announcement cannot go now: its block, the sheet's while the email's sheet is open; or,
   * where a held scheduled letter's reason is said in the head alone, that line.
   */
  function focusHeld() {
    const block = sheetOpen ? sheetWarning.current : warning.current
    if (block) return block.focus()
    // The head's line is behind the email's sheet while it is open, so it is a place for the focus only with the sheet closed.
    if (sheetOpen) return
    const line = document.querySelector<HTMLElement>('[data-slot="later-line"]')
    if (!line) return
    line.tabIndex = -1
    line.focus()
  }

  /**
   * Send, switched on: the letter is saved and checked first, then the count is read again, and only then is the
   * question asked, with the count just read. Each reason not to ask is said in words, and nothing is sent.
   */
  async function sendPress(from?: HTMLElement | null, mode: AskMode = 'send') {
    if (pressing.current || (send.state !== 'ready' && send.state !== 'unknown')) return
    // A refusal the server would give now (changed details, or a lasting cause) opens no question: the focus goes to the
    // block that says it (design read 4), the sheet's while the email's sheet is open.
    if (tournament && (announcement === null || heldNow(announcement))) return focusHeld()
    pressing.current = true
    askedFrom.current = from ?? carry.find('send')
    send.setLocal('preparing')
    setBarSaid({ tone: 'note', words: 'Checking the letter...' })
    // "Send now" in the last 10 minutes with words typed since it closed: those cannot be saved, so the letter as stored
    // is named, and the question says why (rule 8).
    const closedNow = mode === 'now' && issue.heldBack()
    setHeldBackNote(closedNow)
    const ready = closedNow
      ? issue.prepareStored()
      : await issue.prepareSend(() => setBarSaid({ tone: 'note', words: 'Saving your words first...' }), () => live.current)
    if (!live.current) return
    if ('notSaved' in ready) return sendHeld(ready.notSaved === 'unchecked' ? kindWords.sendFailed : SEND_NOT_SAVED[ready.notSaved])
    if ('empty' in ready) return sendHeld(SEND_NO_WORDS)
    if ('gap' in ready) return sendHeld(SEND_GAP[ready.gap])
    const fresh = await send.reread()
    if (!live.current) return
    if (fresh === null) return sendHeld(SEND_COUNT_UNREAD)
    if (fresh.sendsThrough === 'resend') return sendHeld(kindWords.waitsForSes, 'note')
    if (fresh.summary.recent.some((row) => row.status === 'sending')) return sendHeld(kindWords.alreadySending)
    if (fresh.summary.willGet === 0) return sendHeld(kindWords.nobodyOnList)
    // Sending later: the warnings and who a letter given a time goes to are read again now, for the words just saved.
    // A letter started or first saved here has not had its time read: it is read now, so "Schedule it" is offered. An
    // announcement is always read again, and a refusal its event would bring now opens no question.
    if (tournament) {
      const read = await issue.refreshLater()
      if (!live.current) return
      if (read === 'failed') return sendHeld(LETTER_UNREAD)
      // The letter left its open place, or the saving stopped: the page and its saved line say what happened.
      const held = read === null || heldNow(read.announcement ?? null) || read.announcement === undefined
      if (held) {
        pressing.current = false
        send.setLocal(null)
        setBarSaid(null)
        // The block is drawn from that read: the focus goes to it once the page has been drawn with it.
        if (read !== null) focusHeldOwed.current = true
        return
      }
    } else if (later || (laterOn && issue.laterUnread())) await issue.refreshLater()
    if (!live.current) return
    // The question asks with the number for the choice "Who gets it" holds, read again now by the code the send uses.
    // "Send now" asks for the choice stored with the time, which the server reads for itself (rule 21).
    let willGet = fresh.summary.willGet
    const keptNow = issue.later?.choice ?? null
    const chosen = mode === 'now' ? (keptNow ? { alsoEnded: keptNow.alsoEnded, extraEmails: keptNow.extraEmails ?? [] } : NO_ONE_ADDED) : FEATURES.mailSendWiden ? whoChoice : NO_ONE_ADDED
    const countBody = mode === 'now' ? {} : chosenBody(chosen)
    if (mode === 'now' ? keptNow !== null && (keptNow.alsoEnded || keptNow.extraCount > 0) : widens(chosen) || keptCount > 0) {
      try {
        const answer = await sendNewsletterIssue({ ...ready.named, ...countBody, countOnly: true }, kindWords.kind)
        if (!live.current) return
        if (!('count' in answer)) return sendHeld(SEND_COUNT_UNREAD)
        willGet = answer.count
        // The card takes the number just read as well, so it matches the question after "Not now".
        setWhoTotal(willGet)
      } catch {
        if (!live.current) return
        return sendHeld(SEND_COUNT_UNREAD)
      }
    }
    send.setLocal('asking')
    setBarSaid(null)
    sendChoice.current = chosen
    countAsk.current += 1
    setCountReading(false)
    setCountError(null)
    setScheduleError(null)
    markNow()
    setSendAsking({ named: ready.named, subject: ready.subject, willGet, choice: chosen, mode })
  }

  /**
   * Who the one send adds to the list, as the request names it: past members, and the typed addresses, or, for a person
   * who is not shown the typed addresses kept with the letter, those kept ones by the server's own read (decision 91).
   */
  function chosenBody(choice: SendChoice): Pick<SendNamed, 'alsoEnded' | 'extraEmails' | 'keepStoredExtras'> {
    if (keptCount > 0) return { alsoEnded: choice.alsoEnded, keepStoredExtras: true }
    return { alsoEnded: choice.alsoEnded, extraEmails: choice.extraEmails }
  }

  /**
   * "Who gets it" changed its choice: the number for it is read from the server, by the code the send uses, and Done
   * waits until it answers. Only the last change's answer is kept. The list alone needs no read: the card's own count is it.
   */
  async function whoChanged(choice: SendChoice) {
    setWhoChoice(choice)
    countAsk.current += 1
    const mine = countAsk.current
    setCountError(null)
    setWhoTotal(null)
    const named = issue.named()
    if ((!widens(choice) && keptCount === 0) || named === null) {
      setCountReading(false)
      return
    }
    setCountReading(true)
    try {
      const answer = await sendNewsletterIssue({ ...named, ...(timed ? {} : chosenBody(choice)), countOnly: true }, kindWords.kind)
      if (mine !== countAsk.current || !live.current) return
      setCountReading(false)
      if ('count' in answer) setWhoTotal(answer.count)
      else setCountError(QUESTION_COUNT_UNREAD)
    } catch (error) {
      if (mine !== countAsk.current || !live.current) return
      setCountReading(false)
      setCountError(error instanceof ApiError && error.message !== '' ? error.message : QUESTION_COUNT_UNREAD)
    }
  }

  /**
   * "Change" in the question (decision 86): the question closes as "Not now" does, nothing sent, and "Who gets it" opens
   * with the choice as it stands. The choice is changed there and only there.
   */
  function sendChange() {
    sendAnswer(false)
    setWhoOpen(true)
  }

  /** Send's question answered. "Not now" closes it with nothing sent; "Send" sends the letter it names, once. */
  function sendAnswer(yes: boolean) {
    if (!yes) {
      pressing.current = false
      setSendAsking(null)
      send.setLocal(null)
      return
    }
    if (sendAsking === null || posting.current || countReading || countError !== null) return
    posting.current = true
    countAsk.current += 1
    // "Send now" names the letter alone: who it goes to is the choice stored with its time (rule 21).
    if (sendAsking.mode === 'now') return void sendNamed(sendAsking)
    const { alsoEnded, extraEmails } = sendChoice.current
    const widened = alsoEnded || extraEmails.length > 0 || keptCount > 0
    // Untouched, the request is exactly the one before decision 85: the letter's id and version alone.
    void sendNamed(widened ? { ...sendAsking, named: { ...sendAsking.named, ...chosenBody(sendChoice.current) } } : sendAsking)
  }

  /**
   * "Schedule for ..." in the question (decision 88): the time given for the choice the question was asked with, the
   * typed addresses only from someone who may type them (anyone else's stored ones are kept by the server). Done, the
   * question closes and the bar says when; refused in the server's words, the question stays open and says why.
   */
  async function scheduleFromQuestion(day: string, time: string) {
    if (sendAsking === null || scheduling) return
    const choice = sendAsking.choice
    setScheduling(true)
    setScheduleError(null)
    const asked = mayAddAddresses ? { day, time, alsoEnded: choice.alsoEnded, extraEmails: choice.extraEmails } : { day, time, alsoEnded: choice.alsoEnded }
    const outcome = await issue.schedule(asked, () => live.current)
    if (outcome.kind === 'gone' || !live.current) return
    setScheduling(false)
    if (outcome.kind === 'refused' && outcome.words !== '') return setScheduleError(outcome.words)
    pressing.current = false
    setSendAsking(null)
    send.setLocal(null)
    if (outcome.kind === 'scheduled') setBarSaid(outcome.schedule ? { tone: 'sent', words: scheduledSaid(outcome.schedule.sendAt, false) } : null)
    else setBarSaid({ tone: 'not-sent', words: scheduleFailedWords(outcome) })
  }

  /** "Change the day or time", from the scheduled button: the window filled with the letter's time. */
  function openChange(from: HTMLElement) {
    if (!timed) return
    changedFrom.current = from
    markNow()
    setChangeError(null)
    setChanging(boxesOf(timed.sendAt) ?? { day: '', time: '' })
  }

  /** The new time saved, for the choice stored with it; refused in the server's words, the window says why and stays. */
  async function saveChange(day: string, time: string) {
    if (changePosting) return
    setChangePosting(true)
    setChangeError(null)
    const outcome = await issue.schedule({ day, time }, () => live.current)
    if (outcome.kind === 'gone' || !live.current) return
    setChangePosting(false)
    if (outcome.kind === 'refused') return setChangeError(outcome.words !== '' ? outcome.words : SCHEDULE_FAILED)
    setChanging(null)
    if (outcome.kind === 'scheduled') setBarSaid(outcome.schedule ? { tone: 'sent', words: scheduledSaid(outcome.schedule.sendAt, true) } : null)
    else setBarSaid({ tone: 'not-sent', words: scheduleFailedWords(outcome) })
  }

  /**
   * "Do not send it": the time taken away and the letter a draft again, nothing deleted, so no question is asked. The
   * focus is on the scheduled button as it goes, so it passes to the Send drawn in its place.
   */
  async function stopSchedule() {
    if (laterBusy) return
    setLaterBusy(true)
    const outcome = await issue.schedule({ stop: true }, () => live.current)
    if (outcome.kind === 'gone' || !live.current) return
    setLaterBusy(false)
    setBarSaid(outcome.kind === 'scheduled' ? { tone: 'note', words: STOPPED_SAID } : { tone: 'not-sent', words: scheduleFailedWords(outcome) })
  }

  /**
   * The send is on its way: who it goes to, said once, and the bar follows it from here. Send stays held until the count
   * is read again, so the next control drawn in its place is Stop sending, never the fresh letter's Send.
   */
  function sendStarted(subject: string, total: number, pressedAt: number) {
    setSendAsking(null)
    // Once sent, the choice "Who gets it" held is cleared. A fresh letter needs no clear of its own: this part is drawn
    // again under a new key (letterKey) for it, so its choice starts empty.
    setWhoOpen(false)
    setWhoChoice(NO_ONE_ADDED)
    setWhoTotal(null)
    send.setLocal('started')
    send.say(`“${subject}” is sending to ${total.toLocaleString('en-US')} ${total === 1 ? 'person' : 'people'}. It goes on if you close this page.`, 'note')
    // A short list can end before any read sees it sending: the first read that answers then says how it ended.
    send.started((row) => row.subject === subject && madeSince(row.createdAt, pressedAt))
    // A failed read keeps 'started'; the hook reads again until one answers.
    void send.reread().then((answer) => {
      if (answer) send.setLocal(null)
    })
  }

  async function sendNamed(asked: SendAsking & { named: SendNamed }) {
    const pressedAt = Date.now()
    send.setLocal('posting')
    const outcome = await issue.sendLetter(asked.named, () => live.current)
    if (outcome.kind === 'gone') return
    // A send that went is followed even once its letter has left the page: the send's line is the desk's, not the letter's.
    if (outcome.kind !== 'sent' && !live.current) return
    if (outcome.kind === 'sent') {
      posting.current = false
      pressing.current = false
      sendStarted(asked.subject, outcome.total, pressedAt)
      return
    }
    let words = kindWords.sendFailed
    if (outcome.kind === 'conflict') words = SEND_CHANGED_HERE
    else if (outcome.kind === 'moved') words = 'Nothing was sent, since your words changed as it went. Press Send again.'
    else if (outcome.status !== undefined && outcome.words !== '') words = outcome.words
    else {
      // No answer came. The letter moves on when it is sent, but also when someone else starts a fresh one, so it went
      // only if the count read again shows a send going (none was at the press) or one of its subject made since the
      // press; else nothing is claimed. A short list goes in one go, so its send may have ended by the read.
      const moved = await issue.afterNoAnswer()
      if (moved === true) {
        const fresh = await send.reread()
        posting.current = false
        pressing.current = false
        send.setLocal(null)
        const going = fresh?.summary.recent.find((row) => row.status === 'sending') ?? null
        const ended = going ? null : (fresh?.summary.recent.find((row) => row.subject === asked.subject && madeSince(row.createdAt, pressedAt)) ?? null)
        if (ended) {
          setSendAsking(null)
          send.say(sentWords(ended, kindWords), ended.sentCount > 0 ? 'sent' : 'not-sent')
        } else if (going) sendStarted(going.subject, going.totalRecipients, pressedAt)
        else {
          setSendAsking(null)
          setBarSaid(null)
        }
        return
      }
      if (!live.current) return
      // Neither answered: nothing is said that claims the letter did or did not go.
      if (moved === null) words = ''
    }
    // Refused: the question closes, its focus going back to Send, and the bar says why.
    posting.current = false
    pressing.current = false
    setSendAsking(null)
    send.setLocal(null)
    setBarSaid(words === '' ? null : { tone: 'not-sent', words })
  }

  /**
   * Stop's question answered. "Keep sending" or Escape leaves the send going. "Stop sending" stops it, then the count is
   * read again and the bar says how many were sent; when nothing was sending by then, it says so and the read ends in
   * the send's own end line. Stop and the Send drawn in its place both hold the carry's 'send', so the focus goes
   * from one to the other. A phone's bar draws no Send in Stop's place, so there the focus goes to "See the email",
   * where the email's own Send is, unless the person has put it somewhere else meanwhile.
   */
  async function stopAnswer(yes: boolean) {
    setStopAsking(false)
    if (!yes || send.state !== 'sending') return
    send.setLocal('stopping')
    try {
      await stopNewsletter(kindWords.kind)
      await send.afterStop()
    } catch (error) {
      if (error instanceof ApiError && error.message !== '') send.say(error.message, 'note')
      await send.reread()
    }
    send.setLocal(null)
    if (phone) {
      setTimeout(() => {
        const at = document.activeElement
        if (at === null || at === document.body || !at.isConnected) carry.find('see')?.focus()
      }, 0)
    }
  }

  const moreOptions = (place: 'bar' | 'end') => (
    <MoreOptions
      place={place}
      open={moreOpen}
      onOpenChange={setMoreOpen}
      preheader={preheader}
      onPreheaderChange={onPreheaderChange}
      logo={tournament ? undefined : logo !== false}
      onLogoChange={onLogoChange}
      reach={reach}
      carry={carry}
    />
  )
  const count = reach === null || reach === 'failed' ? reach : reach.willGet
  // With people added in "Who gets it", or a stored choice that adds any, the card and the bar read the total for the
  // choice; while it is read, no number.
  const wide = widens(whoChoice) || keptCount > 0
  const chosenCount = FEATURES.mailSendWiden && wide ? (whoTotal ?? (countReading ? null : 'failed')) : count
  // The gold step reads "Review and send" whenever the page's own Send works with mailSendWiden on (decision 86).
  const review = FEATURES.mailSendWiden && send.state !== 'off' && send.state !== 'waits'
  // "Add people" needs the page's own Send working, the list's own number and a letter the server holds, which the read
  // for a choice names. While Send gets ready to ask, it opens nothing, so the choice cannot change under the question.
  // While the letter holds a time who it goes to is the time's (rule 21), so it is not offered.
  const mayAdd = review && typeof count === 'number' && issue.state === 'draft' && timed === null
  /** Who the choice adds to the list, in the card's short line: typed addresses kept and not shown by count alone. */
  const lineFor = (listCount: number, choice: SendChoice) => (keptCount > 0 ? keptLine(listCount, choice.alsoEnded, keptCount, false, kindWords) : addedLine(listCount, choice))
  const addCard = mayAdd
    ? {
        onAdd: () => {
          if (send.state !== 'preparing') setWhoOpen(true)
        },
        line: lineFor(count, whoChoice),
      }
    : undefined
  // The question's summary is of the choice it was asked with; for the list alone, with the number read just before it.
  // "Send now" names the choice stored with the time, the typed addresses by count to anyone not shown them.
  const askedChoice = sendAsking?.choice ?? whoChoice
  const askedLine =
    typeof count === 'number'
      ? sendAsking?.mode === 'now' && stored
        ? keptLine(count, stored.alsoEnded, stored.extraCount, stored.extraEmails !== null, kindWords)
        : (lineFor(count, askedChoice) ??
          (tournament ? `${(sendAsking?.willGet ?? count).toLocaleString('en-US')} on ${kindWords.list}` : `${(sendAsking?.willGet ?? count).toLocaleString('en-US')} on the LCA newsletter list`))
      : ''
  // Sending later's pieces: the date offered, the button in Send's box, and the head's line.
  const offered = later && !timed ? suggestedTime(later.lastSentAt, now) : null
  const timedWords = timed ? boxesOf(timed.sendAt) : null
  const scheduledView: ScheduledView | null =
    timed && later
      ? {
          sendAt: timed.sendAt,
          status: later.status === 'not_sent_yet' ? 'not_sent_yet' : 'scheduled',
          scheduledBy: timed.scheduledBy,
          scheduledAt: timed.scheduledAt,
          busy: laterBusy || changePosting || send.state === 'preparing' || send.state === 'posting' || send.state === 'started',
          onChangeTime: openChange,
          onSendNow: (from) => void sendPress(from, 'now'),
          onStop: () => void stopSchedule(),
        }
      : null
  const storedWho = typeof count === 'number' ? keptLine(count, stored?.alsoEnded ?? false, stored?.extraCount ?? 0, stored?.extraEmails !== null, kindWords) : kindWords.list

  const saved: SavedLineProps = { line: issue.line, onTryAgain: issue.saveNow, onShowTheirs }
  return (
    <div
      ref={desk}
      role={bigger ? 'dialog' : undefined}
      aria-modal={bigger || undefined}
      aria-label={bigger ? 'The letter, made bigger' : undefined}
      onKeyDown={onDeskKey}
      className={bigger ? BIGGER : DESK_WITH_BAR}
      data-slot="newsletter-page"
    >
      <NewsletterHead
        kinds={kinds}
        titleRef={titleRef}
        // An announcement's month is not its own: it is sent quietly and never shown (change E).
        month={tournament ? '' : month}
        state={issue.state}
        saved={saved}
        bigger={bigger}
        onSeeEmail={openSheet}
        sheetOpen={sheetOpen}
        phone={phone}
        seeRef={carry.hold('see')}
        onHelp={() => {
          setHelpAsked(true)
          setHelpOpen(true)
        }}
        helpOpen={helpOpen}
        helpRef={helpButton}
        scheduled={timed !== null}
        later={later ? <LaterLine later={later} nowMs={now} onScheduleAgain={() => void sendPress(carry.find('send'), 'schedule')} /> : undefined}
      />
      {/* Where the newsletter stands, in one line, whatever the switches: read from the letter's own read. */}
      {!bigger && !tournament && (
        <div className="mx-auto w-full max-w-[1198px] px-4 pt-2.5 sm:px-6">
          <LetterStateLine read={{ state: issue.state, later: issue.later ?? null }} />
        </div>
      )}
      <div
        className={cn(
          // The letter made bigger has the bar at its foot, as the board draws it, with 10 pixels of its tint above the
          // bar: from 768 pixels up its size row stands there, and on a phone More options, which stays at the
          // letter's end, stands between the size row and the bar. Under 1024 pixels the letter is taller than the
          // window, so the page keeps 10 pixels of the desk between the letter, or More options on a phone, and the bar.
          bigger
            ? 'flex min-w-0 flex-1 flex-col bg-lca-gold/20 px-4 pb-2.5 pt-2.5 sm:px-5'
            : 'mx-auto w-full max-w-[1198px] px-4 pt-2.5 sm:px-6 max-lg:pb-2.5 lg:grid lg:gap-x-8',
          !bigger && (previewHidden ? 'lg:grid-cols-[minmax(0,1fr)_auto]' : 'lg:grid-cols-[minmax(0,806px)_312px] lg:justify-center'),
        )}
      >
        <section className={cn('@container min-w-0', bigger && 'flex flex-1 flex-col')}>
          <div className={cn('flex min-w-0 flex-col gap-2.5', bigger && 'flex-1')}>
            <FromSubjectRow
              subject={subject}
              stacked={bigger}
              announcement={tournament ? { clubName: announcement?.clubName ?? null, known: announcement !== null } : undefined}
              readOnly={issue.retaking}
              onSubjectChange={(next) => {
                setSubject(next)
                changed({ subject: next })
              }}
            />
            {tournament && (
              <AnnouncementNotice
                announcement={announcement}
                onTake={() => void takeNewDetails()}
                taking={issue.retaking}
                said={announcement === null ? readAgainSaid : retakeSaid}
                onReadAgain={retakeUnread ? () => issue.reload() : announcement === null ? () => void readAgain() : undefined}
                hideFault={later?.heldReason != null}
                blockRef={warning}
              />
            )}
            <LetterEditor
              initialHtml={issue.letter.bodyHtml}
              month={month}
              // An announcement's month is neither shown nor edited (change E): its band draws the event.
              onMonthChange={tournament ? () => {} : onMonthChange}
              eventBand={
                tournament
                  ? {
                      // Its club not read, the band claims none: neither a club's nor LCA's own.
                      label: announcement === null ? 'Tournament announcement' : `${LOOK_WORDS.bandLabel} ${announcement.clubName ?? LOOK_WORDS.lca}`,
                      name: event?.name ?? '',
                      when: event ? [event.dates, event.city].filter((part): part is string => part !== null && part !== '').join(' · ') : '',
                    }
                  : undefined
              }
              readOnly={issue.retaking}
              onChange={(html) => {
                setBody(html)
                changed({ bodyHtml: html })
              }}
              bigger={bigger}
              onBiggerChange={setBigger}
              autoFocus={autoFocus}
              onReady={(html) => {
                setPreview((now) => ({ ...now, bodyHtml: html }))
                setDrawn(true)
                // Help opens by itself once in this browser, as the letter is first drawn on a ready page; the key is
                // written as it opens, so from then on it opens from its button alone. Where the key cannot be written,
                // it does not open by itself at all.
                // Only the newsletter's: the tournament kind opens Help from its button alone (change E).
                if (!tournament && !helpShownBefore() && rememberHelpShown()) setHelpOpen(true)
              }}
            />
            {/* On a phone More options is a part of the page at its end, under the letter and its size row. */}
            {phone && moreOptions('end')}
          </div>
          {/* The saved templates, by name, under the letter; Open opens the chooser where one is used. */}
        </section>
        {/* The email at the side, from 1024 pixels up; under it, the email is the sheet's, and while the letter fills the window, put away. */}
        <div ref={side} hidden={bigger} className="mt-8 flex min-h-0 flex-col max-lg:hidden lg:mt-0">
          <SidePreview letter={preview} view={view} onView={onView} hidden={previewHidden} onHidden={onPreviewHidden} look={look}>
            <CountCard
              count={chosenCount}
              add={addCard}
              row={timed !== null ? true : undefined}
              rowLine={timed !== null && typeof count === 'number' ? lineFor(count, whoChoice) : null}
            />
          </SidePreview>
        </div>
      </div>
      {/*
        The focus goes back to the control that opened the sheet; when the window has crossed 768 pixels while it was open,
        to "See the email" where it is then drawn, the bar's on a phone and the head's on a tablet; past 1024, to the side
        preview's own.
      */}
      <EmailSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        letter={preview}
        look={look}
        notice={
          <>
            <SavedLineNotice line={issue.line} />
            <SheetTestNotice said={barSaid} />
            {tournament && (
              <AnnouncementNotice
                announcement={announcement}
                onTake={() => void takeNewDetails()}
                taking={issue.retaking}
                said={announcement === null ? readAgainSaid : retakeSaid}
                onReadAgain={retakeUnread ? () => issue.reload() : announcement === null ? () => void readAgain() : undefined}
                // The head is behind the sheet, so the sheet says a held letter's cause itself.
                hideFault={false}
                blockRef={sheetWarning}
                className="mt-2"
              />
            )}
          </>
        }
        returnFocus={() => [opener.current, carry.find('see'), ...(side.current?.querySelectorAll<HTMLElement>('button') ?? [])]}
        // On a phone with the page's own Send on, the sheet's foot holds the bar's test and Send too; switched off, while
        // the newsletter goes through Resend, or on a tablet, the foot is "Back to writing" alone, as before.
        sends={
          phone && send.state !== 'off' && send.state !== 'waits' ? (
            <SheetSendRow
              send={{ state: send.state, sending: send.sending }}
              count={chosenCount}
              testing={testing}
              onTest={() => void sendTest()}
              onSend={() => void sendPress(carry.find('sheet-send'))}
              onStop={() => {
                if (send.state === 'sending') setStopAsking(true)
              }}
              carry={carry}
              add={addCard}
              review={review}
              scheduled={scheduledView}
            />
          ) : undefined
        }
      />
      <FootBar
        phone={phone}
        bigger={bigger}
        count={chosenCount}
        moreOptions={!phone && moreOptions('bar')}
        onSeeEmail={openSheet}
        sheetOpen={sheetOpen}
        onPick={openChooser}
        chooserOpen={chooserOpen}
        cue={opensEmpty && drawn && !helpOpen && !holdsWords(words, kindWords.kind, eventFacts)}
        carry={carry}
        onTest={() => void sendTest()}
        testing={testing}
        onSendNotYet={sendNotYet}
        // Switched off, or while the newsletter goes through Resend, Send keeps saying why on a press and sends nothing.
        onSend={send.state === 'off' || send.state === 'waits' ? undefined : () => void sendPress()}
        send={{ state: send.state, sending: send.sending }}
        // Stop is drawn only while switched on and a send is on its way; it asks first.
        onStop={() => {
          if (send.state === 'sending') setStopAsking(true)
        }}
        said={barSaid}
        review={review}
        scheduled={scheduledView}
      />
      <SendQuestion
        asking={stopAsking ? STOP_ASKING : null}
        posting={false}
        onAnswer={(yes) => void stopAnswer(yes)}
        // Back to the Stop that asked: the sheet's while the email sheet is open, else the bar's.
        returnTo={() => (sheetOpen ? carry.find('sheet-send') : null) ?? carry.find('send')}
        words={stopQuestion(kindWords, questionAbout)}
      />
      <SendQuestion
        asking={sendAsking}
        about={questionAbout ?? undefined}
        posting={send.state === 'posting'}
        onAnswer={sendAnswer}
        // Back to the control that asked; once that is gone, the sheet's own while the email sheet is open, as Stop's question.
        returnTo={() => (askedFrom.current?.isConnected ? askedFrom.current : ((sheetOpen ? carry.find('sheet-send') : null) ?? carry.find('send')))}
        review={
          review && typeof count === 'number'
            ? {
                summary: askedLine,
                choice: askedChoice,
                reading: countReading,
                error: countError,
                onChange: sendAsking?.mode === 'now' ? undefined : sendChange,
              }
            : undefined
        }
        later={
          later && sendAsking
            ? {
                mode: sendAsking.mode,
                warnings: { sameWords: later.sameAsLastSent, sameStart: later.sameAsStarted, recent: later.sentInLast12Hours },
                suggestion: offered ? { day: offered.day, time: offered.time, skipped: offered.clockSkipped } : null,
                minDay: todayCentral(now),
                insteadOf: sendAsking.mode === 'now' && timedWords ? `${clockWords(timedWords.time) ?? ''} on ${dayWords(timedWords.day, false) ?? ''}` : undefined,
                note: sendAsking.mode === 'now' && heldBackNote ? CLOSED_SEND_NOW : undefined,
                scheduling,
                error: scheduleError,
                onSchedule: (day, time) => void scheduleFromQuestion(day, time),
              }
            : undefined
        }
      />
      {later && (
        <ChangeTime
          asking={changing}
          who={storedWho}
          minDay={todayCentral(now)}
          posting={changePosting}
          error={changeError}
          onSave={(day, time) => void saveChange(day, time)}
          onClose={() => setChanging(null)}
          returnTo={() => (changedFrom.current?.isConnected ? changedFrom.current : carry.find('send'))}
        />
      )}
      {mayAdd && (
        <WhoGetsIt
          open={whoOpen}
          choice={whoChoice}
          listCount={count}
          total={wide ? whoTotal : count}
          reading={countReading}
          error={countError}
          extras={mayAddAddresses}
          kept={keptCount}
          onChange={(choice) => void whoChanged(choice)}
          onDone={() => setWhoOpen(false)}
          // Back to the "Add people" that opened it: the email sheet's while the sheet is open on a phone, else the side's
          // where the side is shown (1024 pixels up, the letter not filling the window). Where neither is shown, as on a
          // tablet after the question's Change, back to the gold step.
          returnTo={() =>
            (sheetOpen ? document.querySelector<HTMLElement>('[data-slot="email-sheet-foot"] [data-slot="add-people"]') : null) ??
            (!bigger && window.matchMedia?.('(min-width: 1024px)').matches ? side.current?.querySelector<HTMLElement>('[data-slot="add-people"]') : null) ??
            (sheetOpen ? carry.find('sheet-send') : null) ??
            carry.find('send')
          }
        />
      )}
      {/*
        The chooser, drawn in a layer of its own over the page. It comes after the bar here, so that as the window crosses
        768 pixels while it is open, the first step drawn in the bar's new form is on the page by the time the chooser
        places itself from it.
      */}
      <TemplateChooser
        open={chooserOpen}
        onClose={closeChooser}
        phone={phone}
        opener={() => carry.find('pick')}
        onUse={(choice) => void use(choice)}
        busy={busy}
        said={said}
        notice={
          <>
            <SavedLineNotice line={issue.line} />
            {timed && (
              <ChooserScheduled
                words={chooserScheduled(timed.sendAt)}
                onBack={() => {
                  setSaid('')
                  setChooserOpen(false)
                }}
              />
            )}
          </>
        }
        asking={asking}
        onAnswer={answer}
        letterBody={words.bodyHtml}
        letterHasWords={holdsWords({ monthLabel: '', subject: '', preheader: '', bodyHtml: words.bodyHtml })}
        replacing={tournament ? (event?.name ?? undefined) : undefined}
      />
      {/*
        Help's walkthrough. It tells a person to send whenever the bar offers Send: switched on, and not waiting for the
        move to Amazon, including while the count is still being read. Switched off, Send is drawn quiet and the phone's
        sheet holds no Send, so step 6 reads as before.
      */}
      {helpOpen && (
        <HelpWalkthrough
          width={wideScreen ? 'desk' : phone ? 'phone' : 'tablet'}
          sendReady={barSends} phoneSends={barSends}
          sendsLater={helpAsked && later !== null && barSends}
          scheduled={timed !== null}
          onClose={() => {
            setHelpOpen(false)
            setHelpAsked(false)
          }}
          opener={() => helpButton.current}
          notice={<SavedLineNotice line={issue.line} />}
        />
      )}
    </div>
  )
}
