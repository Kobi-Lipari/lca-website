// src/areas/admin/newsletter/SendQuestion.tsx
//
// The one plain question before the newsletter goes to the list (WS16 part two, page step 6, the send half), asked
// from the bar's Send and the email's sheet once the page's own Send is switched on (mailPageSend): "Send to 155
// people?", in the form of the chooser's "Replace this letter?" (TemplateChooser.tsx). An alert dialog over the page,
// the focus on "Not now" as it opens, Escape meaning "Not now", a press outside doing nothing, the site's root inert
// while it is open. While the send is posted its Send reads "Sending..." and neither answer can be pressed again.
// "Stop sending" asks "Stop the newsletter?" in the same form, with its own words passed in.
//
// Since decision 85 (mailSendWiden) the one send may be widened: a tick box for past members (since decision 86 a
// membership that has ended or an account that never had one here), and, for an LCA admin or the president's seat only,
// a box for extra addresses typed or pasted in, checked as Group email checks its own (WidenControls below). Each change
// is reported to the page, which reads the count again from the server; while it reads, Send waits.
//
// Since decision 86 the page makes that choice in "Who gets it" (WhoGetsIt.tsx), which draws WidenControls, and passes
// the question `review` (the summary and "Change") in place of the controls. The question's own `widen` is kept, drawn
// only when `review` is not given, so its tests in admin-newsletter-send-question.test.tsx keep holding the controls'
// rules; the page no longer passes it.
//
// Since decision 88, with mailLater on (`later`): beside the last button, "Schedule it", which opens Day and Time in
// the same window (SendLater.tsx), filled with the next date in the same place in the month as the last newsletter
// sent, and the last button then says exactly what it does ("Schedule for Monday, December 7 at 9:00 AM"). The
// question warns, and never refuses, when the words are the same as the last newsletter sent, or another went out in
// the last 12 hours (rule 16). On a letter given a time, "Send now" asks this same question about who the time was
// given for (rule 21): "Send to 155 people now?", with no "Schedule it" and no "Change".
//
// A letter of another kind, as the Email page's letter to chosen people, gives `letter`: who it goes to and its own
// last sentences, in place of the newsletter list's, with the same title, buttons and "Schedule it".

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { X } from 'lucide-react'
import { MarkedLine, ScheduleFields } from './ScheduleFields'
import { SAME_AS_STARTED, SAME_AS_STARTED_LATER, boxesRefusal, scheduleButtonWords } from './laterWords'
import { NEWSLETTER_KIND_WORDS, useKindWords, type KindWords } from './kindWords'
import { announcesWords, type AnnouncementAbout } from './announcement'
import { NEWSLETTER_MAX_EXTRA_EMAILS, tooManyTypedWords } from '@domain/mail/typedAddresses'
import { pastedAddresses } from '@domain/mail/pastedAddresses'
import { SITE_DOMAIN } from '@domain/mail/address'

/** The site's root, made inert while the question is open, as the chooser, Help and the email's sheet make it. */
const SITE_ROOT_ID = 'root'

/** Who one send goes to besides the list: both off and empty is the list alone. */
export interface SendChoice {
  alsoEnded: boolean
  extraEmails: string[]
}

/** Send's question with the widening controls: the count being read again, its failure, and each change reported. */
export interface SendWiden {
  /** The count for the choice is being read again; Send waits. */
  reading: boolean
  /** The count for the choice could not be read, in words; Send waits. */
  error?: string | null
  /** This person may add extra addresses (an LCA admin or the president's seat, as the server allows); false draws the tick box alone. */
  extras: boolean
  onChange: (choice: SendChoice) => void
}

/** What the question is asked about: the count read just now, and the letter's subject. */
export interface SendAsking {
  willGet: number
  subject: string
}

export interface SendQuestionProps {
  /** The question open, or null while it is closed. */
  asking: SendAsking | null
  /** The send posted and not yet answered. */
  posting: boolean
  /** "Send" gives true, "Not now" or Escape false. */
  onAnswer: (send: boolean) => void
  /** Where the focus goes as it closes: the control that opened it while it is still drawn, else the bar's Send. */
  returnTo: () => HTMLElement | null
  /** Stop's question in the same form: its own title, description and answers. Left out, it is Send's question. */
  words?: SendQuestionWords
  /** Send's question only, with mailSendWiden on: the tick box and the extra addresses. */
  widen?: SendWiden
  /**
   * Send's question only, since decision 86 with mailSendWiden on: who gets it in one line and "Change", which opens
   * "Who gets it" (WhoGetsIt.tsx), in place of the controls. Given, `widen` is not drawn.
   */
  review?: SendReview
  /** With mailLater on: "Schedule it" beside the last button, the warnings, and "Send now" on a letter given a time. */
  later?: SendLaterAsk
  /** A club tournament announcement (change E): who it is from and what it announces, which its question names. */
  about?: AnnouncementAbout
  /** A letter of another kind: who it goes to, and its own last sentences, now and when scheduled. */
  letter?: SendLetterWords
}

/** A letter of another kind's words in the Send's question. */
export interface SendLetterWords {
  /** Who it goes to, in a sentence: "the people in To". */
  goesTo: string
  /** Said after a send now: "A sent email cannot be taken back." */
  cannotTakeBack: string
  /** Said after a schedule: what can still be done until its time. */
  laterNote: string
  /**
   * Who it goes to in the title and the last button, in place of the number, when the page cannot know the number
   * exactly ("the people in To"); left out, the number is said.
   */
  whom?: string
}


/**
 * The Send's question with sending later (decision 88). 'send' is the Send's own, with "Schedule it" beside its last
 * button; 'schedule' opens with Day and Time already shown, as "Schedule it again" asks; 'now' is "Send now" on a
 * letter given a time, with neither "Schedule it" nor "Change".
 */
export interface SendLaterAsk {
  mode: 'send' | 'schedule' | 'now'
  /**
   * What the question warns of, and never refuses (rule 16): the same words as the last one sent, the same words the
   * letter started with (rule 13; said only when the first is not), and one sent in the last 12 hours.
   */
  warnings: { sameWords: boolean; sameStart: boolean; recent: boolean }
  /** What the boxes are filled with as the part opens, or null for empty. */
  suggestion: { day: string; time: string; skipped: boolean } | null
  /** Today's Central day: no day before it can be picked. */
  minDay: string
  /** For 'now': the letter's time, in words ("9:00 AM on Monday, December 7"), which "Send now" goes instead of. */
  insteadOf?: string
  /** For 'now': why words on the page do not go, when there are any (CLOSED_SEND_NOW), said beside a mark. */
  note?: string
  /** The time is being sent: the button says so and neither answer can be pressed again. */
  scheduling: boolean
  /** The server's refusal of the time, in its words, or null. */
  error: string | null
  /** The day and time picked, once the boxes are filled. */
  onSchedule: (day: string, time: string) => void
}

/** The review the gold "Review and send" opens: who gets it in words, and the way back to the choice. */
export interface SendReview {
  /** "155 on the LCA newsletter list", or the count card's line for a widened choice. */
  summary: string
  /** The choice "Who gets it" holds, which the question's sentence says in words. */
  choice: SendChoice
  /** The number for the choice is being read again; Send waits. */
  reading: boolean
  /** The number could not be read, in words; Send waits. */
  error?: string | null
  /** "Change": the page closes the question and opens "Who gets it". Left out, as for "Send now", no "Change" is drawn. */
  onChange?: () => void
}

/** The words of a question asked in this form, for one other than Send's own (Stop's). */
export interface SendQuestionWords {
  title: string
  description: string
  no: string
  yes: string
}

/** Holds the site's root inert while it is drawn; a root made inert by something else is left as it is. */
export function HoldRootInert() {
  useLayoutEffect(() => {
    const root = document.getElementById(SITE_ROOT_ID)
    if (!root || root.hasAttribute('inert')) return
    root.setAttribute('inert', '')
    return () => root.removeAttribute('inert')
  }, [])
  return null
}

/** True when the choice adds anyone to the list. */
const widened = (choice: SendChoice) => choice.alsoEnded || choice.extraEmails.length > 0

/** Who a widened send goes to, in words: the list, and what the choice adds to it. */
function goesTo(choice: SendChoice, words: KindWords = NEWSLETTER_KIND_WORDS): string {
  const more: string[] = []
  if (choice.alsoEnded) more.push('past members')
  if (choice.extraEmails.length > 0) more.push(choice.extraEmails.length === 1 ? 'the extra address' : 'the extra addresses')
  if (words.kind === 'newsletter') return `the LCA newsletter list and also to ${more.join(' and ')}. Each person gets it once. Anyone who chose out or cannot get mail is left out`
  return `${words.list} and also to ${more.join(' and ')}. Each person gets it once. Anyone who chose out or cannot get mail is left out`
}

/** Said beside the box when Send or Done is pressed with addresses typed but not added. */
const PRESS_ADD = 'Press Add to add the addresses typed, or clear the box.'

/** Said after Add when a paste held words that are no address: the addresses were added, these were left out. */
function leftOutWords(invalid: readonly string[]): string {
  const shown = invalid.slice(0, 3).join(', ')
  const more = invalid.length > 3 ? ` and ${(invalid.length - 3).toLocaleString('en-US')} more` : ''
  return `Added the addresses. Left out what is not an email address: ${shown}${more}`
}

/** Said after Add when every address given is among the extra addresses already. */
const ALREADY_ADDED = 'Those addresses are already added.'

/** Said after Add for addresses no list email goes to: the site's own domain. */
function offListWords(offList: readonly string[]): string {
  const shown = offList.slice(0, 3).join(', ')
  const more = offList.length > 3 ? ` and ${(offList.length - 3).toLocaleString('en-US')} more` : ''
  return `Left out, because list email cannot go to an @${SITE_DOMAIN} address: ${shown}${more}`
}

/** True for an address at the site's own domain or under it. */
function atSiteDomain(address: string): boolean {
  const domain = address.slice(address.lastIndexOf('@') + 1)
  return domain === SITE_DOMAIN || domain.endsWith(`.${SITE_DOMAIN}`)
}

export interface WidenControlsProps {
  choice: SendChoice
  setChoice: (next: SendChoice) => void
  widen: SendWiden
  typed: string
  setTyped: (text: string) => void
  /** Send was pressed with addresses left in the box. */
  leftInBox: boolean
}

/** The tick box and the extra addresses: each change is reported, and a text that is no address is refused beside the box. Drawn in "Who gets it" too (WhoGetsIt.tsx). */
export function WidenControls({ choice, setChoice, widen, typed, setTyped, leftInBox }: WidenControlsProps) {
  const [refused, setRefused] = useState<string | null>(null)
  // Said after addresses are added, so a paste that leaves the box empty is never silent.
  const [added, setAdded] = useState<string | null>(null)
  const ids = useId()
  const hintId = `${ids}-hint`
  const refusedId = `${ids}-refused`
  const countId = `${ids}-count`
  const pastId = `${ids}-past`
  const box = useRef<HTMLTextAreaElement>(null)
  const chips = useRef<HTMLUListElement>(null)
  // The address whose Remove takes the focus once an address is removed, or '' for the box when none are left.
  const focusNext = useRef<string | null>(null)
  useLayoutEffect(() => {
    const to = focusNext.current
    if (to === null) return
    focusNext.current = null
    const found = [...(chips.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((b) => b.dataset.email === to)
    ;(found ?? box.current)?.focus()
  }, [choice.extraEmails])
  const change = (next: SendChoice) => {
    setChoice(next)
    widen.onChange(next)
  }
  const remove = (email: string) => {
    const at = choice.extraEmails.indexOf(email)
    const rest = choice.extraEmails.filter((e) => e !== email)
    focusNext.current = rest[at] ?? rest[at - 1] ?? ''
    change({ ...choice, extraEmails: rest })
  }
  const shown = refused ?? (leftInBox ? PRESS_ADD : null)
  const add = (text: string = typed) => {
    if (text.trim() === '') return
    const read = pastedAddresses(text)
    // List email never goes to the site's own domain (the server's list rule, isListAddress), so such an address is said, not dropped in silence.
    const offList = read.addresses.filter(atSiteDomain)
    const invalid = [...read.leftOut, ...offList]
    const valid = read.addresses.filter((e) => !atSiteDomain(e))
    // A paste with no address at all is refused as before; else the addresses are added and the rest left out, said.
    const refuse = (words: string) => {
      // A paste that is refused stays in the box, so it can be seen and mended.
      if (text !== typed) setTyped(text)
      setAdded(null)
      setRefused(words)
    }
    if (valid.length === 0) return refuse(read.leftOut.length === 0 && offList.length > 0 ? offListWords(offList) : `Not a valid email address: ${invalid.slice(0, 3).join(', ')}`)
    const all = [...new Set([...choice.extraEmails, ...valid])]
    if (all.length > NEWSLETTER_MAX_EXTRA_EMAILS) return refuse(tooManyTypedWords(NEWSLETTER_MAX_EXTRA_EMAILS))
    const more = all.length - choice.extraEmails.length
    setAdded(more === 0 ? ALREADY_ADDED : more === 1 ? 'Added 1 address.' : `Added ${more.toLocaleString('en-US')} addresses.`)
    setRefused(read.leftOut.length > 0 ? leftOutWords(invalid) : offList.length > 0 ? offListWords(offList) : null)
    setTyped('')
    change({ ...choice, extraEmails: all })
  }
  const field = 'w-full rounded-lg border border-muted-foreground bg-background px-3 py-2 text-[15px] text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus'
  return (
    <div className="mt-4 space-y-3" data-slot="send-widen">
      <div>
        <label className="flex min-h-12 md:min-h-11 items-center gap-3 text-[15px] text-ink">
          <input
            type="checkbox"
            checked={choice.alsoEnded}
            aria-describedby={pastId}
            onChange={(event) => change({ ...choice, alsoEnded: event.target.checked })}
            className="size-5 shrink-0 accent-brand-navy outline-none focus-visible:ring-3 focus-visible:ring-focus"
          />
          Also send to past members
        </label>
        {/* Decision 86: past members are an ended membership and an account that never had one here. */}
        <p id={pastId} className="ml-8 text-[15px] text-ink">
          Everyone with an account here whose membership is not active now.
        </p>
      </div>
      {/* The box for extra addresses, only for someone the server lets add them. */}
      {widen.extras && <div>
        <label htmlFor={`${ids}-extras`} className="block text-[15px] font-semibold text-ink">
          Extra addresses
        </label>
        <p id={hintId} className="mt-1 text-[15px] text-ink">
          Type or paste addresses, with commas, spaces or new lines between them, then press Add. At most {NEWSLETTER_MAX_EXTRA_EMAILS.toLocaleString('en-US')}.
        </p>
        <textarea
          ref={box}
          id={`${ids}-extras`}
          rows={3}
          value={typed}
          aria-describedby={shown ? `${hintId} ${refusedId}` : hintId}
          aria-invalid={shown ? true : undefined}
          onChange={(event) => {
            setTyped(event.target.value)
            if (refused) setRefused(null)
            if (added) setAdded(null)
          }}
          onPaste={(event) => {
            // A pasted list is added at once: on a phone a long paste can leave the box looking empty.
            const pasted = event.clipboardData?.getData('text') ?? ''
            if (pasted.trim() === '') return
            event.preventDefault()
            add(typed.trim() === '' ? pasted : `${typed}\n${pasted}`)
          }}
          className={`mt-2 ${field} [overflow-wrap:anywhere]`}
        />
        {shown && (
          <p id={refusedId} role="alert" className="mt-1 text-[15px] font-semibold text-destructive [overflow-wrap:anywhere]">
            {shown}
          </p>
        )}
        <button
          type="button"
          onClick={() => add()}
          className="mt-2 inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
        >
          Add
        </button>
        {added && (
          <p role="status" className="mt-1 text-[15px] font-semibold text-ink">
            {added}
          </p>
        )}
        {choice.extraEmails.length > 0 && (
          <p className="mt-3 text-[15px] text-ink">
            {choice.extraEmails.length === 1 ? '1 extra address' : `${choice.extraEmails.length.toLocaleString('en-US')} extra addresses`}
          </p>
        )}
        {choice.extraEmails.length > 0 && (
          // A long list scrolls in its own box, so the page keeps its size; the box takes the focus for the keyboard.
          <div tabIndex={0} role="region" aria-label="Extra addresses added, scrolls" className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-border p-2 outline-none focus-visible:ring-3 focus-visible:ring-focus">
          <ul ref={chips} className="flex flex-wrap gap-2" aria-label="Extra addresses added">
            {choice.extraEmails.map((email) => (
              <li key={email} className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted pl-3 text-[15px] text-ink">
                <span className="min-w-0 [overflow-wrap:anywhere]">{email}</span>
                <button
                  type="button"
                  aria-label={`Remove ${email}`}
                  data-email={email}
                  onClick={() => remove(email)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-focus"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          </div>
        )}
      </div>}
      {widen.error && (
        <div className="flex flex-wrap items-center gap-2">
          <p id={countId} role="alert" className="text-[15px] font-semibold text-destructive">
            {widen.error}
          </p>
          <button
            type="button"
            onClick={() => widen.onChange(choice)}
            className="inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
          >
            Count again
          </button>
        </div>
      )}
    </div>
  )
}

export function SendQuestion({ asking, posting: sending, onAnswer, returnTo, words, review, widen: widenGiven, later, about, letter }: SendQuestionProps) {
  const kind = useKindWords()
  const widen = review ? undefined : widenGiven
  const notNow = useRef<HTMLButtonElement>(null)
  const dayBox = useRef<HTMLInputElement>(null)
  const scheduleError = useId()
  // Sending later: whether Day and Time are shown, what they hold, and why they cannot be sent as they are.
  const [scheduling, setScheduling] = useState(later?.mode === 'schedule')
  const [day, setDay] = useState(later?.suggestion?.day ?? '')
  const [time, setTime] = useState(later?.suggestion?.time ?? '')
  const [boxesWrong, setBoxesWrong] = useState<string | null>(null)
  const posting = sending || Boolean(later?.scheduling)
  const [choice, setChoice] = useState<SendChoice>({ alsoEnded: false, extraEmails: [] })
  // Text in the box that Add has not taken yet: Send waits, so pasted addresses are never left out without a word.
  const [typed, setTypedText] = useState('')
  const [leftInBox, setLeftInBox] = useState(false)
  const setTyped = (text: string) => {
    setTypedText(text)
    setLeftInBox(false)
  }
  // A question asked afresh starts with both controls off and empty.
  const open = asking !== null
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) {
      setChoice({ alsoEnded: false, extraEmails: [] })
      setTypedText('')
      setLeftInBox(false)
    } else {
      // Each time it is asked afresh the boxes hold the date offered, and Day and Time are shown only when asked for.
      setScheduling(later?.mode === 'schedule')
      setDay(later?.suggestion?.day ?? '')
      setTime(later?.suggestion?.time ?? '')
      setBoxesWrong(null)
    }
  }
  const schedulePart = later !== undefined && later.mode !== 'now' && scheduling
  const people = asking ? `${asking.willGet.toLocaleString('en-US')} ${asking.willGet === 1 ? 'person' : 'people'}` : ''
  const asked = review?.choice ?? choice
  const goesWhere = widened(asked) ? goesTo(asked, kind) : kind.list
  // A tournament announcement's question names its sender and what it announces (change E); the newsletter's is as it was.
  const from = about ? ` from ${about.sender}` : ''
  const announces = about ? ` ${announcesWords(about)}` : ''
  const subject = `“${asking?.subject ?? ''}”`
  const said: SendQuestionWords = words ?? (letter
    ? schedulePart
      ? {
          title: 'Pick a day and a time',
          description: `${subject} goes to ${letter.goesTo} at the day and time picked. ${letter.laterNote}`,
          no: 'Not now',
          yes: scheduleButtonWords(day, time),
        }
      : {
          title: `Send to ${letter.whom ?? people}?`,
          description: `${subject} goes to ${letter.goesTo}. ${letter.cannotTakeBack}`,
          no: 'Not now',
          yes: review ? `Send to ${letter.whom ?? people}` : 'Send',
        }
    : schedulePart
    ? {
        title: about ? 'Pick a day and a time for this tournament announcement' : 'Pick a day and a time',
        description: `“${asking?.subject ?? ''}” goes${from} to ${goesWhere} at the day and time picked.${announces} It can be changed and tested until 10 minutes before.`,
        no: 'Not now',
        yes: scheduleButtonWords(day, time),
      }
    : later?.mode === 'now'
      ? {
          title: about ? `Send this tournament announcement to ${people} now?` : `Send to ${people} now?`,
          description: `“${asking?.subject ?? ''}” goes now${from}${later.insteadOf ? `, not at ${later.insteadOf}` : ''}.${announces} ${kind.cannotTakeBack}`,
          no: 'Not now',
          yes: `Send to ${people} now`,
        }
      : {
          title: about ? `Send this tournament announcement to ${people}?` : `Send to ${people}?`,
          description: widened(asked)
            ? `“${asking?.subject ?? ''}” goes${from} to ${goesTo(asked, kind)}.${announces} ${kind.cannotTakeBack}`
            : about
              ? `“${asking?.subject ?? ''}” goes${from} to ${kind.list}.${announces} ${kind.cannotTakeBack}`
              : `“${asking?.subject ?? ''}” goes to the LCA newsletter list. A sent newsletter cannot be taken back.`,
          no: 'Not now',
          yes: review ? `Send to ${people}` : 'Send',
        })
  const boxHasText = widen !== undefined && typed.trim() !== ''
  const reading = Boolean(widen?.reading || review?.reading)
  const error = widen?.error ?? review?.error ?? null
  const held = posting || boxHasText || reading || Boolean(error)
  const timeSaid = schedulePart ? (boxesWrong ?? later?.error ?? null) : null
  const sameWords = later?.warnings.sameWords
    ? (schedulePart ? kind.sameAsLastLater : kind.sameAsLast)
    : later?.warnings.sameStart
      ? (schedulePart ? SAME_AS_STARTED_LATER : SAME_AS_STARTED)
      : null
  const warnings = later ? [later.note ?? null, sameWords, later.warnings.recent ? kind.sentRecently : null].filter((w): w is string => w !== null) : []
  /** "Schedule it" pressed, or its last button: the boxes shown, the focus in the day; then the day and time sent. */
  const schedule = () => {
    if (!later || held) return
    const wrong = boxesRefusal(day, time, later.minDay)
    if (wrong) return setBoxesWrong(wrong)
    later.onSchedule(day, time)
  }
  return (
    <DialogPrimitive.Root
      open={asking !== null}
      onOpenChange={(next) => {
        if (!next && !posting) onAnswer(false)
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="send-scrim"
          className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-brand-navy/55 px-4 pb-3 pt-[calc(var(--header-h,4rem)+0.75rem)]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) event.preventDefault()
          }}
        >
          <HoldRootInert />
          <DialogPrimitive.Content
            role="alertdialog"
            aria-modal="true"
            data-slot="send-question"
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              if (later?.mode === 'schedule' && dayBox.current) dayBox.current.focus()
              else notNow.current?.focus()
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              const to = returnTo()
              if (to?.isConnected) to.focus()
            }}
            onEscapeKeyDown={(event) => {
              if (posting) event.preventDefault()
            }}
            onPointerDownOutside={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
            onFocus={(event) => {
              // As in the chooser's question: Tab going round gives the focus without the browser's scroll, where the dim scrolls.
              if (event.target !== event.currentTarget) event.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
            }}
            className="my-auto w-[min(28rem,100%)] rounded-xl border border-border bg-background p-5 text-ink shadow-xl outline-none"
          >
            <DialogPrimitive.Title className="text-lg font-bold">{said.title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-[15px] text-ink [overflow-wrap:anywhere]">
              {said.description}
            </DialogPrimitive.Description>
            {widen && (
              <>
                <WidenControls choice={choice} setChoice={setChoice} widen={widen} typed={typed} setTyped={setTyped} leftInBox={leftInBox} />
                {/* The number in the title changes as the choice does: said here too, so it is heard. */}
                <p className="sr-only" aria-live="polite">
                  {widen.reading ? 'Counting...' : `Send to ${people}`}
                </p>
              </>
            )}
            {review && (
              <div className="mt-4 space-y-2" data-slot="send-review">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">{review.summary}</p>
                  {review.onChange && (
                    <button
                      type="button"
                      aria-disabled={posting || undefined}
                      onClick={() => {
                        if (!posting) review.onChange?.()
                      }}
                      className="inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
                    >
                      Change
                    </button>
                  )}
                </div>
                {review.error && (
                  <p role="alert" className="text-[15px] font-semibold text-destructive">
                    {review.error}
                  </p>
                )}
              </div>
            )}
            {warnings.length > 0 && (
              <div className="mt-4 space-y-1" data-slot="send-warnings">
                {warnings.map((warning) => (
                  <MarkedLine key={warning} words={warning} />
                ))}
              </div>
            )}
            {schedulePart && later && (
              <ScheduleFields
                day={day}
                time={time}
                onDay={(next) => {
                  setDay(next)
                  setBoxesWrong(null)
                }}
                onTime={(next) => {
                  setTime(next)
                  setBoxesWrong(null)
                }}
                minDay={later.minDay}
                skipped={Boolean(later.suggestion?.skipped && day === later.suggestion.day && time === later.suggestion.time)}
                errorId={timeSaid ? scheduleError : undefined}
                dayRef={dayBox}
              />
            )}
            {timeSaid && (
              <div id={scheduleError} className="mt-3">
                <MarkedLine words={timeSaid} alert />
              </div>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                ref={notNow}
                type="button"
                aria-disabled={posting || undefined}
                onClick={() => {
                  if (!posting) onAnswer(false)
                }}
                className="inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
              >
                {said.no}
              </button>
              {/* Sending later (decision 88): beside the last button, the way to pick a day and a time instead. */}
              {later && later.mode === 'send' && !schedulePart && (
                <button
                  type="button"
                  data-slot="schedule-it"
                  aria-disabled={posting || undefined}
                  onClick={() => {
                    if (posting) return
                    setScheduling(true)
                    // The boxes are drawn with this press; the day takes the focus once they are.
                    requestAnimationFrame(() => dayBox.current?.focus())
                  }}
                  className="inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
                >
                  Schedule it
                </button>
              )}
              <button
                type="button"
                data-slot={schedulePart ? 'schedule-for' : undefined}
                aria-disabled={held || undefined}
                onClick={() => {
                  if (schedulePart) schedule()
                  else if (!held) onAnswer(true)
                  else if (boxHasText && !posting) setLeftInBox(true)
                }}
                // A border of no colour, as the site's own buttons have, so forced colours frames it as it frames Not now.
                className="inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-transparent bg-brand-navy px-4 text-[15px] font-semibold text-white outline-none focus-visible:ring-3 focus-visible:ring-focus"
              >
                {later?.scheduling ? 'Scheduling...' : sending ? 'Sending...' : reading ? 'Counting...' : said.yes}
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
