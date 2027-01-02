// src/components/dashboard/rail/useNextLcaEvents.ts
//
// LCA's next events for My LCA's Home (NextTournaments.tsx), read once from GET /api/events: those entered on this site and
// those LCA lists itself and takes entries for elsewhere.
import { useEffect, useState } from 'react'
import type { EventRow } from '@domain/contracts'
import { isLcaOrganizer } from '@domain/events/lcaListing'
import { getEvents } from '@/areas/events/api'

/** The most events the list shows. */
const SHOWN = 3

/** LCA's next events: null while they load, empty when there are none or the answer did not come. Asked for only while `wanted`. */
export function useNextLcaEvents(wanted: boolean): readonly EventRow[] | null {
  const [events, setEvents] = useState<readonly EventRow[] | null>(null)
  useEffect(() => {
    if (!wanted) return
    const controller = new AbortController()
    getEvents('', controller.signal)
      .then((answer) => setEvents(answer.events.filter((row) => (row.source === 'lca' || isLcaOrganizer(row.organizer)) && row.status !== 'completed').slice(0, SHOWN)))
      .catch(() => { if (!controller.signal.aborted) setEvents([]) })
    return () => controller.abort()
  }, [wanted])
  return events
}
