// src/components/dashboard/rail/useAnnounceEvents.ts
//
// The events a club rep or director may ask LCA to announce, as the one answer
// My LCA already reads for Your tools gives them (GET announce-requests?mine=1);
// asked only for a person who has the Announce an event item. null until it is
// known and when the read fails (so no count is drawn, never 0).
import { useEffect, useState } from 'react'

import { getMyAnnounceRequests } from '@/areas/admin/api'
import type { AskableEvent } from '@/components/dashboard/yourTools'

export function useAnnounceEvents(asked: boolean): ReadonlyArray<AskableEvent> | null {
  const [events, setEvents] = useState<ReadonlyArray<AskableEvent> | null>(null)
  useEffect(() => {
    if (!asked) return
    let current = true
    getMyAnnounceRequests()
      .then((answer) => {
        if (current) setEvents(answer.events)
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [asked])
  return asked ? events : null
}
