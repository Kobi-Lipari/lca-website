import { Fragment } from 'react'
import { MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import { registrationSummary, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { EventRow } from '@/components/EventRow'
import { actionLabel, ORGANIZER_SITE_WORDS } from '@/lib/eventRowWords'; import { isCancelled } from '@domain/events/cancelled'; import { CancelledTag } from '@/components/CancelledTag'
import { StatusDot } from '@/components/StatusBadge'
import { eventTags } from '@/components/home/eventWords'
import { FEATURES } from '@/lib/features'
import { LCA } from '@/lib/brand'

const LCA_GOLD = LCA.gold

/** "March 2027", or '' for an unparseable date. */
function monthKeyOf(startDate: string): string {
  const d = new Date(startDate + 'T00:00:00')
  return isNaN(d.getTime()) ? '' : `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
}

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
]

/** Where the event is: "Baton Rouge" for Louisiana, "Gulfport, MS" elsewhere; a town already carrying its state is left as written. */
function placeOf(t: UnifiedTournament): string {
  const town = (t.city ?? '').trim()
  if (!town) return t.state && t.state !== 'LA' ? t.state : ''
  if (!t.state || t.state === 'LA' || /,\s*[A-Z]{2}\b/.test(town)) return town
  return `${town}, ${t.state}`
}

/** The Open pill of today's look: an event whose registration is open. */
function OpenPill({ className }: { className: string }) {
  return <span className={cn('rounded-full bg-status-open-tint px-2 py-0.5 text-[10px] font-medium text-status-open', className)}>Open</span>
}

interface AgendaListProps {
  tournaments: UnifiedTournament[]
  selectedKey: string | null
  onSelect: (t: UnifiedTournament) => void
  /** Soonest first (the default), or latest first, as past events are listed. */
  order?: 'asc' | 'desc'
  /** The scrolling box's classes, its height above all (decision 116: the page sets it for each width). */
  className?: string
}

/**
 * The Calendar view's list (decision 116: the wider left column): each event
 * under its month, with its day and weekday, its name, its town, who runs it,
 * its entry fee and spots, and for an LCA event its registration state.
 */
export function AgendaList({ tournaments, selectedKey, onSelect, order = 'asc', className }: AgendaListProps) {
  if (tournaments.length === 0) {
    return (
      <p className="px-3 py-10 text-center text-xs text-muted-foreground">
        No tournaments match the current filters.
      </p>
    )
  }

  const sorted = [...tournaments].sort((a, b) =>
    (order === 'desc' ? -1 : 1) * (a.start_date ?? '').localeCompare(b.start_date ?? ''),
  )


  return (
    <div className={cn('max-h-[420px] overflow-y-auto', className)}>
      {sorted.map((t, i) => {
        const start = new Date(t.start_date + 'T00:00:00')
        const monthKey = monthKeyOf(t.start_date)
        // Compared with the previous row rather than a variable mutated as the
        // map runs: React can abandon and replay a render, and an accumulator
        // carried across that puts month headers in the wrong places.
        const showMonthHeader = i === 0 || monthKey !== monthKeyOf(sorted[i - 1].start_date)
        const key = `${t.source}-${t.id}`
        const isSelected = key === selectedKey
        const color = t.is_lca === 1 ? (t.club_color || LCA_GOLD) : '#94a3b8'
        const dayNum = isNaN(start.getTime()) ? '' : start.getDate()
        const dayName = isNaN(start.getTime()) ? '' : start.toLocaleDateString('en-US', { weekday: 'short' })
        const place = placeOf(t)
        const host = t.is_lca === 1 ? (t.club_name ?? 'LCA') : t.organizer
        const spots = registrationSummary(t)

        return (
          <Fragment key={key}>
            {showMonthHeader && (
              <div className="sticky top-0 z-10 border-b border-border bg-muted/40 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
                {monthKey}
              </div>
            )}
            {FEATURES.eventRow ? (
              <EventRow
                name={t.name}
                start={t.start_date}
                end={t.end_date}
                lca={t.is_lca === 1}
                meta={[place, t.is_lca === 1 ? null : (t.organizer ? `Run by ${t.organizer}` : null), t.entry_fee != null ? (t.entry_fee > 0 ? `$${t.entry_fee}` : 'Free') : null, spots]}
                tags={eventTags(t)}
                action={t.is_lca === 1
                  ? { href: `/tournaments/${t.id}`, external: false, label: actionLabel(t.registration_status === 'open' && t.status !== 'completed') }
                  : t.link ? { href: t.link, external: true, label: ORGANIZER_SITE_WORDS } : null}
                onSelect={() => onSelect(t)}
                selected={isSelected}
                rowKey={key}
                className="border-b border-border last:border-b-0"
              >
                {/* The state in words under the line, as the list always said it: under the new look the dot with its words for an LCA event
                    that is not over; in today's look the Open pill for an event whose registration is open. */}
                {t.is_lca === 1 && t.status !== 'completed' && FEATURES.newLook && (isCancelled(t.cancelled_at) ? <CancelledTag className="mt-1.5" /> : <StatusDot regStatus={t.registration_status} className="mt-1.5" />)}
                {t.is_lca === 1 && t.registration_status === 'open' && !FEATURES.newLook && (
                  <OpenPill className="mt-1.5 inline-block" />
                )}
              </EventRow>
            ) : (
            <button
              type="button"
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => onSelect(t)}
              className={cn(
                'grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-start gap-x-3.5 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/30',
                isSelected && 'border-l-2 border-l-lca-gold bg-lca-gold/5 pl-[14px]',
              )}
            >
              <div className="row-span-2 pt-0.5 text-center">
                <div className="text-lg font-semibold leading-none tabular-nums text-ink">{dayNum}</div>
                <div className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{dayName}</div>
              </div>
              <div className="col-start-2 min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span
                    className="size-1.5 flex-shrink-0 -translate-y-0.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <p className="line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground">{t.name}</p>
                  {FEATURES.externalTags && t.is_lca === 0 && (
                    <span className="flex-shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      Ext
                    </span>
                  )}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-muted-foreground">
                  {place && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3 flex-shrink-0" aria-hidden="true" />
                      {place}
                    </span>
                  )}
                  {host && <span className="truncate">{host}</span>}
                  {t.entry_fee != null && <span>{t.entry_fee > 0 ? `$${t.entry_fee}` : 'Free'}</span>}
                  {spots && <span>{spots}</span>}
                </p>
              </div>
              {/* Under the new look the dot says its state in words: beside the name from 640 pixels, under the town on a
                  phone. In today's look the Open pill marks an event whose registration is open, as the calendar's list did. */}
              {t.is_lca === 1 && t.status !== 'completed' && FEATURES.newLook && (
                isCancelled(t.cancelled_at) ? <CancelledTag className="col-start-2 row-start-2 mt-1.5 justify-self-start sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:mt-0.5" /> : <StatusDot
                  regStatus={t.registration_status}
                  className="col-start-2 row-start-2 mt-1.5 justify-self-start sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:mt-0.5"
                />
              )}
              {t.is_lca === 1 && t.registration_status === 'open' && !FEATURES.newLook && (
                <OpenPill className="col-start-3 row-start-1 mt-0.5 flex-shrink-0" />
              )}
            </button>
            )}
          </Fragment>
        )
      })}
    </div>
  )
}
