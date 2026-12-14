// src/areas/events/components/discovery/FilterBar.tsx
//
// The one filter-and-sort line (WS04, Tourn-List-Final note 2), the same on
// every view: the live count, then State, When, Type and Region, Clear all, and
// Sort at the far right. The filters are the live page's, so every link the
// site already writes (the homepage's chips, the header, the search box) opens
// the list narrowed the same way: State starts at Louisiana, and a town, "LCA
// hosted only", "outside organizers only", US Chess rated and "register on this
// site" are named on the line when they are in force. Each filter in force
// shows a small x on its own button that takes just that filter off (decision
// 120), so there is no row of chips and nothing to focus after a removal but the
// button that stays. All words are 14 pixels or larger. The count is told to a
// screen reader as it changes. All state is the address bar's: this draws a
// state and hands back the next one.
import { Calendar, MapPin, Shapes, X } from 'lucide-react'
import { FilterDropdown } from '@/components/FilterDropdown'
import { REGIONS, type Region } from '@domain/clubs/regions'
import { regionFromSlug, regionSlug } from '@domain/events/eventRegions'
import { SORT_LABELS, TYPE_LABELS, type Sort } from '@domain/events/discovery'
import {
  STATE_OPTIONS, TYPE_OPTIONS, WHEN_OPTIONS, activeFilters, type FilterKey, type StateFilter, type TypeFilter, type WhenFilter,
} from '@/areas/events/tournamentFilters'
import { FEATURES } from '@/lib/features'
import { allPageFiltersOff, asTournamentQuery, withoutPageFilter, type PageQuery } from './pageQuery'

interface FilterBarProps {
  page: PageQuery
  onChange: (next: PageQuery) => void
  /** How many events the list shows now; null while the first answer loads. */
  count: number | null
}

// "Closest to me" needs a place the page does not ask for yet, so it is not offered.
const SORT_OPTIONS: Array<{ value: Sort; label: string }> = [
  { value: 'soonest', label: SORT_LABELS.soonest },
  { value: 'name', label: SORT_LABELS.name },
]

const ANY_REGION = 'any'
const REGION_OPTIONS = [{ value: ANY_REGION, label: 'Any region' }, ...REGIONS.map((r) => ({ value: regionSlug(r), label: r }))]

/** Filters the dropdowns have no menu for, named on the line instead: each takes just itself off. */
const NAMED: readonly FilterKey[] = ['city', 'partnerOnly']

export function FilterBar({ page, onChange, count }: FilterBarProps) {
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

  return (
    <div role="group" aria-label="Filter and sort" className="flex flex-wrap items-center gap-2">
      <p className="mr-1 min-w-[7.5rem] text-sm font-semibold tabular-nums text-white" aria-hidden="true">{countWords}</p>
      <p role="status" className="sr-only">{count === null ? '' : `Showing ${countWords}`}</p>

      <FilterDropdown
        large
        on="navy"
        align="left"
        label="State"
        value={filters.state}
        onChange={(state: StateFilter) => set({ state })}
        active={filters.state !== 'all'}
        onClear={() => set({ state: 'all' })}
        clearLabel={`Remove State filter: ${STATE_OPTIONS.find((o) => o.value === filters.state)?.label ?? filters.state}`}
        icon={<MapPin className="hidden size-3.5 lg:block" aria-hidden="true" />}
        options={[...STATE_OPTIONS]}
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
        options={WHEN_OPTIONS.map((o) => ({ ...o, dividerBefore: o.value === 'past' }))}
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
          { key: 'lca', label: 'LCA hosted only', checked: filters.lcaOnly, onChange: (lcaOnly) => set({ lcaOnly, partnerOnly: lcaOnly ? false : filters.partnerOnly }) },
          // Off for now: see FEATURES.tournamentQuickFilters in src/lib/features.ts.
          ...(quick
            ? [
                { key: 'rated', label: 'US Chess rated', checked: filters.rated, onChange: (rated: boolean) => set({ rated }) },
                { key: 'here', label: 'Register on this site', checked: filters.here, onChange: (here: boolean) => set({ here }) },
              ]
            : []),
        ]}
      />
      <FilterDropdown
        large
        on="navy"
        align="left"
        label="Region"
        value={filters.region ? regionSlug(filters.region) : ANY_REGION}
        onChange={(value) => set({ region: value === ANY_REGION ? null : (regionFromSlug(value) as Region | null) })}
        active={filters.region !== null}
        onClear={() => onChange(withoutPageFilter(page, 'region'))}
        clearLabel={`Remove Region filter: ${filters.region ?? ''}`}
        icon={<MapPin className="hidden size-3.5 lg:block" aria-hidden="true" />}
        options={REGION_OPTIONS}
      />
      {/* A town, outside organizers only, and a quick filter whose menu switch is off have no menu: each is named here with a button that takes it off. */}
      {named.map((c) => {
        const words = c.key === 'partnerOnly' ? 'Outside organizers only' : c.label
        return (
        <button
          key={c.key}
          type="button"
          aria-label={`Remove filter: ${words}`}
          onClick={() => onChange(withoutPageFilter(page, c.key))}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/40 px-3 text-sm font-medium text-white transition-colors hover:underline focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          {words}
          <X aria-hidden="true" className="size-3.5" />
        </button>
        )
      })}
      {newType && (
        <button
          type="button"
          aria-label={`Remove filter: Type: ${newType}`}
          onClick={() => onChange(withoutPageFilter(page, 'newType'))}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/40 px-3 text-sm font-medium text-white transition-colors hover:underline focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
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
      {/* Sort sits at the far right of the line. */}
      <div className="ml-auto">
        <FilterDropdown
          large
          on="navy"
          align="right"
          label="Sort"
          value={events.sort === 'distance' ? 'soonest' : events.sort}
          display={`Sort: ${SORT_LABELS[events.sort === 'distance' ? 'soonest' : events.sort]}`}
          active={false}
          onChange={(sort) => onChange({ ...page, events: { ...events, sort } })}
          options={SORT_OPTIONS}
        />
      </div>
    </div>
  )
}
