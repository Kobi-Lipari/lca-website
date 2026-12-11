// src/components/tournaments/OutOfRowFilters.tsx
//
// The filters the Tournaments page's row of dropdowns has no control for: a town, a region and partner events only,
// which the homepage's chips open it with. Each is named on the row as a button that takes just that filter off, so
// a filter in force is never hidden (the page's "Clear all" shows only from two filters).
import { X } from 'lucide-react'
import { activeFilters, type FilterKey, type TournamentQuery } from '@/areas/events/tournamentFilters'

const OUT_OF_ROW: readonly FilterKey[] = ['city', 'region', 'partnerOnly']

export function OutOfRowFilters({ query, onRemove }: { query: TournamentQuery; onRemove: (key: FilterKey) => void }) {
  const named = activeFilters(query).filter((f) => OUT_OF_ROW.includes(f.key))
  return (
    <>
      {named.map((f) => (
        <button
          key={f.key}
          type="button"
          aria-label={f.removeLabel}
          onClick={() => onRemove(f.key)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/40 px-3 text-xs font-medium text-white transition-colors hover:underline"
        >
          {f.label}
          <X aria-hidden="true" className="size-3" />
        </button>
      ))}
    </>
  )
}
