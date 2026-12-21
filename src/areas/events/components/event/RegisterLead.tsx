// src/areas/events/components/event/RegisterLead.tsx
//
// The top of the event page's register card with eventRegister on: the status
// first, then the price, then how full the event is, then when entry closes.
// The registration form under it is the page's own and is not touched here.
import { StatusBadge } from '@/components/StatusBadge'
import type { EventStage } from '@domain/events/eventPage'
import { registerTag, spotsWords } from '../../registerWords'

export interface RegisterLeadProps {
  /** The heading's id, which the phone's bar moves the focus to. */
  headingId: string
  heading: string
  stage: EventStage
  full: boolean
  /** The price in one line; null where the reader has no use for it (already entered, or the event has begun). */
  price: string | null
  entered: number
  limit: number | null
  /** "Closes Thu, Jan 14, 6:00 PM Central", or null. */
  closes: string | null
}

export function RegisterLead({ headingId, heading, stage, full, price, entered, limit, closes }: RegisterLeadProps) {
  const tag = registerTag(stage, full)
  const words = spotsWords(entered, limit)
  return (
    <div data-slot="register-lead" className="space-y-3 bg-card px-5 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} tabIndex={-1} className="text-lg font-bold text-ink outline-none">{heading}</h2>
        <StatusBadge status={tag.status} on="light">{tag.words}</StatusBadge>
      </div>
      {price && <p className="text-3xl font-bold tracking-tight text-ink tabular-nums">{price}</p>}
      <div>
        <p className="text-sm font-medium text-ink">{words}</p>
        {limit ? (
          <div
            role="progressbar" aria-label="Spots filled" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(entered, limit)} aria-valuetext={words}
            className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-status-open" style={{ width: `${Math.min(100, Math.round((entered / limit) * 100))}%` }} />
          </div>
        ) : null}
      </div>
      {closes && <p className="text-sm text-muted-foreground">{closes}</p>}
    </div>
  )
}
