// src/areas/governance/components/RecordsList.tsx
//
// The About tab's list of records (WS14): each kind of record the board
// keeps, with its newest entry's title, its status in words and "Last
// updated", and a link to the tab that holds it.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getGovernanceDocuments, type ApiGovernanceDocument } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { recordsHome } from '@/lib/recordLinks'
import { latestStamp, lastUpdatedWords } from '@/areas/governance/lastUpdated'

const MINUTES_HOME = recordsHome().path

const RECORDS: ReadonlyArray<{ category: ApiGovernanceDocument['category']; label: string; to: string }> = [
  { category: 'bylaws', label: 'Bylaws', to: '/about/bylaws' },
  { category: 'rules', label: 'Rules and policies', to: '/about/bylaws#rules' },
  { category: 'minutes', label: 'Meeting minutes', to: FEATURES.recordsPage ? `${MINUTES_HOME}#minutes` : MINUTES_HOME },
  { category: 'treasurer', label: "Treasurer's reports", to: `${MINUTES_HOME}#treasurer` },
]

export function RecordsList() {
  const [lists, setLists] = useState<Partial<Record<ApiGovernanceDocument['category'], ApiGovernanceDocument[]>> | null>(null)
  useEffect(() => {
    let live = true
    Promise.all(RECORDS.map((r) => getGovernanceDocuments(r.category).catch(() => [] as ApiGovernanceDocument[]))).then((all) => {
      if (live) setLists(Object.fromEntries(RECORDS.map((r, i) => [r.category, all[i]])))
    })
    return () => { live = false }
  }, [])
  return (
    <section aria-labelledby="records-title">
      <h2 id="records-title" className="mb-3 text-xl font-bold text-ink">Our records</h2>
      <ul className="min-h-[12rem] divide-y rounded-xl border bg-card">
        {RECORDS.map((r) => {
          const docs = lists?.[r.category]
          const stamp = docs ? latestStamp(docs.map((d) => d.created_at)) : null
          // The Bylaws page always holds the tournament rules, posted rules document or not.
          const builtIn = r.category === 'rules' && docs?.length === 0
          return (
            <li key={r.category} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
              <Link to={builtIn ? '/about/bylaws#tournament-rules' : r.to} className="min-h-11 py-2 text-sm font-medium text-ink underline underline-offset-2">{r.label}</Link>
              <span className="text-xs text-muted-foreground">
                {!docs ? 'Loading…' : docs.length === 0 ? (builtIn ? 'Tournament rules are on the Bylaws page' : 'Not published yet') : `${docs.length} published. ${lastUpdatedWords(stamp)}`}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
