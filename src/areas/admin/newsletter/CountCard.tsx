// src/areas/admin/newsletter/CountCard.tsx
//
// The count card under the side preview (board Newsletter-Page-4, P9): how
// many people will get the newsletter, the count GET /api/admin/mail/newsletter
// already gives the newsletter tab (its summary's willGet, members only, as
// today). When the count cannot be read it says so in words and shows no
// number.
//
// Since decision 86, with mailSendWiden on, the card also holds "Add people",
// an outlined button that opens "Who gets it" (WhoGetsIt.tsx) and never sends;
// once people are added the card reads the chosen total and, under it, a short
// line of what was added.
//
// Since decision 87, with "Add people" drawn and a number to show, the first
// row is the people sign and the number on the left and "Add people" on the
// right, on one line, so the card grows only for the line of what was added.
// The whole sentence stays what a screen reader hears, from the one status
// kept in every state, and what hovering the number shows.
//
// Since decision 94 (2), a scheduled letter's card keeps the same one row,
// with no "Add people", since who a scheduled letter goes to is the time's
// (rule 21); the line of what the stored choice adds stays under it.

import { Plus, Users } from 'lucide-react'
import { countWords } from '@/areas/admin/newsletter/countLine'

export interface CountCardAdd {
  /** Opens "Who gets it". */
  onAdd: () => void
  /** What the choice adds to the list, in a short line (addedLine), or null when it adds no one. */
  line: string | null
}

export interface CountCardProps {
  /** The count, null while it is on the way, or 'failed' when it could not be read. */
  count: number | null | 'failed'
  /** With mailSendWiden on: "Add people" and the line of what was added. Left out, the card is as before. */
  add?: CountCardAdd
  /** On a scheduled letter (decision 94): the one row with no button, as a draft draws it with "Add people". */
  row?: true
  /** With row: what the stored choice adds to the list, in the same short line, or null when it adds no one. */
  rowLine?: string | null
}

/** "Add people", outlined and never gold, the same on the card and in the phone's email sheet (FootBar.tsx SheetSendRow). */
export function AddPeopleButton({ onAdd }: { onAdd: () => void }) {
  return (
    <button
      type="button"
      data-slot="add-people"
      onClick={onAdd}
      className="inline-flex min-h-12 md:min-h-11 flex-none items-center gap-1.5 whitespace-nowrap rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
    >
      <Plus className="size-4" aria-hidden="true" />
      Add people
    </button>
  )
}

/**
 * The number with its whole sentence (decision 87): "149 people will get it" in a visually hidden part for a screen
 * reader and in the number's title for the pointer, and the number itself, in bold, hidden from a screen reader. It
 * gives way before "Add people" does.
 */
function CountNumber({ count }: { count: number }) {
  const words = countWords(count)
  return (
    <>
      <span className="sr-only">{words}</span>
      <span data-slot="count-number" aria-hidden="true" title={words} className="block min-w-0 truncate text-[17px] font-bold leading-snug">
        {count.toLocaleString('en-US')}
      </span>
    </>
  )
}

/**
 * The phone's email sheet's count beside "Add people" on one line that does not wrap (decision 87): the people sign and
 * the number on the left, the button on the right. Not a live region, as the sheet's count was not before.
 */
export function CountRow({ count, onAdd }: { count: number; onAdd: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2" data-slot="count-row">
      <p className="flex min-w-0 items-center gap-2.5 text-ink">
        <Users className="size-[18px] flex-none" aria-hidden="true" />
        <span className="min-w-0">
          <CountNumber count={count} />
        </span>
      </p>
      <AddPeopleButton onAdd={onAdd} />
    </div>
  )
}

/** The short line of what was added, under the count, drawn only when something was (addedLine). */
export function AddedLine({ line }: { line: string | null }) {
  return line ? (
    <p className="mt-1 text-[15px] text-ink [overflow-wrap:anywhere]" data-slot="count-added">
      {line}
    </p>
  ) : null
}

export function CountCard({ count, add, row, rowLine = null }: CountCardProps) {
  const words = count === null ? 'Counting the people who will get it' : count === 'failed' ? 'The number of people who will get it could not be read.' : countWords(count)
  // With "Add people" drawn and a number to show, the number alone on one row (decision 87). The status is the same
  // element in every state, only its words and the classes around it change, so a screen reader hears each new count.
  // On a scheduled letter the same row, with no button (decision 94). With the switch off the card is drawn as before.
  const short = (add !== undefined || row === true) && typeof count === 'number'
  return (
    <div className="mt-3.5 rounded-xl border border-border bg-background px-4 pb-4 pt-3.5 shadow-sm" data-slot="count-card">
      <div className={short ? 'flex items-center justify-between gap-2' : 'flex flex-wrap items-start justify-between gap-2'} data-slot={short ? 'count-row' : undefined}>
        <p className={short ? 'flex min-w-0 items-center gap-2.5 text-ink' : 'flex min-w-0 items-start gap-2.5 text-ink'}>
          <Users className={short ? 'size-[18px] flex-none' : 'mt-1 size-[18px] flex-none'} aria-hidden="true" />
          <span role="status" className={short ? 'min-w-0' : count === 'failed' ? 'text-[15px] font-semibold' : 'text-[17px] font-bold leading-snug'}>
            {short ? <CountNumber count={count} /> : words}
          </span>
        </p>
        {add && <AddPeopleButton onAdd={add.onAdd} />}
      </div>
      {add ? <AddedLine line={add.line} /> : row && <AddedLine line={rowLine} />}
    </div>
  )
}
