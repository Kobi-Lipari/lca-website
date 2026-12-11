// functions/utils/series/list.ts
//
// Reading and saving the Grand Prix series list in site_settings under
// SERIES_SETTING_KEY (the same row the standings read): the admin's half.
import type { Env } from '../../types'
import { readScoring } from '../../../domain/series/scoring'
import { SERIES_LIMITS, type SeriesEntry } from '../../../domain/series/list'
import { readSeriesList, SERIES_SETTING_KEY } from './standings'

export async function readSeriesEntries(db: Env['DB']): Promise<SeriesEntry[]> {
  const row = await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(SERIES_SETTING_KEY).first<{ value: string }>()
  return readSeriesList(row?.value).map((s) => ({ id: s.id, name: s.name, season: s.season, scoring: readScoring(s.scoring), events: s.events }))
}

/** Saves the list, or removes the row when it is empty. */
export async function saveSeriesEntries(db: Env['DB'], list: readonly SeriesEntry[], memberId: string): Promise<void> {
  if (list.length === 0) {
    await db.prepare('DELETE FROM site_settings WHERE key = ?').bind(SERIES_SETTING_KEY).run()
    return
  }
  await db
    .prepare(
      `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    )
    .bind(SERIES_SETTING_KEY, JSON.stringify(list), memberId)
    .run()
}

/** The events an admin can pick from: the newest first, never more than a few hundred. */
export async function pickerEvents(db: Env['DB']): Promise<Array<{ id: string; name: string; date: string }>> {
  const res = await db.prepare('SELECT id, name, date FROM tournaments ORDER BY date DESC, name ASC LIMIT 300').all<{ id: string; name: string; date: string }>()
  return res.results ?? []
}

/** The ids among `ids` that name no event. */
export async function unknownEventIds(db: Env['DB'], ids: readonly string[]): Promise<string[]> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return []
  const found = new Set<string>()
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50)
    const res = await db.prepare(`SELECT id FROM tournaments WHERE id IN (${chunk.map(() => '?').join(',')})`).bind(...chunk).all<{ id: string }>()
    for (const r of res.results ?? []) found.add(r.id)
  }
  return unique.filter((id) => !found.has(id))
}

export const MAX_SERIES_EVENTS = SERIES_LIMITS.events
