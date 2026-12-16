// src/areas/events/components/discovery/ListView.tsx
//
// The List view (WS04, Tourn-List-Final): rows under month headings that
// carry their counts and stay at the top while the list scrolls. Each row is
// one button, so a keyboard or a screen reader reaches it once: the date
// block, the name, the city and organizer, the type, and for an LCA event
// "23 of 60 registered" with a fill bar, the price and the status in words.
// A partner row is lighter and says "Registers on the organizer's site ↗" with an "Outside organizer" tag;
// it never shows a count or a price. The picked row takes a cream fill and a
// ring in the gold-ink token (brand gold on a light ground reads 2.28:1, under
// the 3:1 a mark that carries meaning needs) and says so with aria-current.
import { ExternalLink } from 'lucide-react'
import type { EventRow } from '@domain/contracts'
import { DateBlock } from '@/components/DateBlock'
import { cn } from '@/lib/utils'
import { EventStatus } from './EventStatus'
import { eventKey, fillPercent, groupByMonth, groupByWeek, monthLabel, placeOf, priceWords, registeredWords, typeWords, weekLabel } from './eventsView'

interface ListViewProps {
  rows: readonly EventRow[]
  selectedKey: string | null
  onSelect: (row: EventRow) => void
  /** Months in the List view; weeks, Monday first, beside the Calendar's month. */
  groupBy?: 'month' | 'week'
}

function Row({ row, selected, onSelect }: { row: EventRow; selected: boolean; onSelect: (row: EventRow) => void }) {
  const lca = row.source === 'lca'
  const registered = registeredWords(row)
  const fill = fillPercent(row)
  const price = priceWords(row)
  const where = [placeOf(row), row.organizer].filter(Boolean).join(' · ')
  return (
    <li>
      <button
        type="button"
        data-event-row={eventKey(row)}
        aria-current={selected ? 'true' : undefined}
        onClick={() => onSelect(row)}
        className={cn(
          'flex min-h-20 w-full items-start gap-3 rounded-lg border bg-surface px-3 py-3 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-focus',
          selected ? 'border-gold-ink ring-2 ring-gold-ink' : 'border-hairline hover:border-field',
        )}
      >
        <DateBlock large value={row.start_date} endValue={row.end_date} className={lca ? undefined : 'opacity-90'} />
        <span className="min-w-0 flex-1">
          <span className={cn('block text-base leading-snug text-ink', lca ? 'font-semibold' : 'font-medium')}>{row.name}</span>
          {where && <span className="mt-0.5 block text-sm text-ink-muted">{where}</span>}
          <span className="mt-1 block text-sm text-ink-muted">
            {typeWords(row)}
            {price ? ` · ${price}` : ''}
          </span>
          {lca ? (
            registered && (
              <span className="mt-1.5 block max-w-xs">
                <span className="block text-sm text-ink">{registered}</span>
                {fill !== null && (
                  <span aria-hidden="true" className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                    <span className="block h-full rounded-full bg-gold-ink" style={{ width: `${fill}%` }} />
                  </span>
                )}
              </span>
            )
          ) : (
            <span className="mt-1 inline-flex items-center gap-1 text-sm text-ink-muted">
              Registers on the organizer&apos;s site <ExternalLink className="size-3.5" aria-hidden="true" />
            </span>
          )}
          <span className="mt-2 block"><EventStatus row={row} /></span>
        </span>
      </button>
    </li>
  )
}

export function ListView({ rows, selectedKey, onSelect, groupBy = 'month' }: ListViewProps) {
  if (rows.length === 0) {
    return <p className="rounded-lg border border-hairline bg-surface px-4 py-10 text-center text-base text-ink-muted">No tournaments match these filters.</p>
  }
  return (
    <div>
      {(groupBy === 'week' ? groupByWeek(rows) : groupByMonth(rows)).map((group) => (
        <section key={group.key} aria-labelledby={`${groupBy}-${group.key || 'tbc'}`} className="mb-6">
          <h2 id={`${groupBy}-${group.key || 'tbc'}`} className="sticky top-0 z-[1] -mx-1 bg-background px-1 py-2 text-sm font-semibold text-ink">
            {groupBy === 'week' ? weekLabel(group.key) : monthLabel(group.key)} <span className="font-normal text-ink-muted">· {group.rows.length}</span>
          </h2>
          <ul className="space-y-2">
            {group.rows.map((row) => (
              <Row key={`${row.source}-${row.id}`} row={row} selected={selectedKey === eventKey(row)} onSelect={onSelect} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
