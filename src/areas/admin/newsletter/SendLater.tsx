// src/areas/admin/newsletter/SendLater.tsx
//
// Sending the newsletter later on its own page (ws16-sending-next.md, Part 1; decisions 26, 51, 56, 88 and 91),
// with the switch mailLater on. Its parts, each in plain words:
//
// - Day and Time (ScheduleFields.tsx), drawn in the Send's question (SendQuestion.tsx) under "Schedule it", and in
//   "Change the day or time".
// - ChangeTime: "Change the day or time", a dialog over the page in the Send question's form, filled with the letter's
//   time, with who it goes to in one line and one button that says exactly what it does ("Change to Monday, December 7
//   at 9:00 AM"). The server's refusal is said inside it in its own words. The focus goes to the day as it opens, and
//   back to the button that opened it as it closes.
// - LaterLine: the head's line for a letter given a time: "Scheduled for Monday, December 7, 2026 at 9:00 AM by Player
//   One", beside a clock mark; then, in a polite region, when it closes for changes ("It can be changed until 8:50
//   AM"), "Going at 9:00 AM as it stands. To change it, change the time." in the last 10 minutes, and the same words as
//   the last one sent, or the words it started with, where they are (rules 13 and 15). A letter not sent yet, or held and a draft again, says why, beside a
//   mark of its own, with "Schedule it again" for a held one.

import { useId, useRef, useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Clock } from 'lucide-react'
import type { ApiNewsletterLater } from '@/lib/api'
import { MarkedLine, ScheduleFields } from './ScheduleFields'
import { HoldRootInert } from './SendQuestion'
import { boxesRefusal, laterNote, phaseAt, scheduleButtonWords, scheduledWords } from './laterWords'

const OUTLINED = 'inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus'
const NAVY = 'inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-transparent bg-brand-navy px-4 text-[15px] font-semibold text-white outline-none focus-visible:ring-3 focus-visible:ring-focus'

export interface ChangeTimeProps {
  /** The letter's time as the boxes hold it, or null while the window is closed. */
  asking: { day: string; time: string } | null
  /** Who it goes to, in one line, as stored with its time. */
  who: string
  minDay: string
  /** The time is being sent: the button says so and neither answer can be pressed again. */
  posting: boolean
  /** The server's refusal, in its words, or null. */
  error: string | null
  onSave: (day: string, time: string) => void
  onClose: () => void
  /** Where the focus goes as it closes: the button that opened it while it is drawn. */
  returnTo: () => HTMLElement | null
  /** Its own title and description, for a letter of another kind; the newsletter's when left out. */
  words?: { title: string; description: string }
}

/** "Change the day or time": the letter's time in the boxes, and one button that says what it does. */
export function ChangeTime({ asking, who, minDay, posting, error, onSave, onClose, returnTo, words }: ChangeTimeProps) {
  const open = asking !== null
  const [day, setDay] = useState(asking?.day ?? '')
  const [time, setTime] = useState(asking?.time ?? '')
  const [local, setLocal] = useState<string | null>(null)
  const [was, setWas] = useState(asking)
  if (was !== asking) {
    setWas(asking)
    if (asking) {
      setDay(asking.day)
      setTime(asking.time)
      setLocal(null)
    }
  }
  const dayBox = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const said = local ?? error
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && !posting) onClose()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="change-time-scrim"
          className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-brand-navy/55 px-4 pb-3 pt-[calc(var(--header-h,4rem)+0.75rem)]"
        >
          <HoldRootInert />
          <DialogPrimitive.Content
            aria-modal="true"
            data-slot="change-time"
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              dayBox.current?.focus()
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
              if (event.target !== event.currentTarget) event.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
            }}
            className="my-auto w-[min(28rem,100%)] rounded-xl border border-border bg-background p-5 text-ink shadow-xl outline-none"
          >
            <DialogPrimitive.Title className="text-lg font-bold">{words?.title ?? 'Change the day or time'}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-[15px] text-ink [overflow-wrap:anywhere]">
              {words?.description ?? <>It goes to {who}. To change who gets it, choose “Do not send it”, then schedule it again.</>}
            </DialogPrimitive.Description>
            <ScheduleFields
              day={day}
              time={time}
              onDay={(next) => {
                setDay(next)
                setLocal(null)
              }}
              onTime={(next) => {
                setTime(next)
                setLocal(null)
              }}
              minDay={minDay}
              errorId={said ? errorId : undefined}
              dayRef={dayBox}
            />
            {said && (
              <div id={errorId} className="mt-3">
                <MarkedLine words={said} alert />
              </div>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                aria-disabled={posting || undefined}
                onClick={() => {
                  if (!posting) onClose()
                }}
                className={OUTLINED}
              >
                Not now
              </button>
              <button
                type="button"
                aria-disabled={posting || undefined}
                onClick={() => {
                  if (posting) return
                  const wrong = boxesRefusal(day, time, minDay)
                  if (wrong) setLocal(wrong)
                  else onSave(day, time)
                }}
                className={NAVY}
              >
                {posting ? 'Changing the time...' : scheduleButtonWords(day, time, true)}
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export interface LaterLineProps {
  later: ApiNewsletterLater
  nowMs: number
  /** "Schedule it again", for a letter held and a draft again. */
  onScheduleAgain?: () => void
}

/** A small words button beside the head's line, 44 pixels tall, as the saved line's own. */
const LINE_BUTTON = 'inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-semibold text-ink underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus'

/** The head's line for a letter given a time, and for one held and a draft again. Nothing for a plain draft. */
export function LaterLine({ later, nowMs, onScheduleAgain }: LaterLineProps) {
  const schedule = later.status !== 'draft' ? later.schedule : null
  if (!schedule) {
    if (!later.heldReason) return null
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 basis-full" data-slot="later-line">
        <MarkedLine words={later.heldReason} slot="later-held" />
        {onScheduleAgain && (
          <button type="button" className={LINE_BUTTON} onClick={onScheduleAgain}>
            Schedule it again
          </button>
        )}
      </div>
    )
  }
  const note = laterNote(later, nowMs)
  const warn = later.status === 'not_sent_yet' || ((later.sameAsLastSent || later.sameAsStarted) && phaseAt(schedule.sendAt, nowMs) !== 'due')
  return (
    <div className="basis-full space-y-0.5" data-slot="later-line">
      <p className="flex items-start gap-2 text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">
        <Clock className="mt-[3px] size-4 flex-none" aria-hidden="true" />
        <span>{scheduledWords(schedule.sendAt, schedule.scheduledBy)}</span>
      </p>
      {/* Said politely as it changes: as it closes for changes, at its time, and when it has not gone. */}
      <div role="status" aria-atomic="true" className="text-[15px] text-ink" data-slot="later-note">
        {note !== '' && (warn ? <MarkedLine words={note} /> : <p className="pl-6">{note}</p>)}
      </div>
    </div>
  )
}
