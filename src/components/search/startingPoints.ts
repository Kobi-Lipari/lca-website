// src/components/search/startingPoints.ts
//
// The five places most visitors are looking for, as /search offers them under
// its box and again when a search finds nothing. The addresses are the
// navigation model's own (src/lib/nav.ts), so a page that moves moves here
// with it.
import { navEntry, type NavId } from '@/lib/nav'

export interface StartingPoint {
  readonly id: NavId
  readonly label: string
  readonly href: string
}

const POINTS: readonly { id: NavId; label: string }[] = [
  { id: 'thisWeekend', label: 'This weekend' },
  { id: 'scholastic', label: 'Scholastic tournaments' },
  { id: 'clubs', label: 'Find a club' },
  { id: 'membership', label: 'Join or renew' },
  { id: 'contact', label: 'Contact' },
]

/** The five, in the order they are shown. */
export function startingPoints(): readonly StartingPoint[] {
  return POINTS.map(({ id, label }) => ({ id, label, href: navEntry(id).href ?? '/' }))
}
