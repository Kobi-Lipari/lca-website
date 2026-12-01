// src/areas/admin/newsletter/ScheduleFields.tsx
//
// Day and Time for sending the newsletter later (ws16-sending-next.md, Part 1), shared by the Send's question
// (SendQuestion.tsx) and "Change the day or time" (SendLater.tsx): Day, a date box on which a day already past cannot
// be picked, with the day written out under it so its weekday is always in words; Time, a time box in quarter hours,
// with "Central time" beside it. And MarkedLine, a warning or a refusal beside its mark, in words.

import { useId, type Ref } from 'react'
import { CircleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CLOCK_SKIPPED, dayWords } from './laterWords'

/** A box's words: 16 pixels, so a phone's browser does not zoom the page in as it takes the focus. */
const FIELD = 'block min-h-12 rounded-lg border border-muted-foreground bg-background px-3 text-base text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus md:min-h-11'

export interface ScheduleFieldsProps {
  day: string
  time: string
  onDay: (day: string) => void
  onTime: (time: string) => void
  /** Today's Central day: no day before it can be picked. */
  minDay: string
  /** The time filled in is 3:00 AM because the clocks skip the last send's time that day. */
  skipped?: boolean
  /** The id of the words that say what is wrong, when something is: each box is described by them. */
  errorId?: string
  /** The day box, which takes the focus as the part opens. */
  dayRef?: Ref<HTMLInputElement>
}

/** Day and Time, with "Central time" in words and the day written out with its weekday. */
export function ScheduleFields({ day, time, onDay, onTime, minDay, skipped = false, errorId, dayRef }: ScheduleFieldsProps) {
  const ids = useId()
  const written = day !== '' ? dayWords(day) : null
  const described = [written ? `${ids}-day-words` : '', errorId ?? ''].filter(Boolean).join(' ') || undefined
  return (
    <div className="mt-4 space-y-2" data-slot="schedule-fields">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div>
          <label htmlFor={`${ids}-day`} className="block text-[15px] font-semibold text-ink">
            Day
          </label>
          <input
            ref={dayRef}
            id={`${ids}-day`}
            type="date"
            min={minDay || undefined}
            value={day}
            aria-describedby={described}
            onChange={(event) => onDay(event.target.value)}
            className={cn(FIELD, 'mt-1 w-[11.5rem]')}
          />
        </div>
        <div>
          <label htmlFor={`${ids}-time`} className="block text-[15px] font-semibold text-ink">
            Time
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              id={`${ids}-time`}
              type="time"
              step={900}
              value={time}
              aria-describedby={[`${ids}-zone`, skipped ? `${ids}-skipped` : '', errorId ?? ''].filter(Boolean).join(' ')}
              onChange={(event) => onTime(event.target.value)}
              className={cn(FIELD, 'w-[9rem]')}
            />
            <span id={`${ids}-zone`} className="text-[15px] text-ink">
              Central time
            </span>
          </div>
        </div>
      </div>
      {written && (
        <p id={`${ids}-day-words`} className="text-[15px] text-ink" data-slot="schedule-day-words">
          {written}
        </p>
      )}
      {skipped && (
        <p id={`${ids}-skipped`} className="text-[15px] text-ink">
          {CLOCK_SKIPPED}
        </p>
      )}
    </div>
  )
}

/** A refusal or a warning beside its mark, in words: never colour alone. */
export function MarkedLine({ words, alert = false, slot }: { words: string; alert?: boolean; slot?: string }) {
  return (
    <p role={alert ? 'alert' : undefined} className={cn('flex items-start gap-2 text-[15px] text-ink [overflow-wrap:anywhere]', alert && 'font-semibold')} data-slot={slot}>
      <CircleAlert className={cn('mt-[3px] size-4 flex-none', alert ? 'text-destructive' : 'text-ink')} aria-hidden="true" />
      <span>{words}</span>
    </p>
  )
}
