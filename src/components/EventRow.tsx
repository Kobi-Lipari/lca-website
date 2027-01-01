// src/components/EventRow.tsx
//
// One event row for Home, Tournaments and Scholastic (the eventRow switch): the date tile (month, the day or days on one
// line, the weekday), the name with its text tags, one line with the town and who runs it, and one action at the right.
//
// A partner event's action is an outline button, "Register" with an outside arrow; a screen reader also hears that it
// "opens the organizer's site in a new tab" (the link's name: "Register for Sample Open, opens the organizer's site in a new tab"). An LCA event's action is the gold button ("Register" while registration is
// open, otherwise "Details"). "Run by LCA" is a text tag, never a dot, and no color alone says who runs an event.
//
// The row is only the look: the pages pass in the facts. A page whose rows select (the Tournaments list, which opens
// the event's details beside or under the list) passes `onSelect`; the name and date then form one button and the action
// stays a link of its own, so nothing is nested. Under 600 px the action drops under the words, so the words are never
// squeezed into a thin column and the row never scrolls sideways at 320.
//
// A row that opens in place (`expanded` given: the Tournaments list on a phone) is one button from edge to edge with a
// chevron at its right that turns when it opens, and no action of its own: its Register button is in what it opens.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DateBlock } from '@/components/DateBlock'
import { RUN_BY_LCA } from '@/lib/eventRowWords'
import { cn } from '@/lib/utils'
import type { DateInput } from '@domain/format/date'

export interface EventRowAction {
  href: string
  /** A partner's own page: opens in a new tab with the outside arrow. An LCA event's action is always a page of this site. */
  external: boolean
  /** "Register" or "Details"; an LCA event's gold button and a partner's outline button both read it. */
  label: string
}

export interface EventRowProps {
  name: string
  start: DateInput
  end?: DateInput | null
  /** An LCA event: the gold action and the "Run by LCA" tag. */
  lca: boolean
  /** The pieces of the one line under the name, in order (the town, who runs it, ...). Empty ones are left out. */
  meta: ReadonlyArray<string | null | undefined | false>
  /** Text tags after the name ("Scholastic", "Blitz"); "Run by LCA" is added for an LCA event. */
  tags?: readonly string[]
  action: EventRowAction | null
  /** More lines under the meta line (a count of entries, a registration state). */
  children?: ReactNode
  /** A selecting row (the Tournaments list): the name and date are one button that picks it. */
  onSelect?: () => void
  selected?: boolean
  /** A row that opens in place says whether it is open, and what it opens. It draws a chevron and leaves its action out. */
  expanded?: boolean
  controls?: string
  /** The attribute the pages' scripts find a row by. */
  rowKey?: string
  /** An LCA event's action drawn as the outline button, so a list holds one gold button and not one per row (the Tournaments list). */
  quiet?: boolean
  className?: string
}

const TAG = 'inline-flex items-center rounded-full border px-2 py-0.5 text-sm leading-snug font-medium whitespace-nowrap'

export function EventRow({ name, start, end, lca, meta, tags = [], action, children, onSelect, selected = false, expanded, controls, rowKey, quiet = false, className }: EventRowProps) {
  const line = meta.filter(Boolean).join(' · ')
  const allTags = lca ? [RUN_BY_LCA, ...tags] : [...tags]
  const body = (
    <>
      <DateBlock monthFirst value={start} endValue={end} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn('text-base leading-snug text-ink', lca ? 'font-semibold' : 'font-medium')}>{name}</span>
          {allTags.length > 0 && (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              {allTags.map((tag) => (
                <span key={tag} className={cn(TAG, tag === RUN_BY_LCA ? 'border-gold-ink bg-surface text-ink' : 'border-hairline text-ink')}>{tag}</span>
              ))}
            </span>
          )}
        </span>
        {line && <span className="mt-1 block text-sm text-ink-muted">{line}</span>}
        {children}
      </span>
    </>
  )
  const lead = 'flex min-w-0 items-start gap-3'
  const opens = onSelect !== undefined && expanded !== undefined
  return (
    <div
      data-slot="event-row"
      data-event-row={rowKey}
      data-lca={lca ? '' : undefined}
      className={cn(
        !opens && 'grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 px-3.5 py-3.5 min-[601px]:px-[18px]',
        selected && 'bg-lca-gold/5',
        className,
      )}
    >
      {onSelect ? (
        <button
          type="button"
          aria-current={selected ? 'true' : undefined}
          aria-expanded={expanded}
          aria-controls={controls}
          onClick={onSelect}
          className={cn(lead, 'min-h-11 w-full rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-focus', opens && 'px-3.5 py-3.5 hover:bg-surface-2 focus-visible:ring-inset min-[601px]:px-[18px]')}
        >
          {body}
          {opens && <ChevronDown aria-hidden="true" className={cn('size-5 flex-none self-center text-gold-ink transition-transform', expanded && 'rotate-180')} />}
        </button>
      ) : (
        <div className={lead}>{body}</div>
      )}
      {action && !opens && (
        <div className="max-[599px]:col-start-1 max-[599px]:row-start-2 max-[599px]:pl-[calc(5rem+0.75rem)] min-[600px]:self-center">
          {lca && !quiet ? (
            <Button asChild variant="gold" className="h-11 min-w-11 px-4 text-sm">
              <Link to={action.href} aria-label={`${action.label} for ${name}`}>{action.label}</Link>
            </Button>
          ) : (
            <Button asChild variant="outline" className={cn('h-11 min-w-11 px-4 text-sm font-semibold', action.external && 'h-auto min-h-11 max-w-full whitespace-normal py-2 text-center')}>
              {action.external ? (
                <a href={action.href} target="_blank" rel="noopener noreferrer" aria-label={`${action.label} for ${name}, opens the organizer's site in a new tab`}>
                  {action.label}
                  <ArrowUpRight aria-hidden="true" className="ml-1 size-4" />
                </a>
              ) : (
                <Link to={action.href} aria-label={`${action.label} for ${name}`}>{action.label}</Link>
              )}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
