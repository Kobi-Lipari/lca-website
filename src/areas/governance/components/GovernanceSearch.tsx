// src/areas/governance/components/GovernanceSearch.tsx
//
// One search over the minutes, the bylaws and the tournament rules (WS14):
// the matching sentence of each document with the word marked, a line saying
// how many matched in each kind, and year chips with counts. It replaces
// today's list of minutes while a search or a year is on; with neither, the
// page's lists show as they were.
import { useEffect, useState } from 'react'
import { FilterChip } from '@/components/ui/filter-chip'
import { Input } from '@/components/ui/input'
import { getGovernanceDocuments, type ApiGovernanceDocument } from '@/lib/api'
import { lastUpdatedWords } from '@/areas/governance/lastUpdated'
import { FEATURES } from '@/lib/features'
import { KIND_WORDS, countWords, markParts, queryWords, searchDocuments, yearCounts } from '@/areas/governance/search'

const CATEGORIES = ['minutes', 'bylaws', 'rules'] as const

/** Draws what a search found; `onActive` is told whether a search or a year is on, so the page can hide its lists. */
export function GovernanceSearch({ onActive }: { onActive?: (active: boolean) => void }) {
  const [docs, setDocs] = useState<ApiGovernanceDocument[] | null>(null)
  const [query, setQuery] = useState('')
  const [year, setYear] = useState<number | null>(null)

  useEffect(() => {
    let live = true
    Promise.all(CATEGORIES.map((c) => getGovernanceDocuments(c).catch(() => [] as ApiGovernanceDocument[]))).then((lists) => {
      if (live) setDocs(lists.flat())
    })
    return () => { live = false }
  }, [])

  const active = query.trim() !== '' || year !== null
  useEffect(() => { onActive?.(active) }, [active, onActive])

  const all = docs ?? []
  const years = yearCounts(all, query)
  const found = searchDocuments(all, query, year)
  const words = queryWords(query)

  return (
    <section aria-labelledby="gov-search-title" className="mb-8 min-h-[7rem]">
      <h2 id="gov-search-title" className="mb-2 text-base font-bold text-ink">Search the records</h2>
      <label htmlFor="gov-search" className="sr-only">Search minutes, bylaws and rules</label>
      <Input
        id="gov-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search minutes, bylaws and rules"
        autoComplete="off"
      />
      {years.length > 0 && (
        <div role="group" aria-label="Year" className="mt-3 flex flex-wrap gap-2">
          {years.map(({ year: y, count }) => (
            <FilterChip key={y} large className={FEATURES.governanceTidy ? 'min-h-11 [&_button]:min-h-11' : undefined} label={String(y)} count={count} pressed={year === y} onPressedChange={(on) => setYear(on ? y : null)} />
          ))}
        </div>
      )}
      {active && (
        <>
          <p role="status" className="mt-3 text-sm text-muted-foreground">{docs === null ? 'Searching…' : countWords(found.counts)}</p>
          <ul className="mt-2 space-y-3">
            {found.rows.map((row) => (
              <li key={row.id} className="rounded-xl border bg-card p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{KIND_WORDS[row.kind]}</p>
                <h3 className="font-semibold text-ink">{row.title}</h3>
                <p className="mt-1 text-sm text-foreground">
                  {markParts(row.sentence, words).map((part, i) => (part.hit ? <mark key={i} className="font-semibold underline">{part.text}</mark> : <span key={i}>{part.text}</span>))}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{lastUpdatedWords(row.stamp)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
