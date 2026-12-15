// src/areas/events/components/discovery/TableView.tsx
//
// The Table view (WS04, Tourn-Table-Final): dense rows with the columns Date,
// Event, City, Type, Run by, Entries and Status, drawn with the site's table
// primitives. Date and Event stay frozen when the table scrolls sideways
// (stickyFirst={2}), the Event cell names its row, and the box has a name and
// a held header. Date and Event are sortable: the header's button says which
// way it sorts, and aria-sort says which column is. Entries are "23 of 60"
// with a mini bar and a partner row shows none. There is no bell column.
// A picked row carries the gold-ink ring and aria-current.
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { EventRow } from '@domain/contracts'
import type { Sort } from '@domain/events/discovery'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/ui/table'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { eventKey, fillPercent, placeOf, statusWords, typeWords } from './eventsView'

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
  if (rows.length === 0) {
    return <p className="rounded-lg border border-hairline bg-surface px-4 py-10 text-center text-base text-ink-muted">No tournaments match these filters.</p>
  }
  const head = 'h-11 px-3 text-sm'
  const cell = 'px-3 py-2 text-sm text-ink'
  const tight = cn(cell, 'whitespace-nowrap')
  return (
    <Table label="Tournaments" bounded stickyFirst={2} className="min-w-[56rem]">
      <TableHeader>
        <TableRow>
          <SortHead label="Date" active={sort === 'soonest'} direction="ascending" onClick={() => onSort('soonest')} className="w-32" />
          <SortHead label="Event" active={sort === 'name'} direction="ascending" onClick={() => onSort('name')} className="min-w-56" />
          <TableHead className={head}>City</TableHead>
          <TableHead className={head}>Type</TableHead>
          <TableHead className={head}>Run by</TableHead>
          <TableHead className={head}>Entries</TableHead>
          <TableHead className={head}>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const selected = selectedKey === eventKey(row)
          const fill = fillPercent(row)
          return (
            <TableRow key={`${row.source}-${row.id}`} data-state={selected ? 'selected' : undefined} aria-current={selected ? 'true' : undefined} className={cn(selected && 'outline-2 -outline-offset-2 outline-gold-ink')}>
              <TableCell className={cn(cell, 'whitespace-nowrap tabular-nums')}>{formatDate(row.start_date)}</TableCell>
              <TableRowHeader className={cn(cell, 'font-semibold')}>
                <button
                  type="button"
                  data-event-row={eventKey(row)}
                  onClick={() => onSelect(row)}
                  className="inline-flex min-h-11 min-w-11 items-center rounded-sm text-left outline-none hover:underline focus-visible:ring-3 focus-visible:ring-focus"
                >
                  {row.name}
                </button>
              </TableRowHeader>
              <TableCell className={tight}>{placeOf(row) || 'Not listed'}</TableCell>
              <TableCell className={tight}>{typeWords(row)}</TableCell>
              <TableCell className={tight}>{row.source === 'lca' ? 'LCA event' : 'Outside organizer'}</TableCell>
              <TableCell className={tight}>
                {row.source === 'lca' ? (
                  <>
                    {row.capacity ? `${row.registered_count} of ${row.capacity}` : String(row.registered_count)}
                    {fill !== null && (
                      <span aria-hidden="true" className="mt-1 block h-1 w-16 overflow-hidden rounded-full bg-surface-2">
                        <span className="block h-full rounded-full bg-gold-ink" style={{ width: `${fill}%` }} />
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-ink-muted">Organizer&apos;s site</span>
                )}
              </TableCell>
              <TableCell className={tight}>{statusWords(row)}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
