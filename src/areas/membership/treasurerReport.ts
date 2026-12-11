// src/areas/membership/treasurerReport.ts
//
// Which treasurer's report the Membership and Give pages link to.
import type { ApiGovernanceDocument } from '@/areas/governance/api'

/** The newest treasurer's report, by year then date. */
export function newestTreasurerReport(docs: readonly ApiGovernanceDocument[]): ApiGovernanceDocument | null {
  const reports = docs.filter((d) => d.category === 'treasurer')
  if (reports.length === 0) return null
  return [...reports].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || (b.doc_date ?? '').localeCompare(a.doc_date ?? ''))[0]
}
