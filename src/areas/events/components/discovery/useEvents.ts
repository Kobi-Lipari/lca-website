// src/areas/events/components/discovery/useEvents.ts
//
// Reads the events list for a filter text and keeps the last good answer on
// screen while the next one loads, so a filter change never blanks the list.
// A request that is overtaken is cancelled, and only the newest answer is
// drawn. The one call is getEvents in the events area's api.ts.
import { useEffect, useState } from 'react'
import type { EventRow } from '@domain/contracts'
import { getEvents } from '@/areas/events/api'

export interface EventsState {
  rows: readonly EventRow[]
  /** The day the answer counts "today" from, Central time; '' until the first answer. */
  today: string
  /** True until the answer to the current filters has come. */
  loading: boolean
  error: string | null
}

interface Answered {
  /** The filter text this answer is for. */
  query: string
  rows: readonly EventRow[]
  today: string
  error: string | null
}

export function useEvents(query: string): EventsState {
  const [answered, setAnswered] = useState<Answered | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getEvents(query, controller.signal)
      .then((answer) => setAnswered({ query, rows: answer.events, today: answer.today, error: null }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setAnswered((previous) => ({
          query,
          rows: previous?.rows ?? [],
          today: previous?.today ?? '',
          error: err instanceof Error ? err.message : 'The tournaments could not be loaded.',
        }))
      })
    return () => controller.abort()
  }, [query])

  return {
    rows: answered?.rows ?? [],
    today: answered?.today ?? '',
    loading: answered === null || answered.query !== query,
    error: answered?.error ?? null,
  }
}
