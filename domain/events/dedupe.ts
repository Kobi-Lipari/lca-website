// domain/events/dedupe.ts
//
// One card per external tournament. The feed and the manually added list can
// carry the same event; at read time two external events are the same when
// their normalized titles match, their start dates are within 90 days, and
// the records may stand for one another:
//   - feed with feed: never (the feed is one source of truth per event);
//   - feed with manual: the states match and, where both name a city, the
//     normalized cities match;
//   - manual with manual: made by the same person (two people's entries both
//     show, and the admin view lists them as possible duplicates).
// Pure code: every listing and the API read this one rule. An LCA event is
// never merged and never hidden.

/** Two events this many days apart or fewer can be the same event. */
export const MERGE_WINDOW_DAYS = 90

/** Words dropped from a title before it is compared. */
const FILLER = new Set(['annual', 'the', 'a', 'an', 'of', 'and'])

/** A four digit year from 1900 to 2099, and a two digit "'26". */
const YEAR_WORD = /^(?:19|20)\d{2}$/
const SHORT_YEAR = /^'\d{2}$/

/** The title as compared: lower case, no punctuation, one space, no year words, no filler. */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}'\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !YEAR_WORD.test(w) && !SHORT_YEAR.test(w) && !FILLER.has(w))
    .join(' ')
}

export type EventOrigin = 'lca' | 'feed' | 'manual'

export interface DedupeEvent {
  id: string
  name: string
  start_date: string
  origin: EventOrigin
  city?: string | null
  state?: string | null
  /** Manual records: who made it, and when (stored time). */
  created_by?: string | null
  created_at?: string | null
}

export interface DedupeGroup<T extends DedupeEvent> {
  /** The record shown. */
  kept: T
  /** The records it stands for, in the order read. */
  merged: T[]
}

/** Whole days between two YYYY-MM-DD dates; NaN when either cannot be read. */
export function daysBetween(a: string, b: string): number {
  const da = Date.parse(`${a.slice(0, 10)}T00:00:00Z`)
  const db = Date.parse(`${b.slice(0, 10)}T00:00:00Z`)
  return Math.abs(da - db) / 86_400_000
}

/** The key an override is stored under: the two ids in sorted order. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

/** A city or state as compared: lower case, no punctuation, one space. */
export function normalizePlace(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim()
}

const RANK: Record<EventOrigin, number> = { lca: 0, feed: 1, manual: 2 }

/** True when the two records have the same title and fall within the window, whoever made them. */
function sameTitleAndTime(a: DedupeEvent, b: DedupeEvent): boolean {
  if (a.origin === 'lca' || b.origin === 'lca') return false
  const t = normalizeTitle(a.name)
  return t !== '' && t === normalizeTitle(b.name) && daysBetween(a.start_date, b.start_date) <= MERGE_WINDOW_DAYS
}

/** True when two records of the same title and time may stand for one another, by the rules above. */
export function mayMerge(a: DedupeEvent, b: DedupeEvent): boolean {
  if (!sameTitleAndTime(a, b)) return false
  if (a.origin === 'feed' && b.origin === 'feed') return false
  if (a.origin === 'manual' && b.origin === 'manual') return !!a.created_by && a.created_by === b.created_by
  const sa = normalizePlace(a.state)
  const sb = normalizePlace(b.state)
  if (!sa || sa !== sb) return false
  const ca = normalizePlace(a.city)
  const cb = normalizePlace(b.city)
  return !ca || !cb || ca === cb
}

/** Which of two records is shown: the feed's over a manual one; among manual ones the earlier created_at; then the earlier read. */
function better<T extends DedupeEvent>(a: T, b: T): T {
  if (RANK[a.origin] !== RANK[b.origin]) return RANK[a.origin] < RANK[b.origin] ? a : b
  if (a.origin === 'manual' && a.created_at && b.created_at && a.created_at !== b.created_at) return a.created_at < b.created_at ? a : b
  return a
}

/**
 * Groups the external events. `notSame` holds pairKey values an admin said
 * are different events. The answer follows the order of `events` (the first
 * record of each group). A group needs every member to be allowed to merge
 * with every other (no chaining). Events of origin 'lca' are always alone.
 */
export function groupEvents<T extends DedupeEvent>(events: T[], notSame: ReadonlySet<string> = new Set()): DedupeGroup<T>[] {
  const groups: T[][] = []
  for (const e of events) {
    const home = e.origin === 'lca' ? undefined
      : groups.find((g) => g.every((m) => mayMerge(m, e) && !notSame.has(pairKey(m.id, e.id))))
    if (home) home.push(e)
    else groups.push([e])
  }
  return groups.map((g) => {
    const kept = g.reduce((best, m) => better(best, m))
    return { kept, merged: g.filter((m) => m !== kept) }
  })
}

/** One card per group, in the order of the first record of each. */
export function dedupeEvents<T extends DedupeEvent>(events: T[], notSame: ReadonlySet<string> = new Set()): T[] {
  return groupEvents(events, notSame).map((g) => g.kept)
}

/**
 * Pairs the merge does NOT join but an admin may want to look at: the same
 * title within the window where at least one is a manual entry and they are
 * not one group (two people's manual entries, or a feed and a manual one in
 * another place). Pairs an admin has answered "not the same" are left out.
 */
export function possibleDuplicates<T extends DedupeEvent>(events: T[], notSame: ReadonlySet<string> = new Set()): [T, T][] {
  const where = new Map<string, DedupeGroup<T>>()
  for (const g of groupEvents(events, notSame)) for (const m of [g.kept, ...g.merged]) where.set(m.id, g)
  const out: [T, T][] = []
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      const a = events[i]
      const b = events[j]
      if (a.origin !== 'manual' && b.origin !== 'manual') continue
      if (!sameTitleAndTime(a, b) || notSame.has(pairKey(a.id, b.id))) continue
      if (where.get(a.id) === where.get(b.id)) continue
      out.push([a, b])
    }
  }
  return out
}
