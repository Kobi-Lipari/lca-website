// src/areas/events/components/discovery/CalendarView.tsx
//
// The Calendar view (WS04, Tourn-Calendar-Final): a small Monday-first month
// beside the week-grouped list. A day with an LCA event is filled, one with
// only an outside organizer's event is hollow (the legend says both in words), and today is ringed in the gold-ink token
// (brand gold on a light ground reads 2.28:1). An event of several days marks
// each of its days. Picking a day moves the focus to that day's first event
// in the list, so the month navigates the list and never replaces it. The
// grid is a real grid for a keyboard: arrow keys move by a day or a week,
// Home and End to the week's ends, PageUp and PageDown by a month, one cell
// in the tab order. The list is its text alternative.
import { useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { EventRow } from '@domain/contracts'
import { addDays, addMonths, weekdayOf } from '@domain/events/discovery'
import { cn } from '@/lib/utils'
import { formatEventDate } from '@/lib/format'
import { ListView } from './ListView'
import { eventKey, monthLabel } from './eventsView'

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
}

/** Every day an event runs, first to last, capped so a bad end date cannot draw a year of marks. */
function daysOf(row: EventRow): string[] {
  const days = [row.start_date.slice(0, 10)]
  const end = row.end_date?.slice(0, 10)
  if (end && end > days[0]) for (let d = addDays(days[0], 1); d <= end && days.length < 14; d = addDays(d, 1)) days.push(d)
  return days
}

export function CalendarView({ rows, today, selectedKey, onSelect }: CalendarViewProps) {
  const first = rows.find((r) => eventKey(r) === selectedKey) ?? rows[0]
  const start = (first?.start_date ?? today).slice(0, 7)
  const [month, setMonth] = useState(start.length === 7 ? start : today.slice(0, 7))
  const [focusDay, setFocusDay] = useState<string>(today.slice(0, 7) === month ? today : `${month}-01`)
  const grid = useRef<HTMLDivElement>(null)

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
    const events = byDay.get(day)
    if (!events?.length) return
    const el = document.querySelector<HTMLButtonElement>(`[data-event-row="${eventKey(events[0])}"]`)
    el?.scrollIntoView?.({ block: 'nearest' })
    el?.focus()
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[22.5rem_minmax(0,1fr)]">
      <div className="self-start rounded-xl border border-hairline bg-surface p-3">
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
                const lca = events.some((e) => e.source === 'lca')
                const isToday = day === today
                const label = `${formatEventDate(day)}${events.length ? `, ${events.length} ${events.length === 1 ? 'tournament' : 'tournaments'}${lca ? ', with an LCA event' : ', outside organizers only'}` : ''}${isToday ? ', today' : ''}`
                return (
                  <div key={j} role="gridcell" className="flex justify-center">
                    <button
                      type="button"
                      data-day={day}
                      aria-label={label}
                      tabIndex={day === focusDay ? 0 : -1}
                      onClick={() => { setFocusDay(day); pick(day) }}
                      onKeyDown={(e) => onKey(e, day)}
                      className={cn(
                        'inline-flex size-11 items-center justify-center rounded-full text-sm tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-focus',
                        dayTone(events.length, lca),
                        isToday && 'ring-2 ring-gold-ink ring-offset-1 ring-offset-surface',
                      )}
                    >
                      {Number(day.slice(8))}
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
          {/* The LCA entry shows only when an LCA event is in the list: a key to a mark that is not there says nothing. */}
          {rows.some((r) => r.source === 'lca') && (
            <span data-slot="legend-lca" className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block size-3 rounded-full bg-ink" /> LCA event</span>
          )}
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block size-3 rounded-full border-2 border-ink" /> Outside organizer</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block size-3 rounded-full ring-2 ring-gold-ink" /> Today</span>
        </p>
      </div>
      <div>
        <p className="mb-2 text-base text-ink-muted">{inMonth.length} {inMonth.length === 1 ? 'tournament' : 'tournaments'} in {monthLabel(month)}. The full list follows, by week.</p>
        <ListView rows={rows} selectedKey={selectedKey} onSelect={onSelect} groupBy="week" />
      </div>
    </div>
  )
}
