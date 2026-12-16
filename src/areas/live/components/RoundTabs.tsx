// src/areas/live/components/RoundTabs.tsx
//
// The round tabs of the live pages. Each is a button that says whether its
// round is the one shown (aria-pressed, with every switch off too). Under the
// new look a tab takes FilterChip's selected style and a check mark in place
// of a navy fill, so the choice shows by more than colour.
import { FilterChip } from '@/components/ui/filter-chip'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

export function RoundTabs({ rounds, current, onChange, label = 'Round' }: { rounds: number[]; current: number | null; onChange: (round: number) => void; label?: string }) {
  return (
    <div role="group" aria-label={`${label}s`} className="flex flex-wrap gap-2 print:hidden">
      {rounds.map((r) => {
        const on = r === current
        if (FEATURES.newLook) {
          return <FilterChip key={r} label={`${label} ${r}`} pressed={on} onPressedChange={() => onChange(r)} className="h-11 text-sm" />
        }
        return (
          <button
            key={r}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(r)}
            className={cn('min-h-11 rounded-md border px-3 text-sm font-medium', on ? 'border-brand-navy bg-brand-navy text-white underline decoration-2 underline-offset-4' : 'border-border text-foreground')}
          >
            {label} {r}
          </button>
        )
      })}
    </div>
  )
}
