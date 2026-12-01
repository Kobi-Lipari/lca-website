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

import { useId, useLayoutEffect, useRef, useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'

/** The site's root, made inert while the question is open, as the chooser, Help and the email's sheet make it. */
const SITE_ROOT_ID = 'root'

/** Group email's own limit and check for typed-in addresses (functions/utils/admin/campaigns.ts, typedAddresses). */
const MAX_EXTRA_EMAILS = 200
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
  /** "Change": the page closes the question and opens "Who gets it". */
  onChange: () => void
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
function goesTo(choice: SendChoice): string {
  const more: string[] = []
  if (choice.alsoEnded) more.push('past members')
  if (choice.extraEmails.length > 0) more.push(choice.extraEmails.length === 1 ? 'the extra address' : 'the extra addresses')
  return `the LCA newsletter list and also to ${more.join(' and ')}. Each person gets it once. Anyone who chose out or cannot get mail is left out`
}

/** Said beside the box when Send or Done is pressed with addresses typed but not added. */
const PRESS_ADD = 'Press Add to add the addresses typed, or clear the box.'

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
  const add = () => {
    const found = typed.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean)
    if (found.length === 0) return
    const invalid = [...new Set(found)].filter((e) => !EMAIL_RE.test(e))
    if (invalid.length > 0) return setRefused(`Not a valid email address: ${invalid.slice(0, 3).join(', ')}`)
    const all = [...new Set([...choice.extraEmails, ...found])]
    if (all.length > MAX_EXTRA_EMAILS) return setRefused(`At most ${MAX_EXTRA_EMAILS} typed-in addresses per email`)
    setRefused(null)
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
          Type or paste addresses, with commas, spaces or new lines between them, then press Add. At most 200.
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
          onClick={add}
          className="mt-2 inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
        >
          Add
        </button>
        {choice.extraEmails.length > 0 && (
          <ul ref={chips} className="mt-2 flex flex-wrap gap-2" aria-label="Extra addresses added">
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

export function SendQuestion({ asking, posting, onAnswer, returnTo, words, review, widen: widenGiven }: SendQuestionProps) {
  const widen = review ? undefined : widenGiven
  const notNow = useRef<HTMLButtonElement>(null)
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
    }
  }
  const people = asking ? `${asking.willGet.toLocaleString('en-US')} ${asking.willGet === 1 ? 'person' : 'people'}` : ''
  const asked = review?.choice ?? choice
  const said: SendQuestionWords = words ?? {
    title: `Send to ${people}?`,
    description: widened(asked)
      ? `“${asking?.subject ?? ''}” goes to ${goesTo(asked)}. A sent newsletter cannot be taken back.`
      : `“${asking?.subject ?? ''}” goes to the LCA newsletter list. A sent newsletter cannot be taken back.`,
    no: 'Not now',
    yes: review ? `Send to ${people}` : 'Send',
  }
  const boxHasText = widen !== undefined && typed.trim() !== ''
  const reading = Boolean(widen?.reading || review?.reading)
  const error = widen?.error ?? review?.error ?? null
  const held = posting || boxHasText || reading || Boolean(error)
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
              notNow.current?.focus()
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
                  <button
                    type="button"
                    aria-disabled={posting || undefined}
                    onClick={() => {
                      if (!posting) review.onChange()
                    }}
                    className="inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
                  >
                    Change
                  </button>
                </div>
                {review.error && (
                  <p role="alert" className="text-[15px] font-semibold text-destructive">
                    {review.error}
                  </p>
                )}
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
              <button
                type="button"
                aria-disabled={held || undefined}
                onClick={() => {
                  if (!held) onAnswer(true)
                  else if (boxHasText && !posting) setLeftInBox(true)
                }}
                // A border of no colour, as the site's own buttons have, so forced colours frames it as it frames Not now.
                className="inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-transparent bg-brand-navy px-4 text-[15px] font-semibold text-white outline-none focus-visible:ring-3 focus-visible:ring-focus"
              >
                {posting ? 'Sending...' : reading ? 'Counting...' : said.yes}
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
