// src/areas/events/components/CategoryChips.tsx
//
// The News page's category chips: All, then Results · Announcements · Clubs ·
// Scholastic · Board, each with how many stories it would show. One is on at a
// time and the choice lives in the address, so the page's own state is only the
// handler. Each chip is a FilterChip, 48 pixels high (`large` and `h-12`), so each button is 44 or more in dark mode as well, which says it is on with a check mark and
// `aria-pressed`, not by colour alone.
import { CATEGORY_LABELS, NEWS_CATEGORIES, type NewsCategory } from '@domain/news/categories'
import { FilterChip } from '@/components/ui/filter-chip'

/** 48 pixels, so the button inside is 44 or more in dark mode too, where the chip's border is 2 pixels (the large chip's 46 leaves 42). */
const CHIP = 'h-12'

export function CategoryChips({ value, counts, total, onChange }: {
  value: NewsCategory | null
  counts: Record<NewsCategory, number>
  /** How many stories "All" would show. */
  total: number
  onChange: (next: NewsCategory | null) => void
}) {
  return (
    <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
      <FilterChip large className={CHIP} label="All" count={total} pressed={value === null} onPressedChange={() => onChange(null)} />
      {NEWS_CATEGORIES.map((c) => (
        <FilterChip large className={CHIP} key={c} label={CATEGORY_LABELS[c]} count={counts[c]} pressed={value === c} onPressedChange={(on) => onChange(on ? c : null)} />
      ))}
    </div>
  )
}
