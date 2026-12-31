// src/areas/events/components/discovery/TableView.tsx
//
// The Table view (WS04, Tourn-Table-Final): dense rows with the columns Date,
// Event, Entries and Status, drawn with the site's table primitives. The
// Event cell carries the place, the type and who runs it under the name, so
// four columns fit in the 680 pixels the List's column leaves (a right-hand
// column of cards sits beside the table from 1280 pixels, and the table never
// scrolls sideways there). On a narrow phone the box scrolls and Date and
// Event stay frozen (stickyFirst={2}). The Event cell names its row, and the box has a name and
// a held header. Date and Event are sortable: the header's button says which
// way it sorts, and aria-sort says which column is. Entries are "23 of 60"
// with a mini bar and a partner row shows none. There is no bell column.
// A picked row carries the gold-ink ring and aria-current.
import { useContext } from 'react'
import { MyEntriesContext } from '@/areas/events/myEntries'
import { isLcaOrganizer, runByLca } from '@domain/events/lcaListing'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { EventRow } from '@domain/contracts'
import type { Sort } from '@domain/events/discovery'
import { CancelledTag } from '@/components/CancelledTag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/ui/table'
import { formatEventDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { eventKey, fillPercent, placeOf, statusWords, typeWords } from './eventsView'

/** The Status words: an LCA event's registration, and for an outside organizer's event where it registers. */
const tableStatus = (row: EventRow) => (row.source === 'partner' ? (row.status === 'completed' ? 'Completed' : isLcaOrganizer(row.organizer) && !row.external_url ? 'Register by email' : 'Registers on their site') : statusWords(row))

interface TableViewProps {
  rows: readonly EventRow[]
  selectedKey: string | null
  onSelect: (row: EventRow) => void
  sort: Sort
  onSort: (sort: Sort) => void
}

function SortHead({ label, active, direction, onClick, className }: { label: string; active: boolean; direction: 'ascending' | 'descending'; onClick: () => void; className?: string }) {
  const Icon = direction === 'ascending' ? ArrowUp : ArrowDown
  return (
    <TableHead aria-sort={active ? direction : undefined} className={cn('h-11 px-3 text-sm', className)}>
      <button type="button" onClick={onClick} className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-sm font-medium text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus">
        {label}
        {active && <Icon className="size-3.5" aria-hidden="true" />}
        <span className="sr-only">, sort {label === 'Date' ? 'soonest first' : 'A to Z'}</span>
      </button>
    </TableHead>
  )
}

export function TableView({ rows, selectedKey, onSelect, sort, onSort }: TableViewProps) {
  const marks = useContext(MyEntriesContext)
  if (rows.length === 0) {
    return <p className="rounded-lg border border-hairline bg-surface px-4 py-10 text-center text-base text-ink-muted">No tournaments match these filters.</p>
  }
  // Only LCA events count their entries, so with none in the rows there is no column to fill.
  const counted = rows.some((row) => row.source === 'lca')
  const head = 'h-11 px-3 text-sm'
  const cell = 'px-3 py-2 text-sm text-ink'
  return (
    <Table label="Tournaments" bounded stickyFirst={2} className="min-w-[40rem]">
      <TableHeader>
        <TableRow>
          <SortHead label="Date" active={sort === 'soonest'} direction="ascending" onClick={() => onSort('soonest')} className="w-28" />
          <SortHead label="Event" active={sort === 'name'} direction="ascending" onClick={() => onSort('name')} className="min-w-56" />
          {counted && <TableHead className={cn(head, 'w-28')}>Entries</TableHead>}
          <TableHead className={cn(head, 'w-40')}>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const selected = selectedKey === eventKey(row)
          const fill = fillPercent(row)
          const place = placeOf(row) || 'Place not listed'
          return (
            <TableRow key={`${row.source}-${row.id}`} data-state={selected ? 'selected' : undefined} aria-current={selected ? 'true' : undefined} className={cn(selected && 'outline-2 -outline-offset-2 outline-gold-ink')}>
              <TableCell className={cn(cell, 'whitespace-nowrap tabular-nums')}>{formatEventDate(row.start_date)}{row.end_date && <span className="block text-ink-muted">to {formatEventDate(row.end_date)}</span>}</TableCell>
              <TableRowHeader className={cn(cell, 'font-semibold')}>
                <button
                  type="button"
                  data-event-row={eventKey(row)}
                  onClick={() => onSelect(row)}
                  className="inline-flex min-h-11 min-w-11 items-center rounded-sm text-left outline-none hover:underline focus-visible:ring-3 focus-visible:ring-focus"
                >
                  {row.name}
                </button>
                <span className="block text-sm font-normal text-ink-muted">
                  {place} · {typeWords(row)} · <span className="whitespace-nowrap">{runByLca(row) ? 'LCA event' : 'Outside organizer'}</span>
                </span>
                {marks.has(row.id) && <span className="block text-sm font-semibold text-ink">{marks.get(row.id)!.words}</span>}
                {/* On a phone the Status column is off to the side of the frozen columns, so a cancelled event says so here. */}
                {row.status === 'cancelled' && <span className="mt-1 block sm:hidden"><CancelledTag /></span>}
              </TableRowHeader>
              {counted && (
                <TableCell className={cell}>
                  {row.source === 'lca' ? (
                    <>
                      <span className="whitespace-nowrap">{row.capacity ? `${row.registered_count} of ${row.capacity}` : String(row.registered_count)}</span>
                      {fill !== null && (
                        <span aria-hidden="true" className="mt-1 block h-1 w-16 overflow-hidden rounded-full bg-surface-2">
                          <span className="block h-full rounded-full bg-gold-ink" style={{ width: `${fill}%` }} />
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-ink-muted">Not counted</span>
                  )}
                </TableCell>
              )}
              <TableCell className={cell}>{tableStatus(row)}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
