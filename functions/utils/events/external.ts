// functions/utils/events/external.ts
//
// The one read of the external (not LCA) tournaments for every listing and
// the API: the feed's `clearinghouse` rows and the manually added ones
// (manual_events), merged into one card per event by domain/events/dedupe.ts.
// The manual rows are read only while `manualOn` is true and their table
// exists, so with the switch off, or before migration 0102, the answer is
// exactly the feed's.
import { dedupeEvents, groupEvents, pairKey, possibleDuplicates, type DedupeEvent, type DedupeGroup } from '../../../domain/events/dedupe'
import { centralDay } from '../../../domain/events/discovery'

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

/** The columns of a manual row the merge reads; the public answer never carries the last four (see PRIVATE_KEYS). */
const MANUAL_COLUMNS = `id, name, start_date, end_date, organizer, city, state, venue, rating_system,
        eligibility, contact, link, slug, created_by, created_at, reviewed_at, reviewed_by`

/** Keys the merge reads and no public answer carries. */
const PRIVATE_KEYS = ['origin', 'created_by', 'created_at', 'reviewed_at', 'reviewed_by'] as const

export interface ManualReadOptions {
  state?: string | null
  upcoming?: boolean
  /** Louisiana's calendar day, YYYY-MM-DD, that `upcoming` keeps events to: those whose last day is this day or later. Today in Central time when not given. */
  today?: string
  /** Every row, reviewed or not: for the admin's views alone. The public read leaves this off and gets approved rows only. */
  includeUnreviewed?: boolean
  /** The home read: at most this many Louisiana rows and this many elsewhere, each by date, as the feed's home read gives. */
  homeRows?: number
}

/** The manual rows shaped like the feed's, with the `manual` flag, or none when the table is not there yet. */
export async function readManualRows(db: D1Database, filters: ManualReadOptions = {}): Promise<ExternalRow[]> {
  const where: string[] = []
  const binds: string[] = []
  if (!filters.includeUnreviewed) where.push('reviewed_at IS NOT NULL')
  if (filters.state && filters.state !== 'all') { where.push('state = ?'); binds.push(filters.state) }
  if (filters.upcoming) { where.push("COALESCE(NULLIF(end_date, ''), start_date) >= ?"); binds.push(filters.today ?? centralDay(Date.now())) }
  const tail = 'ORDER BY start_date ASC, id ASC'
  const base = (extra: string[], limit: string) => {
    const all = [...where, ...extra]
    return `SELECT ${MANUAL_COLUMNS} FROM manual_events ${all.length ? `WHERE ${all.join(' AND ')}` : ''} ${tail} ${limit}`
  }
  try {
    let rows: Record<string, unknown>[]
    if (filters.homeRows) {
      const n = Math.max(1, Math.floor(filters.homeRows))
      const stmts = [base(["state = 'LA'"], `LIMIT ${n}`), base(["state IS NOT 'LA'"], `LIMIT ${n}`)]
        .map((q) => (binds.length ? db.prepare(q).bind(...binds) : db.prepare(q)))
      const answers = await db.batch<Record<string, unknown>>(stmts)
      rows = answers.flatMap((r) => r.results ?? [])
    } else {
      const stmt = db.prepare(base([], ''))
      rows = (await (binds.length ? stmt.bind(...binds) : stmt).all<Record<string, unknown>>()).results ?? []
    }
    return rows.map((r) => ({ ...r, id: String(r.id), name: String(r.name), start_date: String(r.start_date), is_lca: 0, source: 'clearinghouse', manual: true, sections: [] }))
  } catch {
    return []
  }
}

/** One approved hand-entered tournament by its slug (or id), as the partner page reads it; null when there is none or it is not approved. The caller reads the switch. */
export async function readManualListing(db: D1Database, slug: string): Promise<Record<string, string | null> | null> {
  try {
    return await db.prepare(
      `SELECT id, COALESCE(slug, id) AS slug, name, start_date, end_date, organizer, city, state, venue, rating_system,
              eligibility, contact, link
         FROM manual_events WHERE (slug = ? OR id = ?) AND reviewed_at IS NOT NULL`,
    ).bind(slug, slug).first<Record<string, string | null>>()
  } catch {
    return null
  }
}

type Tagged = ExternalRow & { origin: ExternalOrigin }

function tag(rows: ExternalRow[], origin: ExternalOrigin): Tagged[] {
  return rows.map((r) => ({ ...r, origin }))
}

function publicShape(r: Tagged): ExternalRow {
  const row: Record<string, unknown> = { ...r }
  for (const k of PRIVATE_KEYS) delete row[k]
  return row as ExternalRow
}

/** Feed rows and manual rows as one list with one row per event; the feed's record wins. No private key is in the answer. */
export function mergeExternal(feed: ExternalRow[], manual: ExternalRow[], notSame: ReadonlySet<string> = new Set()): ExternalRow[] {
  return dedupeEvents([...tag(feed, 'feed'), ...tag(manual, 'manual')] as never as (Tagged & DedupeEvent)[], notSame).map(publicShape)
}

/** The groups that stand for more than one record, for the admin view. */
export function mergedGroups(feed: ExternalRow[], manual: ExternalRow[], notSame: ReadonlySet<string> = new Set()): DedupeGroup<Tagged & DedupeEvent>[] {
  return groupEvents([...tag(feed, 'feed'), ...tag(manual, 'manual')] as never as (Tagged & DedupeEvent)[], notSame).filter((g) => g.merged.length > 0)
}

/** Pairs with the same title and time that the merge keeps apart, for the admin to look at. */
export function possiblePairs(feed: ExternalRow[], manual: ExternalRow[], notSame: ReadonlySet<string> = new Set()): [Tagged & DedupeEvent, Tagged & DedupeEvent][] {
  return possibleDuplicates([...tag(feed, 'feed'), ...tag(manual, 'manual')] as never as (Tagged & DedupeEvent)[], notSame)
}

export { pairKey }
