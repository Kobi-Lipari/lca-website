// src/areas/live/components/ColumnChooser.tsx
//
// The phone's column chooser for the standings table: Rounds, Tiebreaks and
// Prizes switch on and off; Place, Player, Pts and W-D-L always show. Each
// choice is a toggle chip with its state in words and a check mark.
import { FilterChip } from '@/components/ui/filter-chip'
import { cn } from '@/lib/utils'
import type { ColumnChoice } from '../standingsModel'

const NAMES: ReadonlyArray<readonly [keyof ColumnChoice, string]> = [
  ['rounds', 'Rounds'],
  ['tiebreaks', 'Tiebreaks'],
  ['prizes', 'Prizes'],
]

export function ColumnChooser({ value, onChange, hidePrizes = false, className }: {
  value: ColumnChoice
  onChange: (next: ColumnChoice) => void
  /** Leaves the Prizes choice out when the event shows no prizes. */
  hidePrizes?: boolean
  className?: string
}) {
  return (
    <div role="group" aria-label="Columns to show" className={cn('flex flex-wrap items-center gap-2 print:hidden', className)}>
      <span className="text-sm text-muted-foreground">Columns</span>
      {NAMES.filter(([key]) => !(hidePrizes && key === 'prizes')).map(([key, label]) => (
        <FilterChip
          key={key}
          label={label}
          pressed={value[key]}
          onPressedChange={(on) => onChange({ ...value, [key]: on })}
          className="h-11"
        />
      ))}
    </div>
  )
}
