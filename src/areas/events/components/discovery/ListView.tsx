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
import { isLcaOrganizer } from '@domain/events/lcaListing'
import { useContext } from 'react'
import { MyEntriesContext, useEntryMark } from '@/areas/events/myEntries'
import { ExternalLink } from 'lucide-react'
import type { EventRow } from '@domain/contracts'
import { DateBlock } from '@/components/DateBlock'
import { cn } from '@/lib/utils'
import { EventRow as SharedEventRow } from '@/components/EventRow'
import { actionLabel, ORGANIZER_SITE_WORDS } from '@/lib/eventRowWords'
import { FEATURES } from '@/lib/features'
import { EventStatus, LcaStatusTag } from './EventStatus'
import { eventKey, eventPath, fillPercent, groupByMonth, groupByWeek, monthLabel, placeOf, priceWords, registeredWords, typeWords, weekLabel } from './eventsView'

interface ListViewProps {
  rows: readonly EventRow[]
  selectedKey: string | null
  onSelect: (row: EventRow) => void
  /** Months in the List view; weeks, Monday first, beside the Calendar's month; none for one day's events under a phone's month. */
  groupBy?: 'month' | 'week' | 'none'
  /** On a phone: what a picked row shows in place, under itself, in place of a pane. The row then says whether it is open. */
  renderOpen?: (row: EventRow, id: string) => React.ReactNode
}

function Row({ row, selected, onSelect, renderOpen, quiet }: { row: EventRow; selected: boolean; onSelect: (row: EventRow) => void; renderOpen?: ListViewProps['renderOpen']; quiet: boolean }) {
  const mark = useEntryMark(row.id)
  const lca = row.source === 'lca'
  const registered = registeredWords(row)
  const fill = fillPercent(row)
  const price = priceWords(row)
  const where = [placeOf(row), row.organizer].filter(Boolean).join(' · ')
  const detailsId = `details-${eventKey(row)}`
  const open = renderOpen !== undefined && selected
  // The shared row (the eventRow switch): the same facts, drawn as the one event row of Home and Scholastic. The row's own button
  // picks it; its action is a link of its own, so a partner's outside page and an LCA event's page are one tap from the list.
  if (FEATURES.eventRow) {
    const typeTag = row.type === 'classical' ? [] : [typeWords(row)]
    return (
      <li className={cn('overflow-hidden rounded-lg border bg-surface', selected ? 'border-gold-ink ring-2 ring-gold-ink' : 'border-hairline')}>
        <SharedEventRow
          name={row.name}
          start={row.start_date}
          end={row.end_date}
          lca={lca}
          meta={[placeOf(row), lca ? null : (row.organizer ? `Run by ${row.organizer}` : null), price]}
          tags={typeTag}
          action={lca
            ? { href: eventPath(row), external: false, label: actionLabel(row.status === 'open' && !mark?.self) }
            : row.external_url ? { href: row.external_url, external: true, label: ORGANIZER_SITE_WORDS } : { href: eventPath(row), external: false, label: 'Details' }}
          onSelect={() => onSelect(row)}
          selected={selected}
          expanded={renderOpen ? open : undefined}
          controls={open ? detailsId : undefined}
          rowKey={eventKey(row)}
          quiet={quiet}
        >
          {lca && (registered || mark || row.status !== 'open') && (
            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              {mark && <span className="text-sm font-semibold text-ink">{mark.words}</span>}
              {registered && <span className="text-sm text-ink">{registered}</span>}
              {row.status !== 'open' && <LcaStatusTag status={row.status} />}
            </span>
          )}
        </SharedEventRow>
        {open && renderOpen && renderOpen(row, detailsId)}
      </li>
    )
  }
  const rowButton = (
    <button
        type="button"
        data-event-row={eventKey(row)}
        aria-current={selected ? 'true' : undefined}
        aria-expanded={renderOpen ? open : undefined}
        aria-controls={open ? detailsId : undefined}
        onClick={() => onSelect(row)}
        className={cn(
          'flex min-h-20 w-full items-start gap-3 rounded-lg border bg-surface px-3 py-3 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-focus',
          selected && !renderOpen ? 'border-gold-ink ring-2 ring-gold-ink' : !renderOpen && 'border-hairline hover:border-field',
          renderOpen && 'border-transparent',
        )}
      >
        <DateBlock large fitRange value={row.start_date} endValue={row.end_date} className={lca ? undefined : 'opacity-90'} />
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
              {isLcaOrganizer(row.organizer) && !row.external_url
                ? 'Register by email'
                : <>Registers on the organizer&apos;s site <ExternalLink className="size-3.5" aria-hidden="true" /></>}
            </span>
          )}
          {mark && <span className="mt-1.5 block text-sm font-semibold text-ink">{mark.words}</span>}
          <span className="mt-2 block"><EventStatus row={row} /></span>
        </span>
      </button>
  )
  // A row that opens in place is one bordered card: the row, then its facts under it.
  if (renderOpen) {
    return (
      <li className={cn('overflow-hidden rounded-lg border bg-surface', open ? 'border-gold-ink ring-2 ring-gold-ink' : 'border-hairline')}>
        {rowButton}
        {open && renderOpen(row, detailsId)}
      </li>
    )
  }
  return <li>{rowButton}</li>
}

export function ListView({ rows, selectedKey, onSelect, groupBy = 'month', renderOpen }: ListViewProps) {
  // One gold button for the whole list: the first LCA event open for registration, and none while a row is picked, since the
  // pane (or the row opened in place) then carries the Register button. Every other row's action is the outline button.
  const marks = useContext(MyEntriesContext)
  const goldKey = selectedKey ? null : (() => { const first = rows.find((r) => r.source === 'lca' && r.status === 'open' && !marks.get(r.id)?.self); return first ? eventKey(first) : null })()
  if (rows.length === 0) {
    return <p className="rounded-lg border border-hairline bg-surface px-4 py-10 text-center text-base text-ink-muted">No tournaments match these filters.</p>
  }
  if (groupBy === 'none') {
    return (
      <ul className="space-y-2">
        {rows.map((row) => (
          <Row key={`${row.source}-${row.id}`} row={row} selected={selectedKey === eventKey(row)} onSelect={onSelect} renderOpen={renderOpen} quiet={eventKey(row) !== goldKey} />
        ))}
      </ul>
    )
  }
  return (
    <div>
      {(groupBy === 'week' ? groupByWeek(rows) : groupByMonth(rows)).map((group) => (
        <section key={group.key} aria-labelledby={`${groupBy}-${group.key || 'tbc'}`} className="mb-6">
          <h2 id={`${groupBy}-${group.key || 'tbc'}`} data-slot="list-group-heading" className="sticky top-0 z-[1] -mx-1 bg-background px-1 pt-2 pb-1.5 text-sm font-semibold text-ink [@media(max-height:500px)]:static">
            {groupBy === 'week' ? weekLabel(group.key) : monthLabel(group.key)} <span className="font-normal text-ink-muted">· {group.rows.length}</span>
          </h2>
          {/* The 2 pixels are for a picked first row's ring, which the heading would otherwise cover. */}
          <ul className="space-y-2 pt-0.5">
            {group.rows.map((row) => (
              <Row key={`${row.source}-${row.id}`} row={row} selected={selectedKey === eventKey(row)} onSelect={onSelect} renderOpen={renderOpen} quiet={eventKey(row) !== goldKey} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
