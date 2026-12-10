// domain/events/dedupe.ts
//
// One card per external tournament. The feed and the manually added list can
// carry the same event; at read time two external events are the same when
// their normalized titles match and their start dates are within 90 days.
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

const RANK: Record<EventOrigin, number> = { lca: 0, feed: 1, manual: 2 }

/**
 * Groups the external events. `notSame` holds pairKey values an admin said
 * are different events. Order of the answer follows the order of `events`
 * (the first record of each group). Within a group the feed record is kept,
 * else the manual one; ties go to the earlier record read, so the answer is
 * stable. Events of origin 'lca' are always their own group.
 */
export function groupEvents<T extends DedupeEvent>(events: T[], notSame: ReadonlySet<string> = new Set()): DedupeGroup<T>[] {
  const groups: { members: T[]; title: string }[] = []
  for (const e of events) {
    const title = e.origin === 'lca' ? '' : normalizeTitle(e.name)
    let home: { members: T[]; title: string } | undefined
    if (title) {
      home = groups.find((g) => g.title === title
        && g.members.every((m) => daysBetween(m.start_date, e.start_date) <= MERGE_WINDOW_DAYS
          && !notSame.has(pairKey(m.id, e.id))))
    }
    if (home) home.members.push(e)
    else groups.push({ members: [e], title })
  }
  return groups.map((g) => {
    let kept = g.members[0]
    for (const m of g.members) if (RANK[m.origin] < RANK[kept.origin]) kept = m
    return { kept, merged: g.members.filter((m) => m !== kept) }
  })
}

/** One card per group, in the order of the first record of each. */
export function dedupeEvents<T extends DedupeEvent>(events: T[], notSame: ReadonlySet<string> = new Set()): T[] {
  return groupEvents(events, notSame).map((g) => g.kept)
}
