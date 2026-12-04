// src/areas/admin/useCompletedPages.ts
//
// The completed events of Admin's and the Workspace's tournament lists, read a page at a time (the paging plan's
// fourth part). The first read gives a line for each completed event, newest first; the caller scopes the lines as it
// scopes the list, so "Show N completed" counts the same events as before, and each press reads the next 50 in full.
import { useCallback, useState } from 'react'
import type { ApiCompletedTournamentLine, ApiTournamentListItem } from '@/lib/api'

/**
 * How many completed events one press reads: the page's own copy of TOURNAMENTS_IDS_MAX in domain/contracts/events.ts,
 * which the site may not import at run time; test/unit/tournaments-completed.test.tsx holds the two equal.
 */
export const COMPLETED_PAGE = 50

/** The completed events of a list, read a page at a time from their lines. */
export interface CompletedPages {
  /** Every completed event the list holds, newest first, as the caller scoped them. */
  lines: readonly ApiCompletedTournamentLine[]
  /** The ones read in full so far, in the same order. */
  rows: ApiTournamentListItem[]
  /** How many lines are still to read. */
  left: number
  loading: boolean
  /** The last read could not be done, in words; null otherwise. */
  error: string | null
  /** Reads the next page; resolves to the first new row's id (null when none came), how many are left, and whether it failed. */
  showMore: () => Promise<{ first: string | null; left: number; failed: boolean }>
  /** Reads these events in full, for a starting point of New tournament. */
  load: (ids: string[]) => Promise<ApiTournamentListItem[]>
  /** Puts a change to the rows read in place, as after a club change. */
  update: (change: (rows: ApiTournamentListItem[]) => ApiTournamentListItem[]) => void
}

/** The completed events of `lines`, read through `load` a page at a time. */
export function useCompletedPages(
  lines: readonly ApiCompletedTournamentLine[],
  load: (ids: string[]) => Promise<ApiTournamentListItem[]>,
): CompletedPages {
  const [read, setRead] = useState<{ rows: ApiTournamentListItem[]; count: number }>({ rows: [], count: 0 })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The caller may narrow its lines once an answer comes in: only rows still among them are drawn.
  const ids = new Set(lines.map((l) => l.id))
  const rows = read.rows.filter((t) => ids.has(t.id))
  const count = Math.min(read.count, lines.length)
  const left = lines.length - count

  const showMore = useCallback(async () => {
    const asked = lines.slice(count, count + COMPLETED_PAGE).map((l) => l.id)
    if (asked.length === 0 || loading) return { first: null, left, failed: false }
    setLoading(true)
    setError(null)
    try {
      const found = new Map((await load(asked)).map((t) => [t.id, t]))
      // In the lines' order; an event no longer seen is left out, and none is drawn twice.
      const fresh = asked.flatMap((id) => found.get(id) ?? []).filter((t) => !read.rows.some((r) => r.id === t.id))
      setRead({ rows: [...read.rows, ...fresh], count: count + asked.length })
      return { first: fresh[0]?.id ?? null, left: left - asked.length, failed: false }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The completed tournaments could not be loaded. Try again.')
      return { first: null, left, failed: true }
    } finally {
      setLoading(false)
    }
  }, [lines, count, left, loading, load, read.rows])

  const update = useCallback((change: (rows: ApiTournamentListItem[]) => ApiTournamentListItem[]) => {
    setRead((now) => ({ ...now, rows: change(now.rows) }))
  }, [])

  return { lines, rows, left, loading, error, showMore, load, update }
}

