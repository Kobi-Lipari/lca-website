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
  // The rows read so far, and every id asked for: a line already asked for is never asked again, and one not asked for
  // yet is never skipped, however the caller's lines change.
  const [read, setRead] = useState<{ rows: ApiTournamentListItem[]; asked: ReadonlySet<string> }>({ rows: [], asked: new Set() })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The caller may narrow its lines once an answer comes in: only rows still among them are drawn.
  const ids = new Set(lines.map((l) => l.id))
  const rows = read.rows.filter((t) => ids.has(t.id))
  const unread = lines.filter((l) => !read.asked.has(l.id))
  const left = unread.length

  const showMore = useCallback(async () => {
    const asked = unread.slice(0, COMPLETED_PAGE).map((l) => l.id)
    if (asked.length === 0 || loading) return { first: null, left, failed: false }
    setLoading(true)
    setError(null)
    try {
      const found = new Map((await load(asked)).map((t) => [t.id, t]))
      // In the lines' order; an event no longer seen is left out, and none is drawn twice. Put onto the rows as they
      // are now, so a change made while the page was on its way is kept.
      const page = asked.flatMap((id) => found.get(id) ?? [])
      setRead((now) => ({
        rows: [...now.rows, ...page.filter((t) => !now.rows.some((r) => r.id === t.id))],
        asked: new Set([...now.asked, ...asked]),
      }))
      return { first: page.find((t) => !read.rows.some((r) => r.id === t.id))?.id ?? null, left: left - asked.length, failed: false }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The completed tournaments could not be loaded. Try again.')
      return { first: null, left, failed: true }
    } finally {
      setLoading(false)
    }
  }, [unread, left, loading, load, read.rows])

  const update = useCallback((change: (rows: ApiTournamentListItem[]) => ApiTournamentListItem[]) => {
    setRead((now) => ({ ...now, rows: change(now.rows) }))
  }, [])

  return { lines, rows, left, loading, error, showMore, load, update }
}

