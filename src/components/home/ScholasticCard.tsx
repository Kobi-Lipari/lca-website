// src/components/home/ScholasticCard.tsx
//
// NEXT SCHOLASTIC EVENT (build spec 5.4): a date block, the name, "Sun, Jan 17 · New Orleans", the one after it
// and "All scholastic events" (Tournaments, filtered to scholastic).
import { formatEventDate } from '@/lib/format'
import { HomeDateBlock } from '@/components/home/HomeDateBlock'
import { placeLine } from '@/components/home/eventWords'
import { Link } from 'react-router-dom'
import { SideCard, SideCardTitle } from '@/components/home/SideCard'
import { scholasticHref, type ScholasticData } from '@/components/home/sideCardData'

export function ScholasticCard({ data }: { data: ScholasticData }) {
  const { event, then } = data
  const place = placeLine(event)
  const day = event.start_date.slice(0, 10)
  return (
    <SideCard label="Next scholastic event" labelId="side-scholastic">
      <div className="mt-2.5 flex items-center gap-3.5">
        <HomeDateBlock value={day} />
        <div className="min-w-0">
          <SideCardTitle id="side-scholastic">{event.name}</SideCardTitle>
          <p className="mt-0.5 text-sm text-ink-muted">{formatEventDate(day)}{place ? ` · ${place}` : ''}</p>
        </div>
      </div>
      {then && <p className="mt-3 text-sm text-ink-muted">Then: {then.name}, {formatEventDate(then.start_date.slice(0, 10))}</p>}
      <Link to={scholasticHref()} className="mt-2.5 inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink hover:underline">All scholastic events →</Link>
    </SideCard>
  )
}
