// src/areas/events/components/discovery/ViewSwitcher.tsx
//
// The page band's two choices (WS04): Upcoming · Results at the left and the
// List · Calendar · Map · Table switcher in the centre. Each is a group of
// toggles that shows which of the set is picked by FilterChip's picked look (a
// tint, a gold-ink line and a check mark, which reads in dark mode where a
// navy fill does not) and by aria-pressed. The other views do not apply to
// past results, so the page leaves the switcher out on the Results tab.
import { FilterChip } from '@/components/ui/filter-chip'
import { VIEW_VALUES, type EventsQuery, type View } from '@domain/events/discovery'

const VIEW_WORDS: Record<View, string> = { list: 'List', calendar: 'Calendar', map: 'Map', table: 'Table' }

export function TabSwitcher({ tab, onChange, upcomingCount }: { tab: EventsQuery['tab']; onChange: (tab: EventsQuery['tab']) => void; upcomingCount: number | null }) {
  return (
    <div role="group" aria-label="Which tournaments" className="flex items-center gap-2">
      <FilterChip large label="Upcoming" count={tab === 'upcoming' ? upcomingCount ?? undefined : undefined} pressed={tab === 'upcoming'} onPressedChange={() => onChange('upcoming')} />
      <FilterChip large label="Results" pressed={tab === 'results'} onPressedChange={() => onChange('results')} />
    </div>
  )
}

export function ViewSwitcher({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div role="group" aria-label="Display" className="flex items-center gap-2">
      {VIEW_VALUES.map((value) => (
        <FilterChip large key={value} label={VIEW_WORDS[value]} pressed={view === value} onPressedChange={() => onChange(value)} />
      ))}
    </div>
  )
}
