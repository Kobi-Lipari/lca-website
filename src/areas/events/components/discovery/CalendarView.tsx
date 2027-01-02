// src/areas/events/components/discovery/CalendarView.tsx
//
// The Calendar view (WS04, Tourn-Calendar-Final): a small Monday-first month
// beside the week-grouped list. A day with an LCA event is filled, one with
// only an outside organizer's event is hollow (the legend says both in words), and today has a short bar under its number,
// never a ring, so it does not read as a day with a tournament. An event of several days marks
// each of its days. Picking a day moves the focus to that day's first event
// in the list, so the month navigates the list and never replaces it. The
// grid is a real grid for a keyboard: arrow keys move by a day or a week,
// Home and End to the week's ends, PageUp and PageDown by a month, one cell
// in the tab order. The list is its text alternative.
//
// On a phone (W21) the month runs the width of the screen, a day is chosen
// (not only moved to) and sits in a square outline of its own, and under the month sits just that day's events, in the
// same rows as the List view, each opening in place.
import { runByLca } from '@domain/events/lcaListing'
import { useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { EventRow } from '@domain/contracts'
import { addDays, addMonths, weekdayOf } from '@domain/events/discovery'
import { cn } from '@/lib/utils'
import { formatEventDate } from '@/lib/format'
import { ListView } from './ListView'
import { eventKey, monthLabel } from './eventsView'
import { rowFocusTarget } from './rowFocus'

/** Today's mark: a bar under the number, in the number's own color, on a plain, hollow or filled day alike. */
const TODAY_BAR = 'absolute bottom-[18%] left-1/2 h-[3px] w-4 -translate-x-1/2 rounded-full bg-current'

/** A day's look: filled for an LCA event, hollow for a partner's alone, plain with none. */
const DAY_PLAIN = 'text-ink'
const DAY_FILLED = 'bg-ink font-semibold text-surface'
const DAY_HOLLOW = 'border-2 border-ink font-semibold text-ink'
const dayTone = (events: number, lca: boolean) => (events === 0 ? DAY_PLAIN : lca ? DAY_FILLED : DAY_HOLLOW)

const HEADS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

interface CalendarViewProps {
  rows: readonly EventRow[]
  /** Today in Central time, from the API's answer. */
  today: string
  selectedKey: string | null
  onSelect: (row: EventRow) => void
  /** A phone: the month, then the chosen day's events under it. */
  phone?: boolean
  /** On a phone: what a picked row shows in place. */
  renderOpen?: (row: EventRow, id: string) => React.ReactNode
}

/** Every day an event runs, first to last, capped so a bad end date cannot draw a year of marks. */
function daysOf(row: EventRow): string[] {
  const days = [row.start_date.slice(0, 10)]
  const end = row.end_date?.slice(0, 10)
  if (end && end > days[0]) for (let d = addDays(days[0], 1); d <= end && days.length < 14; d = addDays(d, 1)) days.push(d)
  return days
}

export function CalendarView({ rows, today, selectedKey, onSelect, phone = false, renderOpen }: CalendarViewProps) {
  const first = rows.find((r) => eventKey(r) === selectedKey) ?? rows[0]
  const start = (first?.start_date ?? today).slice(0, 7)
  const [month, setMonth] = useState(start.length === 7 ? start : today.slice(0, 7))
  const [focusDay, setFocusDay] = useState<string>(today.slice(0, 7) === month ? today : `${month}-01`)
  const grid = useRef<HTMLDivElement>(null)
  // A phone's chosen day: the picked event's first day, else the first listed event's.
  const [chosen, setChosen] = useState<string>((first?.start_date ?? today).slice(0, 10))

  const byDay = useMemo(() => {
    const map = new Map<string, EventRow[]>()
    for (const row of rows) for (const day of daysOf(row)) map.set(day, [...(map.get(day) ?? []), row])
    return map
  }, [rows])

  const firstOfMonth = `${month}-01`
  const lead = (weekdayOf(firstOfMonth) + 6) % 7
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  const cells: Array<string | null> = [...Array<null>(lead).fill(null), ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
  const inMonth = (rows as readonly EventRow[]).filter((r) => daysOf(r).some((d) => d.startsWith(month)))
  // The list beside the month starts at the month on show: earlier events are reached by going back a month.
  const fromMonth = rows.filter((r) => daysOf(r).some((d) => d >= firstOfMonth))

  function go(day: string) {
    setFocusDay(day)
    if (day.slice(0, 7) !== month) setMonth(day.slice(0, 7))
    // The cell is drawn after the month changes; focus it then.
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)?.focus())
  }

  function onKey(e: React.KeyboardEvent, day: string) {
    const moves: Record<string, string> = {
      ArrowLeft: addDays(day, -1), ArrowRight: addDays(day, 1), ArrowUp: addDays(day, -7), ArrowDown: addDays(day, 7),
      Home: addDays(day, -((weekdayOf(day) + 6) % 7)), End: addDays(day, 6 - ((weekdayOf(day) + 6) % 7)),
      PageUp: addMonths(day, -1), PageDown: addMonths(day, 1),
    }
    if (moves[e.key]) {
      e.preventDefault()
      go(moves[e.key])
    }
  }

  function pick(day: string) {
    if (phone) {
      setChosen(day)
      return
    }
    const events = byDay.get(day)
    if (!events?.length) return
    const el = rowFocusTarget(eventKey(events[0]))
    el?.scrollIntoView?.({ block: 'nearest' })
    el?.focus()
  }

  const dayRows = byDay.get(chosen) ?? []
  return (
    <div className="grid gap-6 lg:grid-cols-[22.5rem_minmax(0,1fr)]">
      <div className={cn('self-start rounded-xl border border-hairline bg-surface p-3', phone && '-mx-4 rounded-none border-x-0 px-1')}>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" aria-label="Previous month" onClick={() => go(addMonths(firstOfMonth, -1))} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md outline-none hover:bg-surface-2 focus-visible:ring-3 focus-visible:ring-focus">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <h2 id="calendar-month" aria-live="polite" className="text-base font-semibold text-ink">{monthLabel(month)}</h2>
          <button type="button" aria-label="Next month" onClick={() => go(addMonths(firstOfMonth, 1))} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md outline-none hover:bg-surface-2 focus-visible:ring-3 focus-visible:ring-focus">
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div ref={grid} role="grid" aria-labelledby="calendar-month">
          <div role="row" className="grid grid-cols-7">
            {HEADS.map((h) => <div key={h} role="columnheader" className="pb-1 text-center text-sm font-medium text-ink-muted">{h}</div>)}
          </div>
          {weeks.map((week, i) => (
            <div key={i} role="row" className="grid grid-cols-7">
              {week.map((day, j) => {
                if (!day) return <div key={j} role="gridcell" aria-hidden="true" />
                const events = byDay.get(day) ?? []
                const lca = events.some(runByLca)
                const isToday = day === today
                const label = `${formatEventDate(day)}${events.length ? `, ${events.length} ${events.length === 1 ? 'tournament' : 'tournaments'}${lca ? ', with an LCA event' : ', outside organizers only'}` : ''}${isToday ? ', today' : ''}${phone && day === chosen ? ', chosen' : ''}`
                return (
                  <div key={j} role="gridcell" className={cn('flex min-w-0 items-center justify-center', phone && 'rounded-lg border-2 py-0.5', phone && (day === chosen ? 'border-ink bg-surface-2' : 'border-transparent'))}>
                    <button
                      type="button"
                      data-day={day}
                      aria-label={label}
                      aria-pressed={phone ? day === chosen : undefined}
                      tabIndex={day === focusDay ? 0 : -1}
                      onClick={() => { setFocusDay(day); pick(day) }}
                      onKeyDown={(e) => onKey(e, day)}
                      className={cn(
                        'relative inline-flex aspect-square size-11 h-auto! max-w-full items-center justify-center rounded-full text-sm tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-focus',
                        dayTone(events.length, lca),
                        isToday && 'font-bold',
                      )}
                    >
                      {Number(day.slice(8))}
                      {isToday && <span aria-hidden="true" data-slot="today-bar" className={TODAY_BAR} />}
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 text-sm text-ink-muted">
          {/* The LCA entry shows only when an LCA event is in the list: a key to a mark that is not there says nothing. */}
          {rows.some(runByLca) && (
            <span data-slot="legend-lca" className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block size-3 rounded-full bg-ink" /> LCA event</span>
          )}
          {!rows.every(runByLca) && (
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block size-3 rounded-full border-2 border-ink" /> Outside organizer</span>
          )}
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-[3px] w-4 rounded-full bg-ink" /> Today</span>
        </p>
      </div>
      {phone ? (
        <div>
          <h3 className="mb-2 text-base font-semibold text-ink" aria-live="polite">
            {formatEventDate(chosen)} <span className="font-normal text-ink-muted">· {dayRows.length} {dayRows.length === 1 ? 'tournament' : 'tournaments'}</span>
          </h3>
          {dayRows.length === 0 ? (
            <p className="rounded-lg border border-hairline bg-surface px-4 py-6 text-center text-base text-ink-muted">No tournaments on this day. Pick a marked day.</p>
          ) : (
            <ListView rows={dayRows} selectedKey={selectedKey} onSelect={onSelect} groupBy="none" renderOpen={renderOpen} />
          )}
        </div>
      ) : (
      <div>
        <p className="mb-2 text-base text-ink-muted">{inMonth.length} {inMonth.length === 1 ? 'tournament' : 'tournaments'} in {monthLabel(month)}. The list starts there, by week.</p>
        {fromMonth.length > 0 ? (
          <ListView rows={fromMonth} selectedKey={selectedKey} onSelect={onSelect} groupBy="week" />
        ) : (
          <p className="rounded-lg border border-hairline bg-surface px-4 py-10 text-center text-base text-ink-muted">No tournaments from {monthLabel(month)} on. Go back a month to see earlier ones.</p>
        )}
      </div>
      )}
    </div>
  )
}
