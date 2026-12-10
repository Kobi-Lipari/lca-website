// src/areas/live/components/SectionChips.tsx
//
// The section chips with their player counts. "All sections" shows every
// section at once.
import { FilterChip } from '@/components/ui/filter-chip'

export interface SectionChip { name: string; count: number }

export function SectionChips({ sections, current, onChange }: { sections: SectionChip[]; current: string | null; onChange: (section: string | null) => void }) {
  if (sections.length < 2) return null
  const total = sections.reduce((n, s) => n + s.count, 0)
  return (
    <div role="group" aria-label="Sections" className="flex flex-wrap gap-2 print:hidden">
      <FilterChip label="All sections" count={total} pressed={current === null} onPressedChange={() => onChange(null)} className="h-11 text-sm" />
      {sections.map((s) => (
        <FilterChip key={s.name} label={s.name} count={s.count} pressed={current === s.name} onPressedChange={() => onChange(s.name)} className="h-11 text-sm" />
      ))}
    </div>
  )
}
