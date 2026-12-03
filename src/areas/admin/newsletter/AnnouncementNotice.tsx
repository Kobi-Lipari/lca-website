// src/areas/admin/newsletter/AnnouncementNotice.tsx
//
// What the Newsletter page says above a club tournament announcement's
// letter about its event (WS16 part 3, change E), in the page's frame and
// in the phone's email sheet:
//
// - When the event's details have changed since the letter was started
//   (announcement.factsChanged), the server's words for it and one button,
//   "Take the new details", which saves the words on the page, takes the
//   event's live details, and reads the letter again (decision 100). The
//   words are plain text in the flow, never an alert on each draw; only what
//   the button came to is said, in the block's own lines: a refusal at once,
//   in the server's words. From the press until the letter read again is on
//   the page the button is aria-disabled and a second press does nothing.
// - When a lasting cause would hold it now (announcement.eventFault, a key
//   of ANNOUNCEMENT_HELD_WORDS), that cause in ANNOUNCEMENT_SEND_WORDS'
//   words, which end in what to do now.
//
// The block takes the focus when Send or Schedule is pressed while it holds
// a refusal the server would give, so the person reads why there.

import type { Ref } from 'react'
import type { ApiNewsletterAnnouncement } from '@/lib/api'
import { faultWords } from './announcement'
import { cn } from '@/lib/utils'


/** Said when an announcement's club and event could not be read with its letter (change E): it is held until they are. */
const UNREAD_WORDS = "This announcement's event and club could not be read, so it cannot be sent yet."

export interface AnnouncementNoticeProps {
  /** The announcement's club and event as the last read gave them; null when they could not be read. */
  announcement: ApiNewsletterAnnouncement | null
  /** "Take the new details" pressed. */
  onTake: () => void
  /** From the press until the letter read again is on the page. */
  taking: boolean
  /** What the press came to when it did not put a letter on the page, in words, '' for nothing. */
  said: string
  /** A way to read the letter again: with `said` when the details were taken but the letter could not be read, and always when the announcement is null. */
  onReadAgain?: () => void
  /** Leaves out the lasting cause where the page says it already (a held scheduled letter's reason). */
  hideFault?: boolean
  blockRef?: Ref<HTMLDivElement>
  className?: string
}

const BLOCK = 'grid gap-2 rounded-lg border-2 border-ink bg-background px-3.5 py-3 text-[15px] leading-snug text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus'
const BUTTON =
  'inline-flex min-h-11 items-center rounded-lg border border-transparent bg-brand-navy px-4 text-[15px] font-semibold text-white outline-none focus-visible:ring-3 focus-visible:ring-focus focus-visible:ring-offset-2 aria-disabled:cursor-default aria-disabled:opacity-70'
const QUIET_LINK =
  'inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-semibold text-ink underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus'

export function AnnouncementNotice({ announcement, onTake, taking, said, onReadAgain, hideFault = false, blockRef, className }: AnnouncementNoticeProps) {
  if (announcement === null) {
    return (
      <div ref={blockRef} tabIndex={-1} data-slot="announcement-warning" className={cn(BLOCK, className)}>
        <p className="font-semibold">{UNREAD_WORDS}</p>
        <p role="alert" className="font-semibold">
          {said}
        </p>
        {onReadAgain && (
          <div>
            <button type="button" onClick={onReadAgain} className={BUTTON}>
              Read the letter again
            </button>
          </div>
        )}
      </div>
    )
  }
  const fault = hideFault ? null : faultWords(announcement.eventFault)
  const changed = announcement.factsChanged
  if (!changed && fault === null) return null
  return (
    <div
      ref={blockRef}
      tabIndex={-1}
      data-slot="announcement-warning"
      className={cn(BLOCK, className)}
    >
      {changed && <p className="font-semibold">{announcement.factsChangedWords ?? "The event's details have changed since this letter was started."}</p>}
      {fault !== null && <p className="font-semibold">{fault}</p>}
      {changed && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            aria-disabled={taking || undefined}
            onClick={() => {
              if (!taking) onTake()
            }}
            className={BUTTON}
          >
            Take the new details
          </button>
          <p role="status" className="text-[15px]">
            {taking ? 'Taking the new details...' : ''}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p role="alert" className="font-semibold">
          {said}
        </p>
        {said !== '' && onReadAgain && (
          <button type="button" onClick={onReadAgain} className={QUIET_LINK}>
            Read the letter again
          </button>
        )}
      </div>
    </div>
  )
}
