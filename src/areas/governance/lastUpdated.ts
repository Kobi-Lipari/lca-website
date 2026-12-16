// src/areas/governance/lastUpdated.ts
//
// The "Last updated" line under each About tab's title (WS14 criterion 5):
// the newest stamp among the records a tab shows, in the site's date words.
import { formatDate } from '@/lib/format'

/** Reads a stored stamp (SQLite's "2026-09-07 12:00:00" or an ISO string) as a time, or NaN. */
function stampTime(stamp: string): number {
  const text = /^\d{4}-\d{2}-\d{2}$/.test(stamp) ? `${stamp}T12:00:00Z` : stamp.replace(' ', 'T')
  return Date.parse(/(Z|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text}Z`)
}

/** The newest of the stamps that can be read, or null when none can. */
export function latestStamp(stamps: ReadonlyArray<string | null | undefined>): string | null {
  let best: string | null = null
  let bestTime = Number.NEGATIVE_INFINITY
  for (const stamp of stamps) {
    if (!stamp) continue
    const time = stampTime(stamp)
    if (Number.isNaN(time) || time <= bestTime) continue
    best = stamp
    bestTime = time
  }
  return best
}

/** "Last updated Mon, Sep 7, 2026", or the plain words for a tab with nothing recorded yet. */
export function lastUpdatedWords(stamp: string | null): string {
  if (!stamp) return 'Last updated: not yet recorded'
  const day = /^\d{4}-\d{2}-\d{2}$/.test(stamp) ? formatDate(stamp, { year: true }) : formatDate(stamp, { year: true, stored: 'utc' })
  return `Last updated ${day}`
}
