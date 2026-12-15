// src/areas/events/components/discovery/useEvents.ts
//
// Reads the events list for a filter text and keeps the last good answer on
// screen while the next one loads, so a filter change never blanks the list.
// A request that is overtaken is cancelled, and only the newest answer is
// drawn. The one call is getEvents in the events area's api.ts; for the State
// choices the answer leaves out (Florida, Out of State, All) the older feed's
// partner events in those states are read as well (outsideRows.ts). When the
// call fails the page says so and offers Try again, which asks once more.
import { useCallback, useEffect, useState } from 'react'
import type { EventRow } from '@domain/contracts'
import type { EventsQuery } from '@domain/events/discovery'
import { getClearinghouse, getEvents } from '@/areas/events/api'
import { mergeRows, outsideRows } from './outsideRows'

export interface EventsState {
  rows: readonly EventRow[]
  /** The day the answer counts "today" from, Central time; '' until the first answer. */
  today: string
  /** True until the answer to the current filters has come. */
  loading: boolean
  error: string | null
  /** Asks again, after an error. */
  retry: () => void
}

interface Answered {
  /** The filter text this answer is for. */
  query: string
  rows: readonly EventRow[]
  today: string
  error: string | null
}

const FAILED = 'The tournaments could not be loaded.'

/**
 * @param query    the filter text for the server, from apiQueryString
 * @param outside  the page's own state when it also needs the states the answer leaves out; null when it does not
 */
export function useEvents(query: string, outside: EventsQuery | null = null): EventsState {
  const [answered, setAnswered] = useState<Answered | null>(null)
  const [attempt, setAttempt] = useState(0)
  // The outside states are part of the question: a different set is a different answer.
  const key = `${query}|${outside ? `${outside.tab}|${outside.when}|${outside.from}|${outside.to}|${outside.type}|${outside.sort}` : ''}|${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    ;(async () => {
      const answer = await getEvents(query, controller.signal)
      if (!outside) return { rows: answer.events, today: answer.today }
      const feed = await getClearinghouse(outside.tab !== 'results')
      return { rows: mergeRows(answer.events, outsideRows(feed.tournaments ?? [], outside, answer.today), outside.sort), today: answer.today }
    })()
      .then((got) => {
        if (!controller.signal.aborted) setAnswered({ query: key, rows: got.rows, today: got.today, error: null })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setAnswered((previous) => ({
          query: key,
          rows: previous?.rows ?? [],
          today: previous?.today ?? '',
          error: err instanceof Error && err.message ? err.message : FAILED,
        }))
      })
    return () => controller.abort()
    // `outside` is read through `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  return {
    rows: answered?.rows ?? [],
    today: answered?.today ?? '',
    loading: answered === null || answered.query !== key,
    error: answered && answered.query === key ? answered.error : null,
    retry,
  }
}
