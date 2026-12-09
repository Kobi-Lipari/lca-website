// src/components/home/homeRows.ts
//
// Which rows the homepage's lists show: the upcoming events and the current
// champions, as plain functions the bands and their tests share.
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import type { ApiChampion } from '@/areas/events/api'

export const UPCOMING_COUNT = 6

/** The rows to show: Louisiana only, soonest first, without the hero's event. */
export function upcomingRows(list: readonly UnifiedTournament[], excludeIds: readonly string[] = []): UnifiedTournament[] {
  return list
    .filter((t) => t.state === 'LA' && !excludeIds.includes(t.id) && t.status !== 'completed')
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id.localeCompare(b.id))
    .slice(0, UPCOMING_COUNT)
}

/** The newest row of each kind, state first. */
export function currentChampions(rows: readonly ApiChampion[]): ApiChampion[] {
  const newest = (kind: ApiChampion['kind']) => rows.filter((r) => r.kind === kind).sort((a, b) => b.year - a.year)[0]
  return [newest('state'), newest('scholastic')].filter((r): r is ApiChampion => Boolean(r))
}

/** True when the newest title is no more than 13 months old: its year's end plus 13 months, counted in whole years from the year given. */
export function championsFresh(rows: readonly ApiChampion[], now: Date = new Date()): boolean {
  if (rows.length === 0) return false
  const newest = Math.max(...rows.map((r) => r.year))
  // A title of year Y is dated at its year's end; 13 months on is the end of January, Y + 2.
  return now.getTime() < Date.UTC(newest + 2, 1, 1)
}

