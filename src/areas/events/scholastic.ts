// src/areas/events/scholastic.ts
//
// One definition of "scholastic" for the whole site. Previously forked:
// ScholasticPage matched section names on the LCA feed while TournamentsPage
// matched tournament names on the clearinghouse feed — same word, different
// result sets. A tournament is scholastic if ANY signal fires: its name, a
// section, or who it is open to (eligibility). Each page
// keeps its own data source (ScholasticPage is LCA-only by decision).

import { saysScholastic } from '@domain/events/scholastic'
import type { ApiTournamentSection } from '@/lib/api'

// Who an event is open to, in the organizer's words. "Open to all" and "All ages" name none of these.
const ELIGIBILITY_WORDS = /\b(scholastic|youth|juniors?|k-?\d{1,2}|grades?)\b/i

export function isScholasticTournament(
  name: string,
  sections?: Array<Pick<ApiTournamentSection, 'name'>> | null,
  eligibility?: string | null,
): boolean {
  if (ELIGIBILITY_WORDS.test(eligibility ?? '')) return true
  return saysScholastic(name, sections)
}
