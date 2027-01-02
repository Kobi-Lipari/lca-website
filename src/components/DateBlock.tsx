// src/components/DateBlock.tsx
//
// A date as a block, for the rows of a list and the heroes (the date tile of
// the decided boards: Tourn-List-Final, Home-Final): the weekday, the day and
// the month stacked in a box, inside a <time> whose dateTime is the calendar
// day, so a machine reads the same date a person does.
//
// The words are formatDate's ("Sat, Oct 24"), which puts the weekday on every
// date. A screen reader hears them once, in that order; the stacked parts are
// for the eye and hidden from it. formatDate reads a bare date or a Louisiana
// wall-clock time as written and turns an instant into Central time first,
// and dateTime comes from the same reading (zonedParts), so the two always
// name the same day, and a valid date string ("2026-10-24") whatever the
// input was. A value that cannot be read shows as given, outside a <time>; no
// value shows nothing.
//
// An event of more than one day passes `endValue` too, and the block is one
// tile with both weekdays and both days ("Sat–Sun", "24–25", the month or
// both months), as the boards draw a weekend event. A screen reader hears
// both dates once, "Sat, Oct 24 to Sun, Oct 25", each in a <time> of its own
// (the tile itself is a span, since a <time> holds no other <time>). An end
// date that is not after the start, or cannot be read, leaves the one-date
// tile: the block never draws a range it cannot stand behind.
import { formatEventDates, zonedParts, type DateInput, type StoredAs } from '@domain/format/date'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

interface DateBlockProps {
  /** The date: a stored date or time string, epoch milliseconds or a Date. */
  value: DateInput | null | undefined
  /** The last day of an event of more than one day, read as `value` is; ignored when it is not after the start. */
  endValue?: DateInput | null
  /** Add the year ("Sat, Oct 24, 2026"), shown under the month. */
  year?: boolean
  /** 'utc' for a column SQLite fills with datetime('now'); see domain/format/date.ts. */
  stored?: StoredAs
  className?: string
  /** 14-pixel weekday and month words in a wider tile, for a list a player reads to choose an event. */
  large?: boolean
  /** Let the tile of a range grow to fit its two weekdays, where the fixed width would cut them off (a phone's list rows). Off, every tile is one width. */
  fitRange?: boolean
  /**
   * The event row's tile (the eventRow switch): the month on top in gold ink, the day or the days of a range on one line
   * ("16–18"), the weekday or weekdays under it ("Sat–Mon") and the year last, only when it is not this year. The tile
   * is one width, wide enough for a range over two months, so the names and actions down a list line up. A screen reader hears the words formatEventDates writes, each day in a <time> of its own.
   */
  monthFirst?: boolean
}

/** formatDate's words in their parts: weekday, month, day and the year when asked for. */
const PARTS = /^([A-Z][a-z]{2}), ([A-Z][a-z]{2}) (\d{1,2})(?:, (\d+))?$/

/** The Central calendar day of a value as YYYY-MM-DD, or null when it cannot be read. */
function calendarDay(value: DateInput, stored: StoredAs | undefined): string | null {
  const p = zonedParts(value, { stored })
  if (!p) return null
  const two = (n: number) => String(n).padStart(2, '0')
  return `${String(p.year).padStart(4, '0')}-${two(p.month)}-${two(p.day)}`
}

/**
 * Two parts of a range joined by a dash the eye sees and the page's text does not hold: the dash is drawn by CSS, so
 * the copy rule against dashes in the words (the page's text) is kept, and a screen reader hears the words once anyway.
 */
function joined(first: string, last: string) {
  return (
    <>
      <span className="after:content-['–']">{first}</span>
      {last}
    </>
  )
}

export function DateBlock({ value, endValue, year = false, stored, className, large = false, fitRange = false, monthFirst = false }: DateBlockProps) {
  if (value === null || value === undefined || value === '') return null
  const words = formatDate(value, { year, stored })
  const day = calendarDay(value, stored)
  if (!day) return <span className={className}>{words}</span>
  const parts = PARTS.exec(words)
  if (!parts) return <time dateTime={day} className={className}>{words}</time>

  if (monthFirst) return <MonthFirstTile value={value} endValue={endValue} stored={stored} className={className} day={day} parts={parts} />

  const small = cn(large ? 'text-sm' : 'text-xs', 'font-semibold tracking-wider text-ink-muted uppercase')
  const tile = cn(
    'inline-flex min-h-16 flex-none flex-col items-center justify-center gap-1 rounded-lg border border-hairline bg-surface px-0.5 py-2 text-center leading-none text-ink',
    large ? 'w-[4.75rem]' : 'w-16',
    className,
  )
  // With fitRange, a range holds two weekdays and two days ("MON–TUE") in a tile that grows to fit them and is never narrower than the one-date tile.
  const rangeTile = fitRange
    ? cn(
      'inline-flex min-h-16 flex-none flex-col items-center justify-center gap-1 rounded-lg border border-hairline bg-surface py-2 text-center leading-none text-ink',
      large ? 'min-w-[4.75rem] px-2' : 'min-w-16 px-1',
      className,
    )
    : tile

  const endDay = endValue !== null && endValue !== undefined && endValue !== '' ? calendarDay(endValue, stored) : null
  const endParts = endDay && endDay > day ? PARTS.exec(formatDate(endValue as DateInput, { year, stored })) : null
  if (endDay && endParts) {
    const endWords = formatDate(endValue as DateInput, { year, stored })
    const sameMonth = parts[2] === endParts[2]
    return (
      <span data-slot="date-block" data-range="" className={rangeTile}>
        <span className="sr-only">
          <time dateTime={day}>{words}</time> to <time dateTime={endDay}>{endWords}</time>
        </span>
        <span aria-hidden="true" className={small}>{joined(parts[1], endParts[1])}</span>
        <span aria-hidden="true" className="text-xl font-bold tabular-nums">{joined(parts[3], endParts[3])}</span>
        <span aria-hidden="true" className={small}>{sameMonth ? parts[2] : joined(parts[2], endParts[2])}</span>
        {endParts[4] && <span aria-hidden="true" className={cn(large ? 'text-sm' : 'text-xs', 'text-ink-muted tabular-nums')}>{endParts[4]}</span>}
      </span>
    )
  }

  return (
    <time
      dateTime={day}
      data-slot="date-block"
      className={tile}
    >
      <span className="sr-only">{words}</span>
      <span aria-hidden="true" className={small}>{parts[1]}</span>
      <span aria-hidden="true" className="text-xl font-bold tabular-nums">{parts[3]}</span>
      <span aria-hidden="true" className={small}>{parts[2]}</span>
      {parts[4] && <span aria-hidden="true" className={cn(large ? 'text-sm' : 'text-xs', 'text-ink-muted tabular-nums')}>{parts[4]}</span>}
    </time>
  )
}

const ROW_TILE = 'inline-flex min-h-16 w-20 flex-none flex-col items-center justify-center gap-1 rounded-[10px] border border-hairline bg-surface-2 px-1 py-2 text-center leading-none text-ink'
const ROW_MONTH = 'text-[13px] font-bold uppercase tracking-wider text-gold-ink'
const ROW_WEEKDAY = 'text-[13px] text-ink-muted'
const ROW_DAY = 'text-xl font-bold tabular-nums'

/** The row tile of the eventRow switch (see monthFirst above). `day` and `parts` are the start's, already read. */
function MonthFirstTile({ value, endValue, stored, className, day, parts }: { value: DateInput; endValue?: DateInput | null; stored?: StoredAs; className?: string; day: string; parts: RegExpExecArray }) {
  const endDay = endValue !== null && endValue !== undefined && endValue !== '' ? calendarDay(endValue, stored) : null
  const endParts = endDay && endDay > day ? PARTS.exec(formatDate(endValue as DateInput, { stored })) : null
  const words = formatEventDates(value, endParts ? endValue : null, { stored })
  const year = /(\d{4})$/.exec(words)?.[1]
  const yearLine = year ? <span aria-hidden="true" className="text-[13px] text-ink-muted tabular-nums">{year}</span> : null
  if (endDay && endParts) {
    const [first, last] = words.split(' to ')
    const sameMonth = parts[2] === endParts[2]
    return (
      <span data-slot="date-block" data-range="" className={cn(ROW_TILE, className)}>
        <span className="sr-only"><time dateTime={day}>{first}</time> to <time dateTime={endDay}>{last}</time></span>
        <span aria-hidden="true" className={ROW_MONTH}>{sameMonth ? parts[2] : joined(parts[2], endParts[2])}</span>
        <span aria-hidden="true" className={ROW_DAY}>{joined(parts[3], endParts[3])}</span>
        <span aria-hidden="true" className={ROW_WEEKDAY}>{joined(parts[1], endParts[1])}</span>
        {yearLine}
      </span>
    )
  }
  return (
    <time dateTime={day} data-slot="date-block" className={cn(ROW_TILE, className)}>
      <span className="sr-only">{words}</span>
      <span aria-hidden="true" className={ROW_MONTH}>{parts[2]}</span>
      <span aria-hidden="true" className={ROW_DAY}>{parts[3]}</span>
      <span aria-hidden="true" className={ROW_WEEKDAY}>{parts[1]}</span>
      {yearLine}
    </time>
  )
}
