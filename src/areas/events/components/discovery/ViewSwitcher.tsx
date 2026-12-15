// src/areas/events/components/discovery/ViewSwitcher.tsx
//
// The view choices (WS04), drawn at the right of the filter row: the optional
// Results button (shown only while Admin's Site settings turn it on) and the
// List · Calendar · Map · Table switcher. The switcher is one bordered group of
// toggles: the picked view is a filled white segment with navy words, the
// others are plain words on the band (quiet white, brighter on hover), so it
// sits calmly beside the filter menus. Each segment is 44 pixels high with an
// icon and its word; on a phone the words are left off and the icon carries
// the button's name (aria-label). A toggle's state is aria-pressed. The other
// views do not apply to past results, so the page leaves the switcher out on
// the Results tab.
import { CalendarDays, List, Map as MapIcon, Table2 } from 'lucide-react'
import { FilterChip } from '@/components/ui/filter-chip'
import { cn } from '@/lib/utils'
import { VIEW_VALUES, type EventsQuery, type View } from '@domain/events/discovery'

const VIEW_WORDS: Record<View, string> = { list: 'List', calendar: 'Calendar', map: 'Map', table: 'Table' }

/** The Results button: pressed on the Results tab, and pressing it again goes back to the upcoming list. */
export function ResultsButton({ tab, onChange }: { tab: EventsQuery['tab']; onChange: (tab: EventsQuery['tab']) => void }) {
  return <FilterChip large label="Results" pressed={tab === 'results'} onPressedChange={() => onChange(tab === 'results' ? 'upcoming' : 'results')} />
}

const VIEW_ICONS = { list: List, calendar: CalendarDays, map: MapIcon, table: Table2 } as const

export function ViewSwitcher({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div role="group" aria-label="Display" className="flex w-full overflow-hidden rounded-md border border-white/40 sm:inline-flex sm:w-auto">
      {VIEW_VALUES.map((value, i) => {
        const Icon = VIEW_ICONS[value]
        const picked = view === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={picked}
            aria-label={VIEW_WORDS[value]}
            onClick={() => onChange(value)}
            className={cn(
              'inline-flex min-h-11 min-w-11 flex-1 items-center justify-center gap-1.5 px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-focus sm:flex-none',
              i > 0 && 'border-l border-white/30',
              picked ? 'bg-surface text-ink' : 'bg-transparent text-white/80 hover:text-white',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{VIEW_WORDS[value]}</span>
          </button>
        )
      })}
    </div>
  )
}
