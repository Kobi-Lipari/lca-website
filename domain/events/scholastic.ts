// domain/events/scholastic.ts
//
// Whether an event's name or a section says it is scholastic: the words the
// site lists a scholastic event by (src/areas/events/scholastic.ts), and the
// words an event the Scholastic Director creates must carry
// (functions/api/admin/tournaments.ts).

const NAME_KEYWORDS = ['scholastic', 'youth', 'junior', 'kids', 'school']
const SECTION_KEYWORDS = ['k-12', 'k-8', 'k-5', 'scholastic', 'youth']

export function saysScholastic(name: string, sections?: ReadonlyArray<{ name: string }> | null): boolean {
  const n = name.toLowerCase()
  if (NAME_KEYWORDS.some((kw) => n.includes(kw))) return true
  return (sections ?? []).some((s) => {
    const sn = s.name.toLowerCase()
    return SECTION_KEYWORDS.some((kw) => sn.includes(kw))
  })
}
