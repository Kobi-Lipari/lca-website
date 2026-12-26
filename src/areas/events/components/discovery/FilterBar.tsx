// src/areas/events/components/discovery/FilterBar.tsx
//
// The one search-and-filter row (WS04, Tourn-List-Final note 2), the same on
// every view: the search box first, then Where (one menu for the State and the
// five regions), When and Type, Clear all, and the view buttons (List, Calendar,
// Map, Table, and Results while Site settings show it) at the far right. When
// holds Upcoming, the days from today on, which is what the list shows by
// default; there is no sort menu, the list is soonest first. On a phone the row
// is the search box and one Filters button, which opens the menus under it, and
// the view buttons wrap onto the line below. The filters are the live page's, so every link the
// site already writes (the homepage's chips, the header, the search box) opens
// the list narrowed the same way: State starts at Louisiana, and a town, "LCA
// hosted only", "outside organizers only", US Chess rated and "register on this
// site" are named on the line when they are in force. Each filter in force
// shows a small x on its own button that takes just that filter off (decision
// 120), so there is no row of chips and nothing to focus after a removal but the
// button that stays. On a phone (W21) the first row holds the view chips (List, Calendar, Map, each
// with its word) and one Filters button that says how many are set; it opens a panel under the row with the search box, Where, When
// and Type, and a button that closes it with the count. All words are 14 pixels or larger. The count is told to a
// screen reader as it changes. All state is the address bar's: this draws a
// state and hands back the next one.
import { useState } from 'react'
import { usePhoneScreen } from '@/hooks/useWideScreen'
import { Calendar, MapPin, Search, Shapes, SlidersHorizontal, X } from 'lucide-react'
import { FilterDropdown } from '@/components/FilterDropdown'
import { REGIONS, type Region } from '@domain/clubs/regions'
import { regionFromSlug, regionSlug } from '@domain/events/eventRegions'
import { TYPE_LABELS, type View } from '@domain/events/discovery'
import {
  STATE_OPTIONS, TYPE_OPTIONS, WHEN_OPTIONS, activeFilters, type FilterKey, type StateFilter, type TypeFilter, type WhenFilter,
} from '@/areas/events/tournamentFilters'
import { FEATURES } from '@/lib/features'
import { allPageFiltersOff, asTournamentQuery, withoutPageFilter, type PageQuery } from './pageQuery'
import { ResultsButton, ViewSwitcher } from './ViewSwitcher'

interface FilterBarProps {
  page: PageQuery
  onChange: (next: PageQuery) => void
  /** How many events the list shows now; null while the first answer loads. */
  count: number | null
  /** The search words, and what to do when they change. */
  q: string
  onQ: (q: string) => void
  /** Whether any LCA event is in the list; the "LCA hosted only" choice is left out when none is (unless it is already in force). */
  hasLca?: boolean
  /** Picks a view; the open preview stays open. */
  onView: (view: View) => void
  /** Whether Site settings show the Results button (and its "Past tournaments" choice in When). */
  resultsOn?: boolean
}

/** The When menu's words here: "Upcoming" is the days from today on, the list's own default. */
const WHEN_WORDS: Partial<Record<WhenFilter, string>> = { any: 'Upcoming' }

/** The one Where menu: Louisiana, its five regions, then the other states. A region's word is its address word. */
const WHERE_OPTIONS = [
  { value: 'LA', label: 'Louisiana' },
  ...REGIONS.map((r) => ({ value: regionSlug(r), label: `Louisiana: ${r}` })),
  ...STATE_OPTIONS.filter((o) => o.value !== 'LA').map((o, i) => ({ value: o.value as string, label: o.label, dividerBefore: i === 0 })),
]

/** Filters the dropdowns have no menu for, named on the line instead: each takes just itself off. */
const NAMED: readonly FilterKey[] = ['city', 'partnerOnly']


export function FilterBar({ page, onChange, count, q, onQ, hasLca = true, onView, resultsOn = false }: FilterBarProps) {
  const [open, setOpen] = useState(false)
  const phone = usePhoneScreen()
  const { events, filters } = page
  const legacy = asTournamentQuery(page)
  const quick = FEATURES.tournamentQuickFilters
  // A filter in the address is always shown, whether or not its menu switch is on: nothing in force is hidden.
  const chips = activeFilters(legacy, true)
  const named = chips.filter((c) => NAMED.includes(c.key) || (!quick && (c.key === 'rated' || c.key === 'here')))
  const has = (key: FilterKey) => chips.some((c) => c.key === key)
  const label = (key: FilterKey) => chips.find((c) => c.key === key)?.label.replace(/^[^:]+: /, '') ?? ''
  const newType = events.type ? TYPE_LABELS[events.type] : null
  const datesWords = events.when === 'dates' ? [events.from, events.to].filter(Boolean).join(' to ') : null
  const inForce = chips.length + (newType ? 1 : 0)
  const countWords = count === null ? '' : `${count} ${count === 1 ? 'tournament' : 'tournaments'}`
  const whenValue: WhenFilter = events.tab === 'results' ? 'past' : events.when === 'dates' ? 'any' : events.when
  const typeActive = filters.type !== 'all' || filters.lcaOnly || filters.rated || filters.here
  const typeWords = [
    filters.type !== 'all' || !filters.lcaOnly ? TYPE_OPTIONS.find((o) => o.value === filters.type)?.label : null,
    filters.lcaOnly ? (filters.type === 'all' ? 'LCA hosted only' : 'LCA hosted') : null,
  ].filter(Boolean).join(', ')
  const set = (patch: Partial<PageQuery['filters']>) => onChange({ ...page, filters: { ...filters, ...patch } })

  const whereValue = filters.region ? regionSlug(filters.region) : filters.state
  const whereWords = filters.region ?? (STATE_OPTIONS.find((o) => o.value === filters.state)?.label ?? filters.state)
  const stateWords = STATE_OPTIONS.find((o) => o.value === filters.state)?.label ?? filters.state
  // The phone's button counts what a person has set: a place other than the page's own Louisiana, a date, a type, a town or
  // "outside organizers only", and the search words (the box is in the panel). Louisiana alone is how the page opens, so it is not counted.
  const setCount = [
    filters.region !== null || (filters.state !== 'all' && filters.state !== 'LA'),
    has('when') || datesWords !== null,
    typeActive || newType !== null,
    has('city'),
    has('partnerOnly'),
    q.trim() !== '',
  ].filter(Boolean).length
  const filtersWord = phone ? (setCount > 0 ? `Filters (${setCount})` : 'Filters') : inForce > 0 ? `Filters (${inForce})` : 'Filters'
  const chip = 'inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/40 px-3 text-sm font-medium text-white transition-colors hover:underline focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none'

  const searchBox = (
      <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
        <label htmlFor="events-search" className="sr-only">Search tournaments by name or town</label>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/80" aria-hidden="true" />
        <input
          id="events-search"
          type="search"
          value={q}
          onChange={(e) => onQ(e.target.value)}
          placeholder="Search tournaments"
          className="min-h-11 w-full rounded-md border border-white/30 bg-transparent py-2 pr-11 pl-9 text-base text-white placeholder:text-white/80 focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button type="button" onClick={() => onQ('')} aria-label="Clear search" className="absolute top-0 right-0 inline-flex size-11 items-center justify-center rounded-md text-white/80 hover:text-white focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none">
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
  )
  const menuItems = (
    <>
        <FilterDropdown
          large
          on="navy"
          align="left"
          label="Where"
          value={whereValue}
          display={whereWords}
          onChange={(value: string) => {
            const region = regionFromSlug(value) as Region | null
            set(region ? { region, state: 'LA' } : { region: null, state: value as StateFilter })
          }}
          active={filters.region !== null || filters.state !== 'all'}
          onClear={() => (filters.region ? set({ region: null }) : set({ state: 'all' }))}
          clearLabel={`Remove Where filter: ${filters.region ?? stateWords}`}
          icon={<MapPin className="hidden size-3.5 lg:block" aria-hidden="true" />}
          options={WHERE_OPTIONS}
        />
        <FilterDropdown
          large
          on="navy"
          align="left"
          label="When"
          value={whenValue}
          display={datesWords ?? undefined}
          onChange={(when: WhenFilter) => onChange(when === 'past'
            ? { ...page, events: { ...events, tab: 'results', when: 'any', from: null, to: null, view: 'list' } }
            : { ...page, events: { ...events, tab: 'upcoming', when, from: null, to: null } })}
          active={has('when') || datesWords !== null}
          onClear={() => onChange(withoutPageFilter(page, 'when'))}
          clearLabel={`Remove When filter: ${datesWords ?? label('when')}`}
          icon={<Calendar className="hidden size-3.5 lg:block" aria-hidden="true" />}
          options={WHEN_OPTIONS
            // Past tournaments are the Results tab: no choice for them while the Results button is hidden (unless the page is on it).
            .filter((o) => o.value !== 'past' || resultsOn || events.tab === 'results')
            .map((o) => ({ ...o, label: WHEN_WORDS[o.value] ?? o.label, dividerBefore: o.value === 'past' }))}
        />
        <FilterDropdown
          large
          on="navy"
          align="left"
          label="Type"
          value={filters.type}
          onChange={(type: TypeFilter) => onChange({ events: { ...events, type: null }, filters: { ...filters, type } })}
          active={typeActive || newType !== null}
          display={typeWords}
          onClear={() => onChange({ events: { ...events, type: null }, filters: { ...filters, type: 'all', lcaOnly: false, rated: false, here: false } })}
          clearLabel={`Remove Type filter: ${typeWords || newType || ''}`}
          icon={<Shapes className="hidden size-3.5 lg:block" aria-hidden="true" />}
          options={[...TYPE_OPTIONS]}
          toggles={[
            ...(hasLca || filters.lcaOnly
              ? [{ key: 'lca', label: 'LCA hosted only', checked: filters.lcaOnly, onChange: (lcaOnly: boolean) => set({ lcaOnly, partnerOnly: lcaOnly ? false : filters.partnerOnly }) }]
              : []),
            // Off for now: see FEATURES.tournamentQuickFilters in src/lib/features.ts.
            ...(quick
              ? [
                  { key: 'rated', label: 'US Chess rated', checked: filters.rated, onChange: (rated: boolean) => set({ rated }) },
                  { key: 'here', label: 'Register on this site', checked: filters.here, onChange: (here: boolean) => set({ here }) },
                ]
              : []),
          ]}
        />
        {/* A town, outside organizers only, and a quick filter whose menu switch is off have no menu: each is named here with a button that takes it off. */}
        {named.map((c) => {
          const words = c.key === 'partnerOnly' ? 'Outside organizers only' : c.label
          return (
            <button key={c.key} type="button" aria-label={`Remove filter: ${words}`} onClick={() => onChange(withoutPageFilter(page, c.key))} className={chip}>
              {words}
              <X aria-hidden="true" className="size-3.5" />
            </button>
          )
        })}
        {newType && (
          <button type="button" aria-label={`Remove filter: Type: ${newType}`} onClick={() => onChange(withoutPageFilter(page, 'newType'))} className={chip}>
            Type: {newType}
            <X aria-hidden="true" className="size-3.5" />
          </button>
        )}
        {/* From two filters in force: one quiet link at the end of the same row, no row of its own. */}
        {inForce >= 2 && (
          <button
            type="button"
            onClick={() => onChange(allPageFiltersOff(page))}
            className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-white/90 underline underline-offset-2 transition-colors hover:text-white focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
          >
            Clear all
          </button>
        )}
    </>
  )

  if (phone) {
    return (
      <div role="group" aria-label="Search and filter" className="space-y-2">
        <p role="status" className="sr-only">{count === null ? '' : `Showing ${countWords}`}</p>
        <div className="flex flex-wrap items-center gap-2">
          {events.tab === 'upcoming' && <ViewSwitcher view={events.view} onChange={onView} className="flex-1" />}
          <button
            type="button"
            aria-expanded={open}
            aria-controls="filter-menus"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex min-h-11 flex-none items-center gap-1.5 rounded-md border border-white/40 bg-transparent px-3 text-sm font-medium text-white focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
          >
            <SlidersHorizontal className="size-4 max-[359px]:hidden" aria-hidden="true" /> {filtersWord}
          </button>
        </div>
        {resultsOn && (
          <div className="flex">
            <ResultsButton tab={events.tab} onChange={(tab) => onChange({ ...page, events: { ...events, tab, when: 'any', from: null, to: null, view: tab === 'results' ? 'list' : events.view } })} />
          </div>
        )}
        <div id="filter-menus" hidden={!open} className="space-y-2 rounded-lg border border-white/30 p-3">
          {searchBox}
          <div className="flex flex-wrap items-center gap-2">{menuItems}</div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md border border-hairline bg-surface px-3 text-sm font-semibold text-ink focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
          >
            {count === null ? 'Show tournaments' : `Show ${countWords}`}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div role="group" aria-label="Search and filter" className="flex flex-wrap items-center gap-2">
      <p role="status" className="sr-only">{count === null ? '' : `Showing ${countWords}`}</p>

{searchBox}

      <button
        type="button"
        aria-expanded={open}
        aria-controls="filter-menus"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-white/30 bg-transparent px-3 text-sm font-medium text-white focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none sm:hidden"
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" /> {filtersWord}
      </button>

      <div id="filter-menus" className={`${open ? 'flex w-full flex-wrap items-center gap-2' : 'hidden'} sm:contents`}>
{menuItems}
      </div>

      {/* The view buttons close the row at the right; on a phone they wrap onto the line below, 44 pixels high each. */}
      <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
        {resultsOn && <ResultsButton tab={events.tab} onChange={(tab) => onChange({ ...page, events: { ...events, tab, when: 'any', from: null, to: null, view: tab === 'results' ? 'list' : events.view } })} />}
        {events.tab === 'upcoming' && <ViewSwitcher view={events.view} onChange={onView} />}
      </div>
    </div>
  )
}
