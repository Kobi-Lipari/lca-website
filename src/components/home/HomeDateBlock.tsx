// src/components/home/HomeDateBlock.tsx
//
// The date block of the homepage's event rows and scholastic card (build spec 3): 64px wide, the soft fill,
// a 1px line and 10px corners. The month on top in gold text (11px bold caps), the day in Geist 700 22px
// (16px for a range such as 16 to 18) and the weekday under it in 11px muted. The numbers are tabular.
// It is a <time> with the calendar day (a range reads out as two <time>s, once), the stacked parts for
// the eye only. A range's dash is drawn by CSS, so the page's words hold no dash.
import { zonedParts, type DateInput } from '@domain/format/date'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { lighterOn } from '@/components/home/lighterData'

const PARTS = /^([A-Z][a-z]{2}), ([A-Z][a-z]{2}) (\d{1,2})$/
const DASH = String.raw`after:content-['\2013']`

const dayOf = (value: DateInput): string | null => {
  const p = zonedParts(value)
  if (!p) return null
  const two = (n: number) => String(n).padStart(2, '0')
  return `${String(p.year).padStart(4, '0')}-${two(p.month)}-${two(p.day)}`
}

const frame = 'inline-flex w-16 flex-none flex-col items-center justify-center gap-1 rounded-[10px] border border-hairline bg-surface-2 px-0.5 py-2.5 text-center leading-none'
const month = 'text-[11px] font-bold uppercase tracking-wider text-gold-ink'
const weekday = 'text-[11px] text-ink-muted'
// The lighter homepage keeps to its text scale: 12 for the small words, 20 for the day.
const monthLight = 'text-xs font-bold uppercase tracking-wider text-gold-ink'
const weekdayLight = 'text-xs text-ink-muted'

function Joined({ a, b }: { a: string; b: string }) {
  return (<><span className={DASH}>{a}</span>{b}</>)
}

export function HomeDateBlock({ value, endValue, className }: { value: DateInput; endValue?: DateInput | null; className?: string }) {
  const light = lighterOn()
  const month_ = light ? monthLight : month
  const weekday_ = light ? weekdayLight : weekday
  const day = dayOf(value)
  const words = formatDate(value)
  const parts = PARTS.exec(words)
  if (!day || !parts) return <span className={className}>{words}</span>

  const endDay = endValue ? dayOf(endValue) : null
  const endWords = endValue ? formatDate(endValue) : ''
  const endParts = endDay && endDay > day ? PARTS.exec(endWords) : null
  if (endDay && endParts) {
    const same = parts[2] === endParts[2]
    return (
      <span data-slot="home-date-block" data-range="" className={cn(frame, className)}>
        <span className="sr-only"><time dateTime={day}>{words}</time> to <time dateTime={endDay}>{endWords}</time></span>
        <span aria-hidden="true" className={month_}>{same ? parts[2] : <Joined a={parts[2]} b={endParts[2]} />}</span>
        <span aria-hidden="true" className="text-base font-bold tabular-nums text-ink"><Joined a={parts[3]} b={endParts[3]} /></span>
        <span aria-hidden="true" className={weekday_}><Joined a={parts[1]} b={endParts[1]} /></span>
      </span>
    )
  }
  return (
    <time dateTime={day} data-slot="home-date-block" className={cn(frame, className)}>
      <span className="sr-only">{words}</span>
      <span aria-hidden="true" className={month_}>{parts[2]}</span>
      <span aria-hidden="true" className={cn(light ? 'text-xl' : 'text-[22px]', 'font-bold tabular-nums text-ink')}>{parts[3]}</span>
      <span aria-hidden="true" className={weekday_}>{parts[1]}</span>
    </time>
  )
}
