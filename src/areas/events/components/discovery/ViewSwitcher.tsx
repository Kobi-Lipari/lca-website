// src/areas/events/components/discovery/ViewSwitcher.tsx
//
// The view choices (WS04), drawn at the right of the filter row: the optional
// Results button (shown only while Admin's Site settings turn it on) and the
// List · Table · Calendar · Map switcher. Each is a toggle that shows which of
// the set is picked by FilterChip's picked look (a tint, a gold-ink line and a
// check mark, which reads in dark mode where a navy fill does not) and by
// aria-pressed. The other views do not apply to past results, so the page
// leaves the switcher out on the Results tab.
import { FilterChip } from '@/components/ui/filter-chip'
import { VIEW_VALUES, type EventsQuery, type View } from '@domain/events/discovery'

const VIEW_WORDS: Record<View, string> = { list: 'List', calendar: 'Calendar', map: 'Map', table: 'Table' }

/** The Results button: pressed on the Results tab, and pressing it again goes back to the upcoming list. */
export function ResultsButton({ tab, onChange }: { tab: EventsQuery['tab']; onChange: (tab: EventsQuery['tab']) => void }) {
  return <FilterChip large label="Results" pressed={tab === 'results'} onPressedChange={() => onChange(tab === 'results' ? 'upcoming' : 'results')} />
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
