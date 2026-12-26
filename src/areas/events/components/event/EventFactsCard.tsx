// src/areas/events/components/event/EventFactsCard.tsx
//
// The sidebar's facts card on the unified event page (WS05): the dates with
// weekdays, the venue, the organizer, the entry fee ladder, the spots, and a
// link to copy. It sits above the registration card and changes nothing in it.

import { useState } from 'react'
import { CalendarPlus, Link2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { GlossaryLink } from '@/areas/glossary'
import { cn } from '@/lib/utils'
import { eventDatesText, type FeeLine } from '@domain/events/eventPage'
import { eventIcs } from '@/lib/eventCalendar'

export interface EventFactsProps {
  name: string
  date: string
  endDate: string | null
  venue: string | null
  location: string
  organizer: string | null
  fees: readonly FeeLine[]
  /** True once entries stop mattering to the reader: the event is under way or over. */
  over: boolean
  /** The rounds and pairing system, and the time control in words, where the register card does not say them (eventRegister). */
  format?: React.ReactNode
  timeControl?: string | null
  /** A cancelled event is not offered for a calendar. */
  cancelled?: boolean
}

function Fact({ term, children }: { term: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{term}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children}</dd>
    </div>
  )
}

/** Copies the page's own address; says so in words, and offers the address to select where copying fails. */
function CopyLink() {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}`)
      setState('copied')
    } catch {
      setState('failed')
    }
  }
  return (
    <div>
      <Button type="button" variant="outline" size="sm" className="min-h-11 w-full" onClick={copy}>
        <Link2 className="size-4" aria-hidden /> {state === 'copied' ? 'Link copied' : 'Copy link to share'}
      </Button>
      <p role="status" className="sr-only">{state === 'copied' ? 'Link copied' : state === 'failed' ? 'Could not copy the link' : ''}</p>
      {state === 'failed' && <p className="mt-2 text-xs text-muted-foreground">Copy the address from your browser's address bar.</p>}
    </div>
  )
}

/** Saves the event as a calendar file (all day, every day of the event), made in the browser; nothing is sent anywhere. */
function AddToCalendar({ name, date, endDate, place }: { name: string; date: string; endDate: string | null; place: string }) {
  function save() {
    const blob = new Blob([eventIcs({ name, date, endDate, place, url: `${window.location.origin}${window.location.pathname}` })], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'event'}.ics`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }
  return (
    <Button type="button" variant="outline" size="sm" className="min-h-11 w-full" onClick={save}>
      <CalendarPlus className="size-4" aria-hidden /> Add to calendar
    </Button>
  )
}

export function EventFactsCard(p: EventFactsProps) {
  return (
    <section aria-label="Event facts" className="rounded-xl border bg-card p-5 shadow-xs">
      <dl className="space-y-4">
        <Fact term="Dates">{eventDatesText(p.date, p.endDate)}</Fact>
        <Fact term="Venue">
          {p.venue && <span className="block font-medium">{p.venue}</span>}
          <span className="text-muted-foreground">{p.location}</span>
        </Fact>
        {p.format && <Fact term="Format">{p.format}</Fact>}
        {p.timeControl && <Fact term={<GlossaryLink id="time-control" className="-my-3 inline-flex min-h-11 items-center">Time control</GlossaryLink>}>{p.timeControl}</Fact>}
        {p.organizer && <Fact term="Organizer">{p.organizer}</Fact>}
        {p.fees.length > 0 && (
          <Fact term="Entry fee">
            <ul className="space-y-1">
              {p.fees.map((f) => (
                <li key={f.key} className={cn('flex items-baseline justify-between gap-3', f.current && !p.over ? 'font-semibold text-ink' : 'text-muted-foreground')}>
                  <span>
                    {f.label}{f.current && !p.over && p.fees.length > 1 ? ' (now)' : ''}
                    {f.when && <span className="block text-xs font-normal">{f.when}</span>}
                  </span>
                  <span className="shrink-0">{f.amount}</span>
                </li>
              ))}
            </ul>
          </Fact>
        )}
      </dl>
      <div className="mt-5 space-y-3 border-t pt-4">
        {!p.cancelled && <AddToCalendar name={p.name} date={p.date} endDate={p.endDate} place={[p.venue, p.location].filter(Boolean).join(', ')} />}
        <CopyLink />
      </div>
    </section>
  )
}
