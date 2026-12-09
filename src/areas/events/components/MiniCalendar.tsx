import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
]

interface MiniCalendarProps {
  year: number
  month: number // 0-indexed
  eventDays: Set<number>
  selectedDay: number | null
  /** The day of the event shown in the details, ringed in gold (decision 116). */
  markedDay?: number | null
  onPrev: () => void
  onNext: () => void
  onSelectDay: (day: number) => void
}

export function MiniCalendar({
  year, month, eventDays, selectedDay, markedDay = null, onPrev, onNext, onSelectDay,
}: MiniCalendarProps) {
  const today = new Date()
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous month"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded p-1 hover:bg-muted/50"
        >
          <ChevronLeft className="size-3.5 text-muted-foreground" />
        </button>
        <h3 className="text-sm font-semibold text-ink">
          {MONTH_NAMES[month]} {year}
        </h3>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next month"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded p-1 hover:bg-muted/50"
        >
          <ChevronRight className="size-3.5 text-muted-foreground" />
        </button>
      </div>
      <div className="grid grid-cols-7">
        {['S','M','T','W','T','F','S'].map((d, i) => (
          <div key={i} className="pb-1 text-center text-[10px] font-medium text-muted-foreground">
            {d}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={`e-${i}`} />
          const hasEvent = eventDays.has(day)
          const isToday = isCurrentMonth && today.getDate() === day
          const isSelected = selectedDay === day
          const isMarked = markedDay === day
          return (
            <button
              key={day}
              type="button"
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              disabled={!hasEvent}
              onClick={() => onSelectDay(day)}
              // The calendar is the Tournaments page's first view (decision 116): each day is a
              // 44 pixel target, its visible circle a smaller one inside it.
              className="group mx-auto flex size-11 items-center justify-center rounded-full disabled:cursor-default"
            >
              <span
                className={cn(
                  'flex size-8 items-center justify-center rounded-full text-xs tabular-nums transition-colors',
                  !hasEvent && 'text-muted-foreground/50 dark:text-muted-foreground/70',
                  hasEvent && !isSelected && 'font-medium text-ink bg-lca-gold/25 group-hover:bg-lca-gold/40',
                  isSelected && 'bg-brand-navy font-semibold text-white',
                  isToday && !isSelected && 'ring-1 ring-lca-gold',
                  isMarked && !isSelected && 'ring-2 ring-lca-gold ring-offset-1 ring-offset-card',
                )}
              >
                {day}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
