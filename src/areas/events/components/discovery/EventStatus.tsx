// src/areas/events/components/discovery/EventStatus.tsx
//
// An event's two tags, always in words and never by colour or a dot alone: who
// runs it ("LCA event" with the LCA's rook, or "Outside organizer" with the
// outbound mark, since its registration is on the organizer's site) and, for an
// LCA event, where its registration stands (open, opens soon, full, closed), or
// "In progress" and "Completed". The words are StatusBadge's own, 14 pixels here
// so a player can read them, and every page says them the same way.
import { isLcaOrganizer } from '@domain/events/lcaListing'
import type { EventRow } from '@domain/contracts'
import { StatusBadge } from '@/components/StatusBadge'
import { CancelledTag } from '@/components/CancelledTag'

/** 14 pixels high enough to read, in the tag's own shape. */
const BIG = 'h-7 text-sm'

export function EventStatus({ row }: { row: Pick<EventRow, 'source' | 'status' | 'organizer'> }) {
  if (row.source === 'partner') {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {isLcaOrganizer(row.organizer)
          ? <StatusBadge status="lca" on="light" className={BIG} />
          : <StatusBadge status="partner" on="light" className={BIG}>Outside organizer</StatusBadge>}
        {row.status === 'completed' && <StatusBadge tone="muted" on="light" className="text-sm">Completed</StatusBadge>}
      </span>
    )
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <StatusBadge status="lca" on="light" className={BIG} />
      {lcaStatus(row.status)}
    </span>
  )
}

function lcaStatus(status: EventRow['status']) {
  switch (status) {
    case 'open': return <StatusBadge status="open" on="light" className={BIG} />
    case 'announced': return <StatusBadge status="soon" on="light" className={BIG} />
    case 'full': return <StatusBadge status="full" on="light" className={BIG} />
    case 'closed': return <StatusBadge status="closed" on="light" className={BIG} />
    case 'cancelled': return <CancelledTag className={BIG} />
    case 'in_progress': return <StatusBadge tone="blue" on="light" className="text-sm">In progress</StatusBadge>
    default: return <StatusBadge tone="muted" on="light" className="text-sm">Completed</StatusBadge>
  }
}

/** An LCA event's state in words, for a row that draws its own tags (the eventRow switch). */
export function LcaStatusTag({ status }: { status: EventRow['status'] }) {
  return lcaStatus(status)
}
