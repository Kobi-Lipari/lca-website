// src/components/home/ClosingCard.tsx
//
// ENTRIES CLOSE SOON (build spec 5.4): the LCA event with online entry that closes soonest within 7 days, when
// it closes in words, and an Enter now button to the event's own page, where entry is.
import { Link } from 'react-router-dom'
import { eventLink } from '@/components/home/eventWords'
import { SideCard, SideCardTitle } from '@/components/home/SideCard'
import type { ClosingData } from '@/components/home/sideCardData'

export function ClosingCard({ data }: { data: ClosingData }) {
  const link = eventLink(data.event)
  return (
    <SideCard label="Entries close soon" labelId="side-closing">
      <SideCardTitle id="side-closing">{data.event.name}</SideCardTitle>
      <p className="mt-1 text-sm text-ink-muted">{data.words}</p>
      {link && (
        <Link to={link.href} className="mt-3 inline-flex min-h-11 items-center rounded-[10px] bg-ink px-3.5 text-sm font-semibold text-ground hover:opacity-90">
          Enter now<span className="sr-only">: {data.event.name}</span>
        </Link>
      )}
    </SideCard>
  )
}
