// functions/utils/events/manualSlug.ts
//
// The address part of a hand-entered tournament's partner page,
// /tournaments/p/:slug: its title and start date, made unique against every
// manual event and every slug or id the clearinghouse holds (both are read by
// the same page address), and kept for good: an edit never changes it.
import { slugFor } from '../../../domain/clubs/slug'

/** The base slug of a title and a start date: "bayou-spring-open-2027-03-06". */
export function manualSlugBase(name: string, startDate: string): string {
  const title = slugFor(name).slice(0, 40).replace(/-+$/, '')
  return `${title}-${startDate}`
}

/** The base, or the base with -2, -3 and so on, the first that `taken` does not hold. */
export function uniqueManualSlug(base: string, taken: Iterable<string>): string {
  const held = new Set(taken)
  if (!held.has(base)) return base
  for (let n = 2; ; n++) if (!held.has(`${base}-${n}`)) return `${base}-${n}`
}

/** A free slug for a new manual event, read against both tables. */
export async function freeManualSlug(db: D1Database, name: string, startDate: string): Promise<string> {
  const base = manualSlugBase(name, startDate)
  const { results } = await db.prepare(
    `SELECT slug AS taken FROM manual_events WHERE slug LIKE ?1
     UNION SELECT slug FROM clearinghouse WHERE slug LIKE ?1
     UNION SELECT id FROM clearinghouse WHERE id LIKE ?1`,
  ).bind(`${base}%`).all<{ taken: string | null }>()
  return uniqueManualSlug(base, (results ?? []).map((r) => r.taken).filter((t): t is string => !!t))
}
