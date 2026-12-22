// src/areas/events/components/SourceFilter.tsx
//
// The From switch of Latest: All · Facebook · LCA, with counts. One is always
// on; the choice lives in the address.
import { NEWS_SOURCES, SOURCE_LABELS, type NewsSourceFilter } from '@domain/news/categories'
import { FilterChip } from '@/components/ui/filter-chip'

/** 48 pixels, so the button inside is 44 or more in dark mode too, where the chip's border is 2 pixels (the large chip's 46 leaves 42). */
const CHIP = 'h-12'

export function SourceFilter({ value, counts, onChange }: {
  value: NewsSourceFilter
  counts: Record<NewsSourceFilter, number>
  onChange: (next: NewsSourceFilter) => void
}) {
  return (
    <div role="group" aria-label="From" className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium text-ink-muted" aria-hidden="true">From</span>
      {NEWS_SOURCES.map((s) => (
        <FilterChip large className={CHIP} key={s} label={SOURCE_LABELS[s]} count={counts[s]} pressed={value === s} onPressedChange={() => onChange(s)} />
      ))}
    </div>
  )
}
