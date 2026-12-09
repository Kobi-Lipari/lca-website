// src/components/dashboard/rail/useAnnounceEvents.ts
//
// The events a club rep or director may ask LCA to announce, as the one answer
// My LCA already reads for Your tools gives them (GET announce-requests?mine=1);
// asked only for a person who has the Announce an event item. The answer is
// loading until it is known, ready with the events, or failed (the read did not
// come back), and a failed one can be asked again. Nothing is asked, and the
// answer stays loading, for a person who is not asked.
import { useCallback, useEffect, useState } from 'react'

import { getMyAnnounceRequests } from '@/areas/admin/api'
import type { AskableEvent } from '@/components/dashboard/yourTools'

export type AnnounceEvents =
  | { readonly state: 'loading' }
  | { readonly state: 'failed'; readonly retry: () => void }
  | { readonly state: 'ready'; readonly events: ReadonlyArray<AskableEvent> }

export function useAnnounceEvents(asked: boolean): AnnounceEvents {
  const [answer, setAnswer] = useState<{ state: 'loading' } | { state: 'failed' } | { state: 'ready'; events: ReadonlyArray<AskableEvent> }>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // Asked turning false and then true (a resize, or ?view=classic and back) starts again, so a stale failure is not kept.
  const [askedFor, setAskedFor] = useState(asked)
  if (askedFor !== asked) {
    setAskedFor(asked)
    if (asked) setAnswer({ state: 'loading' })
  }
  const retry = useCallback(() => {
    setAnswer({ state: 'loading' })
    setAttempt((n) => n + 1)
  }, [])
  useEffect(() => {
    if (!asked) return
    let current = true
    getMyAnnounceRequests()
      .then((read) => {
        if (current) setAnswer({ state: 'ready', events: read.events })
      })
      .catch(() => {
        if (current) setAnswer({ state: 'failed' })
      })
    return () => {
      current = false
    }
  }, [asked, attempt])
  if (!asked || answer.state === 'loading') return { state: 'loading' }
  return answer.state === 'failed' ? { state: 'failed', retry } : answer
}
