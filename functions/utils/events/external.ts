// functions/utils/events/external.ts
//
// The one read of the external (not LCA) tournaments for every listing and
// the API: the feed's `clearinghouse` rows and the manually added ones
// (manual_events), merged into one card per event by domain/events/dedupe.ts.
// The manual rows are read only while `manualOn` is true and their table
// exists, so with the switch off, or before migration 0102, the answer is
// exactly the feed's.
import { dedupeEvents, groupEvents, pairKey, type DedupeGroup } from '../../../domain/events/dedupe'

export type ExternalRow = Record<string, unknown> & {
  id: string
  name: string
  start_date: string
}

/** The server's copy of the manualEvents switch in src/lib/features.ts: off, the public feeds are exactly the feed's rows. */
export const MANUAL_EVENTS_ON = false

export type ExternalOrigin = 'feed' | 'manual'

export const MANUAL_ID_PREFIX = 'manual-'

/** The "not the same" pairs, as pairKey values. Empty before migration 0103's table exists. */
export async function readNotSame(db: D1Database): Promise<Set<string>> {
  try {
    const { results } = await db.prepare('SELECT pair_key FROM event_merge_overrides').all<{ pair_key: string }>()
    return new Set((results ?? []).map((r) => r.pair_key))
  } catch {
    return new Set()
  }
}

/** The manual rows shaped like the feed's, with the `manual` flag, or none when the table is not there yet. */
export async function readManualRows(db: D1Database, filters: { state?: string | null; upcoming?: boolean } = {}): Promise<ExternalRow[]> {
  const where: string[] = []
  const binds: string[] = []
  if (filters.state && filters.state !== 'all') { where.push('state = ?'); binds.push(filters.state) }
  if (filters.upcoming) where.push("COALESCE(end_date, start_date) >= date('now')")
  try {
    const stmt = db.prepare(`SELECT id, name, start_date, end_date, organizer, city, state, venue, rating_system,
        eligibility, contact, link FROM manual_events ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY start_date ASC, id ASC`)
    const { results } = await (binds.length ? stmt.bind(...binds) : stmt).all<Record<string, unknown>>()
    return (results ?? []).map((r) => ({ ...r, id: String(r.id), name: String(r.name), start_date: String(r.start_date), is_lca: 0, source: 'clearinghouse', manual: true, sections: [] }))
  } catch {
    return []
  }
}

type Tagged = ExternalRow & { origin: ExternalOrigin }

function tag(rows: ExternalRow[], origin: ExternalOrigin): Tagged[] {
  return rows.map((r) => ({ ...r, origin }))
}

/** Feed rows and manual rows as one list with one row per event; the feed's record wins. */
export function mergeExternal(feed: ExternalRow[], manual: ExternalRow[], notSame: ReadonlySet<string> = new Set()): ExternalRow[] {
  const kept = dedupeEvents([...tag(feed, 'feed'), ...tag(manual, 'manual')], notSame)
  return kept.map((r) => { const row: Record<string, unknown> = { ...r }; delete row.origin; return row as ExternalRow })
}

/** The groups that stand for more than one record, for the admin view. */
export function mergedGroups(feed: ExternalRow[], manual: ExternalRow[], notSame: ReadonlySet<string> = new Set()): DedupeGroup<Tagged>[] {
  return groupEvents([...tag(feed, 'feed'), ...tag(manual, 'manual')], notSame).filter((g) => g.merged.length > 0)
}

export { pairKey }
