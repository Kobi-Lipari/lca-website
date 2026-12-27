// src/areas/events/scholastic.ts
//
// One definition of "scholastic" for the whole site. Previously forked:
// ScholasticPage matched section names on the LCA feed while TournamentsPage
// matched tournament names on the clearinghouse feed — same word, different
// result sets. A tournament is scholastic if ANY signal fires: its name, a
// section, or who it is open to (eligibility). Each page
// keeps its own data source (ScholasticPage is LCA-only by decision).

import type { ApiTournamentSection } from '@/lib/api'

const NAME_KEYWORDS = ['scholastic', 'youth', 'junior', 'kids', 'school']
const SECTION_KEYWORDS = ['k-12', 'k-8', 'k-5', 'scholastic', 'youth']
// Who an event is open to, in the organizer's words. "Open to all" and "All ages" name none of these.
const ELIGIBILITY_WORDS = /\b(scholastic|youth|juniors?|k-?\d{1,2}|grades?)\b/i

export function isScholasticTournament(
  name: string,
  sections?: Array<Pick<ApiTournamentSection, 'name'>> | null,
  eligibility?: string | null,
): boolean {
  if (ELIGIBILITY_WORDS.test(eligibility ?? '')) return true
  const n = name.toLowerCase()
  if (NAME_KEYWORDS.some((kw) => n.includes(kw))) return true
  if (!sections || sections.length === 0) return false
  return sections.some((s) => {
    const sn = s.name.toLowerCase()
    return SECTION_KEYWORDS.some((kw) => sn.includes(kw))
  })
}