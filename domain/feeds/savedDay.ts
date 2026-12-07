// domain/feeds/savedDay.ts
// The day a home page feed's saved posts are from, in the words the stale
// note and the report to the LCA admins both use: "Friday, November 27".
//
// The saved copy's time comes from the database's datetime('now'), which is
// UTC written with no zone mark ("2026-11-28 00:13:46"), so it is read as UTC
// and then shown on Louisiana's calendar: that example is 6:13 PM Central on
// Friday, November 27, not Saturday the 28th.

import { CENTRAL_TIME_ZONE } from '../format/date'

/** The instant a saved copy's time names, or null when it is not a time this reads. */
export function savedAtMs(cachedAt: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.exec(cachedAt.trim())
  if (!m) return null
  const [, y, mo, d, h, mi, s, zone] = m
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s ?? '00'}${zone ?? 'Z'}`
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? null : ms
}

/** "Friday, November 27": the Central day of a saved copy's time, or null when the time cannot be read. */
export function savedDay(cachedAt: string): string | null {
  const ms = savedAtMs(cachedAt)
  if (ms === null) return null
  return new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: CENTRAL_TIME_ZONE })
}

/** The stale note's first words, as the dot on a home page feed shows them. */
export function staleNoteWords(cachedAt: string): string {
  const day = savedDay(cachedAt)
  return day ? `Showing saved posts from ${day}. The live feed isn't updating.` : "Showing saved posts. The live feed isn't updating."
}
