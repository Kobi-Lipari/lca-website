// src/areas/governance/components/YearByYear.tsx
//
// The records year by year, newest first: each year with a link to each of
// its records, and a plain line for a run of years that has none.
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ApiGovernanceDocument } from '@/areas/governance/api'
import { KIND_NAME } from '@/areas/governance/recordKinds'
import { formatDate } from '@/lib/format'
import { recordKind, recordPath, yearRows } from '@domain/governance/records'

type Doc = ApiGovernanceDocument

const ROW = 'grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-3 border-t border-border py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)]'

export function YearByYear({ docs, current }: { docs: readonly Doc[]; current: Doc | null }) {
  return (
    <ul className="border-b border-border">
      {yearRows(docs).map((row) =>
        row.type === 'gap' ? (
          <li key={`${row.from}-${row.to}`} data-slot="records-gap" className="flex flex-wrap items-baseline gap-x-4 border-t border-border py-4">
            <span className="text-base font-semibold text-ink tabular-nums">{row.from === row.to ? row.from : `${row.from} to ${row.to}`}</span>
            <span className="text-sm text-muted-foreground">Not posted here</span>
          </li>
        ) : (
          <li key={row.year ?? 'undated'} className={ROW}>
            <h3 id={row.year === null ? undefined : `y${row.year}`} tabIndex={-1} className="scroll-mt-24 text-[27px] leading-[3rem] font-bold text-ink outline-none">{row.year ?? 'No year'}</h3>
            <ul className="divide-border max-lg:divide-y lg:grid lg:grid-cols-3 lg:gap-x-5">
              {row.docs.map((doc) => {
                const kind = recordKind(doc)!
                // Two of a kind in one year are told apart by their own titles.
                const alone = row.docs.filter((d) => recordKind(d) === kind).length === 1
                return (
                  <li key={doc.id}>
                    <Link to={recordPath(doc, current)} className="flex min-h-12 items-center justify-between gap-2 py-1 text-base font-medium text-ink hover:underline">
                      <span className="min-w-0">
                        {alone ? <>{KIND_NAME[kind]}<span className="sr-only">{row.year === null ? `: ${doc.title}` : ` ${row.year}`}</span></> : doc.title}
                        {!alone && doc.doc_date && <span className="block text-sm font-normal text-muted-foreground">{formatDate(doc.doc_date, { year: true })}</span>}
                      </span>
                      <ChevronRight aria-hidden="true" className="size-5 flex-none text-gold-ink" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </li>
        ),
      )}
    </ul>
  )
}
