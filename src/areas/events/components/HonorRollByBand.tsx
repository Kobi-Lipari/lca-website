// src/areas/events/components/HonorRollByBand.tsx
//
// The latest State Scholastic champions by grade band: names in plain text,
// one chip per band to filter the list. A band's hue only ever marks the band
// beside its words.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FilterChip } from '@/components/ui/filter-chip'
import { bandOf, GRADE_BANDS } from '@/areas/events/scholasticGuide'
import type { ApiChampion } from '@/areas/events/api'

export function HonorRollByBand({ champions, allYearsTo }: { champions: readonly ApiChampion[]; allYearsTo: string }) {
  const scholastic = champions.filter((c) => c.kind === 'scholastic')
  const latest = scholastic.reduce((y, c) => Math.max(y, c.year), 0)
  const rows = scholastic.filter((c) => c.year === latest)
  const [pick, setPick] = useState<string | null>(null)
  const present = GRADE_BANDS.filter((b) => rows.some((r) => bandOf(r.title)?.id === b.id))
  const shown = pick ? rows.filter((r) => bandOf(r.title)?.id === pick) : rows

  if (rows.length === 0) {
    return <p className="rounded-2xl border border-hairline bg-surface p-5 text-base text-ink-muted">The honor roll is being updated.</p>
  }
  return (
    <div>
      <p className="mb-3 text-base text-ink-muted">State Scholastic champions, {latest}.</p>
      {present.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Grade band">
          <FilterChip label="All grades" pressed={pick === null} onPressedChange={() => setPick(null)} />
          {present.map((b) => (
            <FilterChip key={b.id} label={b.label} pressed={pick === b.id} onPressedChange={(on) => setPick(on ? b.id : null)} />
          ))}
        </div>
      )}
      <ul className="divide-y divide-hairline rounded-2xl border border-hairline bg-surface">
        {shown.map((c) => {
          const band = bandOf(c.title)
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              {band && (
                <span className="inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-bold text-ink" style={{ background: `var(--${band.hue}-tile)` }}>
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: `var(--${band.hue})` }} />
                  {band.label}
                </span>
              )}
              <span className="text-base text-ink">{c.title}</span>
              <span className="text-base font-semibold text-ink">{c.champion}</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3">
        <Link to={allYearsTo} className="font-semibold text-ink underline underline-offset-2">Show all years</Link>
      </p>
    </div>
  )
}
