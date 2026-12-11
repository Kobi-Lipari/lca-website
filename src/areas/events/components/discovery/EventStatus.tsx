// src/areas/events/components/discovery/EventStatus.tsx
//
// An event's status in words, never by colour alone: StatusBadge's tag for a
// registration state (open, opens soon, full, closed), "In progress" and
// "Completed" as plain pills, and "Partner event" for a partner listing. The
// words are the badge's own, so every page says them the same way.
import type { EventRow } from '@domain/contracts'
import { StatusBadge } from '@/components/StatusBadge'

export function EventStatus({ row }: { row: Pick<EventRow, 'source' | 'status'> }) {
  if (row.source === 'partner') return row.status === 'completed' ? <StatusBadge tone="muted" on="light">Completed</StatusBadge> : <StatusBadge status="partner" on="light" />
  switch (row.status) {
    case 'open': return <StatusBadge status="open" on="light" />
    case 'announced': return <StatusBadge status="soon" on="light" />
    case 'full': return <StatusBadge status="full" on="light" />
    case 'closed': return <StatusBadge status="closed" on="light" />
    case 'in_progress': return <StatusBadge tone="blue" on="light">In progress</StatusBadge>
    default: return <StatusBadge tone="muted" on="light">Completed</StatusBadge>
  }
}
