// src/areas/events/components/discovery/FilterBar.tsx
//
// The one filter-and-sort line (WS04, Tourn-List-Final note 2), the same on
// every view: the live count, then When, Type and Region, Clear all, and Sort
// at the far right. Each filter in force shows a small x on its own button
// that takes just that filter off (decision 120), so there is no row of chips
// and nothing to focus after a removal but the button that stays. The count
// is told to a screen reader as it changes. All state is the address bar's:
// this draws a state and hands back the next one.
import { Calendar, MapPin, Shapes } from 'lucide-react'
import { FilterDropdown } from '@/components/FilterDropdown'
import {
  DEFAULT_EVENTS_QUERY, REGION_LABELS, REGION_VALUES, SORT_LABELS, TYPE_LABELS, TYPE_VALUES, WHEN_LABELS, WHEN_VALUES,
  appliedChips, clearedEventsQuery, withoutChip, type EventsQuery, type Sort, type When, type EventType,
} from '@domain/events/discovery'

interface FilterBarProps {
  query: EventsQuery
  onChange: (next: EventsQuery) => void
  /** How many events the list shows now; null while the first answer loads. */
  count: number | null
}

const WHEN_OPTIONS = WHEN_VALUES.map((value) => ({ value, label: WHEN_LABELS[value] }))
const TYPE_OPTIONS = [{ value: 'all', label: 'Any type' }, ...TYPE_VALUES.map((value) => ({ value, label: TYPE_LABELS[value] }))] as Array<{ value: EventType | 'all'; label: string }>
const REGION_OPTIONS = REGION_VALUES.map((value) => ({ value, label: REGION_LABELS[value] ?? value, dividerBefore: value === 'mississippi' || undefined }))
// "Closest to me" needs a place the page does not ask for yet, so it is not offered.
const SORT_OPTIONS: Array<{ value: Sort; label: string }> = [
  { value: 'soonest', label: SORT_LABELS.soonest },
  { value: 'name', label: SORT_LABELS.name },
]

export function FilterBar({ query, onChange, count }: FilterBarProps) {
  const chips = appliedChips(query)
  const has = (key: 'when' | 'type' | 'region' | 'q') => chips.some((c) => c.key === key)
  const label = (key: 'when' | 'type' | 'region') => chips.find((c) => c.key === key)?.label ?? ''
  const inForce = chips.length
  const countWords = count === null ? '' : `${count} ${count === 1 ? 'tournament' : 'tournaments'}`

  return (
    <div role="group" aria-label="Filter and sort" className="flex flex-wrap items-center gap-2">
      <p className="mr-1 min-w-[7.5rem] text-sm font-semibold tabular-nums text-white" aria-hidden="true">{countWords}</p>
      <p role="status" className="sr-only">{count === null ? '' : `Showing ${countWords}`}</p>

      <FilterDropdown
        on="navy"
        align="left"
        label="When"
        value={query.when}
        onChange={(when: When) => onChange({ ...query, when, from: null, to: null })}
        active={has('when')}
        onClear={() => onChange(withoutChip(query, 'when'))}
        clearLabel={`Remove When filter: ${label('when')}`}
        icon={<Calendar className="hidden size-3 lg:block" aria-hidden="true" />}
        options={WHEN_OPTIONS.filter((o) => o.value !== 'dates')}
      />
      <FilterDropdown
        on="navy"
        align="left"
        label="Type"
        value={query.type ?? 'all'}
        onChange={(type) => onChange({ ...query, type: type === 'all' ? null : type })}
        active={has('type')}
        onClear={() => onChange(withoutChip(query, 'type'))}
        clearLabel={`Remove Type filter: ${label('type')}`}
        icon={<Shapes className="hidden size-3 lg:block" aria-hidden="true" />}
        options={TYPE_OPTIONS}
      />
      <FilterDropdown
        on="navy"
        align="left"
        label="Region"
        value={query.region}
        onChange={(region) => onChange({ ...query, region })}
        active={has('region')}
        onClear={() => onChange(withoutChip(query, 'region'))}
        clearLabel={`Remove Region filter: ${label('region')}`}
        icon={<MapPin className="hidden size-3 lg:block" aria-hidden="true" />}
        options={REGION_OPTIONS}
      />
      {/* From two filters in force: one quiet link at the end of the same row, no row of its own. */}
      {inForce >= 2 && (
        <button
          type="button"
          onClick={() => onChange(clearedEventsQuery(query))}
          className="inline-flex min-h-11 items-center rounded-md px-2 text-xs font-medium text-white/80 underline underline-offset-2 transition-colors hover:text-white"
        >
          Clear all
        </button>
      )}
      {/* Sort sits at the far right of the line. */}
      <div className="ml-auto">
        <FilterDropdown
          on="navy"
          align="right"
          label="Sort"
          value={query.sort === 'distance' ? DEFAULT_EVENTS_QUERY.sort : query.sort}
          display={`Sort: ${SORT_LABELS[query.sort === 'distance' ? 'soonest' : query.sort]}`}
          active={false}
          onChange={(sort) => onChange({ ...query, sort })}
          options={SORT_OPTIONS}
        />
      </div>
    </div>
  )
}
