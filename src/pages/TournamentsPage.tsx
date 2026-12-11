// src/pages/TournamentsPage.tsx
import { Suspense, lazy, useCallback, useMemo, useRef, useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Calendar, CalendarDays, Map as MapIcon, MapPin, Shapes, Trophy, Clock, Building2, ExternalLink, Globe, Search, Users, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { FilterDropdown } from '@/components/FilterDropdown'
import { RegistrationReminderButton } from '@/areas/registration/components/RegistrationReminderButton'
import { useFinishProfileFirst } from '@/components/auth/useFinishProfileFirst'
import { MiniCalendar } from '@/areas/events/components/MiniCalendar'
import { AgendaList } from '@/areas/events/components/AgendaList'
import { EventsDiscovery } from '@/areas/events/components/discovery/EventsDiscovery'
import { getClearinghouse } from '@/areas/events/api'
import { formatDate, isPastTournament, registrationSummary, type UnifiedTournament } from '@/areas/events/clearinghouse'
import {
  STATE_OPTIONS, TYPE_OPTIONS, WHEN_OPTIONS, activeFilters, allFiltersOff, centralToday, eventDays, hasActiveFilters, matchesAllButState,
  matchesState, withoutFilter, parseTournamentQuery, tournamentQueryString, type StateFilter, type TournamentQuery,
} from '@/areas/events/tournamentFilters'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'
import { LCA } from '@/lib/brand'
import { FEATURES } from '@/lib/features'

// ── Types ─────────────────────────────────────────────────────────────────────

type RightSelection =
  | { kind: 'lca' }
  | { kind: 'club'; clubId: string }
  | { kind: 'other-la' }
  | { kind: 'out-of-state' }
  | null

// ── Constants ─────────────────────────────────────────────────────────────────

const LCA_GOLD = LCA.gold

/** The states the map can frame when the State filter names one. */
const FRAMED_STATES = new Set<StateFilter>(['LA', 'MS', 'AL', 'TX', 'FL'])

/** The Map view, fetched only when it is first opened (decision 116), so the Calendar view never loads the map's outlines. */
const TournamentMap = lazy(() => import('@/areas/events/components/TournamentMap'))

// ── Detail panes ──────────────────────────────────────────────────────────────

/**
 * The details' type and spacing: the Calendar view's small panel as it is, and
 * the Map view's larger one (decision 120), whose body is 16 pixels or more,
 * its name a clear heading and its buttons 44 pixels tall.
 */
const PANE = {
  small: {
    pad: 'p-4', name: 'mb-3 text-[15px] font-semibold leading-snug', rows: 'space-y-2', row: 'gap-2 text-xs', icon: 'size-3.5', chip: 'px-2 py-0.5 text-[11px]',
    note: 'text-xs', button: 'text-xs', gap: 'mt-3',
  },
  large: {
    pad: 'p-5 sm:p-6', name: 'mb-4 text-xl font-bold leading-snug sm:text-2xl', rows: 'space-y-3', row: 'gap-2.5 text-base', icon: 'size-4', chip: 'px-2.5 py-1 text-sm',
    note: 'text-base', button: 'text-base', gap: 'mt-4',
  },
} as const

type PaneSize = keyof typeof PANE

// ── LCA Detail pane ───────────────────────────────────────────────────────────

function LCADetailPane({ t, size = 'small' }: { t: UnifiedTournament; size?: PaneSize }) {
  const finishProfile = useFinishProfileFirst()
  const color = t.club_color || LCA_GOLD
  const regOpen = t.registration_status === 'open'
  const isPast = t.status === 'completed'
  const sections = t.sections ?? []
  const z = PANE[size]
  const large = size === 'large'

  return (
    <div className={z.pad}>
      <h3 className={z.name}>
        <Link to={`/tournaments/${t.id}`} className="-my-3 block w-fit py-3 text-ink hover:underline transition-colors">
          {t.name}
        </Link>
      </h3>
      <div className={z.rows}>
        <div className={cn('flex items-center text-muted-foreground', z.row)}>
          <Calendar className={cn('flex-shrink-0 text-gold-ink', z.icon)} />
          {formatDate(t.start_date)}
        </div>
        {t.city && (
          <div className={cn('flex items-center text-muted-foreground', z.row)}>
            <MapPin className={cn('flex-shrink-0 text-gold-ink', z.icon)} />
            {t.city}
          </div>
        )}
        {t.time_control && (
          <div className={cn('flex items-center text-muted-foreground', z.row)}>
            <Clock className={cn('flex-shrink-0 text-gold-ink', z.icon)} />
            {t.time_control}
          </div>
        )}
        <div className={cn('flex items-center text-muted-foreground', z.row)}>
          <Building2 className={cn('flex-shrink-0 text-gold-ink', z.icon)} />
          <span className="flex items-center gap-1.5">
            <span className={cn('rounded-full', large ? 'size-2.5' : 'size-1.5')} style={{ backgroundColor: color }} />
            {t.club_name ?? 'LCA event'}
          </span>
        </div>
      </div>
      {sections.length > 0 && (
        <div className={cn('flex flex-wrap gap-1.5', z.gap)}>
          {sections.map(s => {
            const name = s.name
            return (
              <span key={name} className={cn('rounded-full border border-ink/20 bg-ink/8 font-medium text-ink', z.chip)}>
                {name}
              </span>
            )
          })}
          {t.is_rated === 1 && (
            <span className={cn('rounded-full border border-info-200 bg-info-50 font-medium text-info-800', z.chip)}>
              US Chess Rated
            </span>
          )}
        </div>
      )}
      {t.entry_fee != null && (
        <p className={cn(z.gap, z.note, large ? 'font-medium text-foreground' : 'text-muted-foreground')}>${t.entry_fee} entry</p>
      )}
      {regOpen && !isPast && <p className={cn('mt-0.5 font-medium text-ok-600', z.note)}>Registration open</p>}
      {registrationSummary(t) && (
        <p className={cn('mt-0.5 flex items-center gap-1.5 text-muted-foreground', z.note)}>
          <Users className={cn(z.icon, 'text-gold-ink')} /> {registrationSummary(t)}
        </p>
      )}
      <div className={cn('flex flex-wrap items-center gap-2', large ? 'mt-5' : 'mt-3.5')}>
        {regOpen && !isPast && (
          <Button asChild size={large ? 'default' : 'sm'} className={cn('min-h-11 bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90', z.button)}>
            <Link to={`/tournaments/${t.id}`}>Register</Link>
          </Button>
        )}
        <Button asChild size={large ? 'default' : 'sm'} variant="outline" className={cn('min-h-11', z.button)}>
          <Link to={`/tournaments/${t.id}`}>
            {isPast ? 'View results' : 'Full details'}
          </Link>
        </Button>
        {!regOpen && !isPast && <RegistrationReminderButton tournamentId={t.id} finishProfile={finishProfile} />}
      </div>
    </div>
  )
}

// ── External detail pane ──────────────────────────────────────────────────────

function ExternalDetailPane({ t, size = 'small' }: { t: UnifiedTournament; size?: PaneSize }) {
  const z = PANE[size]
  const large = size === 'large'
  return (
    <div className={z.pad}>
      <div className="mb-2 flex items-center gap-1.5">
        {FEATURES.externalTags && (
          <span className={cn('rounded-full border border-border px-1.5 py-0.5 text-muted-foreground', large ? 'text-xs' : 'text-[10px]')}>External</span>
        )}
        {t.state && t.state !== 'LA' && (
          <span className={cn('rounded-full border border-border px-1.5 py-0.5 text-muted-foreground', large ? 'text-xs' : 'text-[10px]')}>{t.state}</span>
        )}
      </div>
      <h3 className={cn(z.name, 'text-ink')}>{t.name}</h3>
      <div className={z.rows}>
        <div className={cn('flex items-center text-muted-foreground', z.row)}>
          <Calendar className={cn('flex-shrink-0 text-gold-ink', z.icon)} />
          {formatDate(t.start_date)}
          {t.end_date && t.end_date !== t.start_date ? ` to ${formatDate(t.end_date)}` : ''}
        </div>
        {(t.venue || t.city) && (
          <div className={cn('flex items-center text-muted-foreground', z.row)}>
            <MapPin className={cn('flex-shrink-0 text-gold-ink', z.icon)} />
            {t.venue ?? t.city}{t.state ? `, ${t.state}` : ''}
          </div>
        )}
        {t.organizer && (
          <div className={cn('flex items-center text-muted-foreground', z.row)}>
            <Users className={cn('flex-shrink-0 text-gold-ink', z.icon)} />
            {t.organizer}
          </div>
        )}
        {t.rating_system && (
          <div className={cn('flex items-center text-muted-foreground', z.row)}>
            <Trophy className={cn('flex-shrink-0 text-gold-ink', z.icon)} />
            {t.rating_system}
            {t.eligibility && t.eligibility !== 'All ages' ? ` · ${t.eligibility}` : ''}
          </div>
        )}
        {t.contact && (
          <div className={cn('flex items-start text-muted-foreground', z.row)}>
            <Globe className={cn('mt-0.5 flex-shrink-0 text-gold-ink', z.icon)} />
            <span className="break-all">{t.contact}</span>
          </div>
        )}
      </div>
      {t.link && (
        <div className={large ? 'mt-5' : 'mt-3.5'}>
          <Button asChild size={large ? 'default' : 'sm'} className={cn('min-h-11 bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90', z.button)}>
            <a href={t.link} target="_blank" rel="noopener noreferrer">
              <ExternalLink className={cn('mr-1.5', large ? 'size-4' : 'size-3')} />
              Register / Details
            </a>
          </Button>
        </div>
      )}
    </div>
  )
}

// ── Right column ──────────────────────────────────────────────────────────────

interface RightColumnProps {
  lcaClubs: Map<string, { name: string; color: string; count: number }>
  lcaDirectCount: number
  selection: RightSelection
  onSelect: (s: RightSelection) => void
  otherLaCount: number
  outOfStateCount: number
}

function RightColumn({ lcaClubs, lcaDirectCount, selection, onSelect, otherLaCount, outOfStateCount }: RightColumnProps) {
  function isSelected(s: RightSelection): boolean {
    if (!selection || !s) return false
    if (selection.kind !== s.kind) return false
    if (selection.kind === 'club' && s.kind === 'club') return selection.clubId === s.clubId
    return true
  }

  function toggle(s: RightSelection) {
    onSelect(isSelected(s) ? null : s)
  }

  const rowClass = (s: RightSelection) => cn(
    'flex w-full items-center gap-2.5 border-b border-border px-3 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/30',
    isSelected(s) && 'border-l-2 border-l-lca-gold bg-lca-gold/5 pl-[10px]',
  )

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between border-b border-border bg-muted/20 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Building2 className="size-3.5 text-gold-ink" />
          <span className="text-xs font-semibold text-foreground">By organizer</span>
        </div>
        <span className="text-[11px] text-muted-foreground">click to filter</span>
      </div>

      <div className="flex-1">
        {(lcaClubs.size > 0 || lcaDirectCount > 0) && (
          <>
            <div className="bg-muted/30 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              LCA Clubs
            </div>
            {lcaDirectCount > 0 && (
              <button type="button" aria-pressed={isSelected({ kind: 'lca' })} onClick={() => toggle({ kind: 'lca' })} className={rowClass({ kind: 'lca' })}>
                <span className="mt-0.5 size-2 flex-shrink-0 self-start rounded-full" style={{ backgroundColor: LCA_GOLD }} />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-foreground">LCA direct events</p>
                  <p className="text-[11px] text-muted-foreground">{lcaDirectCount} {lcaDirectCount === 1 ? 'tournament' : 'tournaments'}</p>
                </div>
              </button>
            )}
            {[...lcaClubs.entries()].map(([clubId, club]) => (
              <button key={clubId} type="button" aria-pressed={isSelected({ kind: 'club', clubId })} onClick={() => toggle({ kind: 'club', clubId })} className={rowClass({ kind: 'club', clubId })}>
                <span className="mt-0.5 size-2 flex-shrink-0 self-start rounded-full" style={{ backgroundColor: club.color }} />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-foreground">{club.name}</p>
                  <p className="text-[11px] text-muted-foreground">{club.count} {club.count === 1 ? 'tournament' : 'tournaments'}</p>
                </div>
              </button>
            ))}
          </>
        )}

        {otherLaCount > 0 && (
          <>
            <div className="bg-muted/30 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Louisiana (External)
            </div>
            <button type="button" aria-pressed={isSelected({ kind: 'other-la' })} onClick={() => toggle({ kind: 'other-la' })} className={rowClass({ kind: 'other-la' })}>
              <span className="mt-0.5 size-2 flex-shrink-0 self-start rounded-full bg-slate-400" />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-foreground">Other (Louisiana)</p>
                <p className="text-[11px] text-muted-foreground">{otherLaCount} tournaments</p>
              </div>
            </button>
          </>
        )}

        {outOfStateCount > 0 && (
          <>
            <div className="bg-muted/30 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Regional
            </div>
            <button type="button" aria-pressed={isSelected({ kind: 'out-of-state' })} onClick={() => toggle({ kind: 'out-of-state' })} className={rowClass({ kind: 'out-of-state' })}>
              <span className="mt-0.5 size-2 flex-shrink-0 self-start rounded-full bg-slate-500" />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-foreground">Out of State</p>
                <p className="text-[11px] text-muted-foreground">{outOfStateCount} tournaments</p>
              </div>
            </button>
          </>
        )}
      </div>
    </div>
  )
}
// ── Main page ─────────────────────────────────────────────────────────────────

/**
 * The view switch's classes. The switch is one bold, full-word control
 * rather than icon-only pills, so it reads as "how you're viewing this"
 * rather than as one more filter.
 */
const VIEW_BUTTON = 'flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold transition-colors sm:px-3'
const VIEW_ON = 'bg-lca-gold text-brand-navy'
const VIEW_OFF = 'text-white/70 hover:text-white'

/** A month on the calendar, and the filters it was chosen under. */
interface CalendarPick {
  filters: string
  year: number
  month: number
  day: number | null
}

/** The year and month (0 to 11) of a "YYYY-MM-DD" day. */
function monthOf(day: string): { year: number; month: number } {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) - 1 }
}

/** The page while the events load: the shape of the view to come, in quiet blocks. */
function LoadingBody({ view }: { view: TournamentQuery['view'] }) {
  // Still: nothing on the site pulses or moves by itself.
  const block = 'rounded-xl border border-border bg-muted/70'
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8" aria-busy="true">
      <p className="sr-only" role="status">Loading tournaments…</p>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]" aria-hidden="true">
        <div className={cn(block, view === 'map' ? 'h-[480px] lg:h-[600px]' : 'h-[420px] lg:h-[560px]')} />
        <div className="flex flex-col gap-6">
          <div className={cn(block, 'h-72')} />
          <div className={cn(block, 'h-56')} />
        </div>
      </div>
    </div>
  )
}

/**
 * /tournaments. With newTournaments on, the new list with its four views (WS04, src/areas/events/components/discovery);
 * with it off, today's page below, unchanged, until the switch is turned on and today's page is removed.
 */
export function TournamentsPage() {
  return FEATURES.newTournaments ? <EventsDiscovery /> : <TodaysTournamentsPage />
}

function TodaysTournamentsPage() {
  usePageTitle('Tournaments')

  const [tournaments, setTournaments] = useState<UnifiedTournament[]>([])
  const [pastTournaments, setPastTournaments] = useState<UnifiedTournament[]>([])
  const [pastLoaded, setPastLoaded] = useState(false)
  const pastFetchStarted = useRef(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // The filters live in the address (decision 116), so a view can be shared
  // and Back steps back through them. A choice in a menu or the view switch
  // adds a step to the history; the search box's words replace the address
  // as they are typed, so Back does not step through every letter.
  const [searchParams, setSearchParams] = useSearchParams()
  const query = useMemo(() => parseTournamentQuery(searchParams), [searchParams])
  const [rightSelection, setRightSelection] = useState<RightSelection>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [calendarPick, setCalendarPick] = useState<CalendarPick | null>(null)

  const setQuery = useCallback((next: TournamentQuery, replace = false) => {
    setSearchParams(new URLSearchParams(tournamentQueryString(next).slice(1)), { replace })
  }, [setSearchParams])

  /** Changes filters, starting the details afresh. Switching the view keeps the event shown. */
  function update(patch: Partial<TournamentQuery>, replace = false) {
    setQuery({ ...query, ...patch }, replace)
    setSelectedId(null)
  }

  const filtersActive = hasActiveFilters(query) || rightSelection !== null
  const filtersInForce = activeFilters(query, FEATURES.tournamentQuickFilters).length

  /** Every filter off, State included (decision 120): what "Clear all" and the map's "Clear filters" do. */
  function clearFilters() {
    setQuery(allFiltersOff(query))
    setRightSelection(null)
    setSelectedId(null)
  }

  const detailRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    getClearinghouse(true)
      .then((d) => setTournaments(d.tournaments ?? []))
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  // Past tournaments are read the first time "Past tournaments" is chosen.
  const past = query.when === 'past'
  useEffect(() => {
    if (!past || pastFetchStarted.current) return
    pastFetchStarted.current = true
    getClearinghouse(false)
      .then((d) => {
        const done = (d.tournaments ?? [])
          .filter(isPastTournament)
          .sort((a, b) => (b.start_date ?? '').localeCompare(a.start_date ?? ''))
        setPastTournaments(done)
        setPastLoaded(true)
      })
      .catch(() => { setPastTournaments([]); setPastLoaded(true) })
  }, [past])

  // ── Sync state filter ↔ organizer column ──────────────────────────────────

  function handleState(state: StateFilter) {
    update({ state })
    if (state === 'out-of-state' || (state !== 'LA' && state !== 'all')) {
      setRightSelection({ kind: 'out-of-state' })
    } else if (state === 'LA') {
      if (rightSelection?.kind === 'out-of-state') setRightSelection(null)
    } else {
      setRightSelection(null)
    }
  }

  function handleRightSelection(s: RightSelection) {
    setRightSelection(s)
    setSelectedId(null)
    if (!s) return
    update({ state: s.kind === 'out-of-state' ? 'out-of-state' : 'LA' })
  }

  // ── Derived ───────────────────────────────────────────────────────────────

  const activeSet = past ? pastTournaments : tournaments
  const activeLoading = past ? !pastLoaded : loading
  const nowMs = new Date().getTime()

  // Every filter but the state: what each state's count in the State menu says it would show.
  const beforeState = activeSet.filter(t => matchesAllButState(t, query, nowMs))
  const stateFiltered = beforeState.filter(t => matchesState(t.state, query.state))

  // The organizer column counts what the state keeps, whatever the other filters.
  const inState = activeSet.filter(t => matchesState(t.state, query.state))
  const lcaClubs = new Map<string, { name: string; color: string; count: number }>()
  let lcaDirectCount = 0
  for (const t of inState) {
    if (t.is_lca !== 1) continue
    if (!t.club_id) { lcaDirectCount++; continue }
    if (!lcaClubs.has(t.club_id)) {
      lcaClubs.set(t.club_id, { name: t.club_name ?? 'Unknown club', color: t.club_color || LCA_GOLD, count: 0 })
    }
    lcaClubs.get(t.club_id)!.count++
  }
  const otherLaCount = inState.filter(t => t.is_lca === 0 && t.state === 'LA').length
  const outOfStateCount = inState.filter(t => t.state !== 'LA').length

  const filtered = stateFiltered.filter(t => {
    if (!rightSelection) return true
    if (rightSelection.kind === 'lca') return t.is_lca === 1 && !t.club_id
    if (rightSelection.kind === 'club') return t.club_id === rightSelection.clubId
    if (rightSelection.kind === 'other-la') return t.is_lca === 0 && t.state === 'LA'
    return t.state !== 'LA'
  })

  const keyOf = (t: UnifiedTournament) => `${t.source}-${t.id}`
  // Until one is picked, the details show the first event in date order (the latest, for past events).
  const byDate = [...filtered].sort((a, b) => (past ? -1 : 1) * (a.start_date ?? '').localeCompare(b.start_date ?? ''))

  // The filters as one string: the map frames the events again and the calendar starts afresh when it changes.
  const filterKey = `${tournamentQueryString({ ...query, view: 'calendar' })}|${JSON.stringify(rightSelection)}`

  // The calendar shows the month of the first event in the list (the latest, for past events) until a
  // month or a day is picked under the same filters; today's month when nothing matches.
  const firstDay = byDate[0] ? eventDays(byDate[0])?.start ?? '' : ''
  const shown = calendarPick && calendarPick.filters === filterKey
    ? calendarPick
    : { filters: filterKey, ...monthOf(/^\d{4}-\d{2}/.test(firstDay) ? firstDay : centralToday(nowMs)), day: null }
  const inShownMonth = (t: UnifiedTournament) => {
    const d = eventDays(t)
    return d !== null && monthOf(d.start).year === shown.year && monthOf(d.start).month === shown.month
  }
  const agenda = shown.day !== null
    ? filtered.filter(t => inShownMonth(t) && Number(eventDays(t)!.start.slice(8, 10)) === shown.day)
    : filtered
  // A day picked on the calendar narrows the list, and the details follow it to that day's first event.
  const offered = query.view === 'calendar' ? byDate.filter(t => agenda.includes(t)) : byDate
  const selectedKey =
    selectedId && offered.some(t => keyOf(t) === selectedId)
      ? selectedId
      : offered[0] ? keyOf(offered[0]) : null
  const selected = filtered.find(t => keyOf(t) === selectedKey) ?? null

  function moveMonth(by: number) {
    const d = new Date(shown.year, shown.month + by, 1)
    setCalendarPick({ filters: filterKey, year: d.getFullYear(), month: d.getMonth(), day: null })
  }

  function handleSelect(t: UnifiedTournament) {
    setSelectedId(keyOf(t))
    // The calendar follows the event picked from the list to its month.
    const d = eventDays(t)
    if (d && query.view === 'calendar' && shown.day === null) {
      setCalendarPick({ filters: filterKey, ...monthOf(d.start), day: null })
    }
    // On a phone the details stack below the list or the map: bring them into view.
    if (window.innerWidth < 1024) {
      setTimeout(() => {
        detailRef.current?.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
      }, 60)
    }
  }

  const banner = tournaments.find(t => t.is_lca === 1 && t.state === 'LA')

  const typeDisplay = [
    query.type !== 'all' || !query.lcaOnly ? TYPE_OPTIONS.find(o => o.value === query.type)?.label : null,
    query.lcaOnly ? (query.type === 'all' ? 'LCA hosted only' : 'LCA hosted') : null,
  ].filter(Boolean).join(', ')

  const emptyWords = past && activeSet.length === 0 ? 'No past tournaments yet.' : 'No tournaments match these filters.'

  /** The selected tournament's panel: the Calendar view's small one, or the Map view's larger one (decision 120). */
  const detailsFor = (size: PaneSize) => (
    <div ref={detailRef} className="scroll-mt-20 overflow-hidden rounded-xl border border-border bg-card">
      <div className={cn('flex items-center gap-1.5 border-b border-border bg-muted/20', size === 'large' ? 'px-5 py-3 sm:px-6' : 'px-4 py-2.5')}>
        <Trophy className={cn('text-muted-foreground', size === 'large' ? 'size-4' : 'size-3.5')} aria-hidden="true" />
        <h2 className={cn('font-semibold text-foreground', size === 'large' ? 'text-base' : 'text-xs')}>Selected tournament</h2>
      </div>
      {selected ? (
        selected.is_lca === 1
          ? <LCADetailPane t={selected} size={size} />
          : <ExternalDetailPane t={selected} size={size} />
      ) : (
        <p className={cn('text-center text-muted-foreground', size === 'large' ? 'px-5 py-10 text-base' : 'px-4 py-8 text-xs')}>
          {filtered.length === 0 ? 'Nothing to show yet.' : 'Select a tournament to see details.'}
        </p>
      )}
    </div>
  )

  return (
    <div>
      {/* ── Hero ── */}
      <PageHero
        size="compact"
        title="Tournaments" trail={[{ label: 'Home', to: '/' }, { label: 'Tournaments' }]}
        subtitle={<>LCA events and Gulf South regional tournaments, all in one place. <Link to="/champions" className="text-lca-gold hover:underline">State champions →</Link></>}
      >
        <div className="flex flex-wrap items-center gap-2 py-1">
          <div className="relative min-w-0 flex-1 sm:w-44 sm:flex-none lg:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-white/45" aria-hidden="true" />
            <input
              type="search"
              value={query.q}
              onChange={(e) => update({ q: e.target.value }, true)}
              placeholder="Search tournaments…"
              aria-label="Search tournaments"
              className="h-11 w-full rounded-md border border-white/15 bg-white/10 pl-8 pr-9 text-xs text-white placeholder:text-white/45 outline-none transition-colors focus:border-lca-gold/70 [&::-webkit-search-cancel-button]:hidden"
            />
            {query.q && (
              <button
                type="button"
                onClick={() => update({ q: '' }, true)}
                aria-label="Clear search"
                className="absolute right-0 top-0 inline-flex size-11 items-center justify-center text-white/55 hover:text-white/85"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* The view switch: beside the search on a phone, at the far right from 640 pixels. */}
          <div className="flex flex-shrink-0 rounded-lg border border-lca-gold/70 p-0.5 sm:order-last sm:ml-auto" role="group" aria-label="View">
            <button
              type="button"
              aria-pressed={query.view === 'calendar'}
              onClick={() => setQuery({ ...query, view: 'calendar' })}
              className={cn(VIEW_BUTTON, query.view === 'calendar' ? VIEW_ON : VIEW_OFF)}
            >
              <CalendarDays className="size-3.5" aria-hidden="true" /> Calendar
            </button>
            <button
              type="button"
              aria-pressed={query.view === 'map'}
              onClick={() => setQuery({ ...query, view: 'map' })}
              className={cn(VIEW_BUTTON, query.view === 'map' ? VIEW_ON : VIEW_OFF)}
            >
              <MapIcon className="size-3.5" aria-hidden="true" /> Map
            </button>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <FilterDropdown
              on="navy"
              align="left"
              value={query.state}
              onChange={handleState}
              active={query.state !== 'all'}
              onClear={() => handleState('all')}
              clearLabel={`Remove State filter: ${STATE_OPTIONS.find((o) => o.value === query.state)?.label ?? query.state}`}
              icon={<MapPin className="hidden size-3 lg:block" aria-hidden="true" />}
              options={STATE_OPTIONS.map(s => ({
                value: s.value,
                // Each state's count, once the events are in; the bare name while they load.
                label: activeLoading ? s.label : `${s.label} (${beforeState.filter(t => matchesState(t.state, s.value)).length})`,
              }))}
            />
            <FilterDropdown
              on="navy"
              align="left"
              label="When"
              value={query.when}
              onChange={(when) => update({ when })}
              active={query.when !== 'any'}
              onClear={() => update(withoutFilter(query, 'when'))}
              clearLabel={`Remove When filter: ${WHEN_OPTIONS.find((o) => o.value === query.when)?.label ?? query.when}`}
              icon={<Calendar className="hidden size-3 lg:block" aria-hidden="true" />}
              options={WHEN_OPTIONS.map(o => ({ ...o, dividerBefore: o.value === 'past' }))}
            />
            <FilterDropdown
              on="navy"
              align="left"
              label="Type"
              value={query.type}
              onChange={(type) => update({ type })}
              active={query.type !== 'all' || query.lcaOnly || query.rated || query.here}
              onClear={() => update({ type: 'all', lcaOnly: false, rated: false, here: false })}
              clearLabel={`Remove Type filter: ${typeDisplay}`}
              display={typeDisplay}
              icon={<Shapes className="hidden size-3 lg:block" aria-hidden="true" />}
              options={[...TYPE_OPTIONS]}
              toggles={[
                { key: 'lca', label: 'LCA hosted only', checked: query.lcaOnly, onChange: (lcaOnly) => update({ lcaOnly }) },
                // Off for now: see FEATURES.tournamentQuickFilters in src/lib/features.ts.
                ...(FEATURES.tournamentQuickFilters
                  ? [
                      { key: 'rated', label: 'US Chess rated', checked: query.rated, onChange: (rated: boolean) => update({ rated }) },
                      { key: 'here', label: 'Register on this site', checked: query.here, onChange: (here: boolean) => update({ here }) },
                    ]
                  : []),
              ]}
            />
            {/* From two filters in force: one quiet link at the end of the same row, no row of its own. */}
            {filtersInForce >= 2 && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-11 items-center rounded-md px-2 text-xs font-medium text-white/80 underline underline-offset-2 transition-colors hover:text-white"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Each filter in force shows a small x on its own button that takes just it off (decision 120); no row of chips. The count is told to a screen reader. */}
          <p role="status" className="sr-only">{activeLoading ? '' : `Showing ${filtered.length} ${filtered.length === 1 ? 'tournament' : 'tournaments'}`}</p>
        </div>
      </PageHero>

      {/* ── Banner ── */}
      {banner && !past && (
        <div className="flex items-center justify-between border-b border-lca-gold/30 bg-lca-gold/10 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <Calendar className="size-3.5 flex-shrink-0 text-gold-ink" />
            <span className="rounded-full border border-lca-gold/40 bg-lca-gold/18 px-1.5 py-px text-[10px] font-medium text-gold-ink-badge">LCA</span>
            <span className="truncate text-muted-foreground">
              <span className="font-medium text-foreground">{banner.name}</span>
              {' · '}{formatDate(banner.start_date)}
              {banner.city ? ` · ${banner.city}` : ''}
            </span>
          </div>
          <Button asChild size="sm" className="ml-3 min-h-11 flex-shrink-0 bg-lca-gold text-xs font-semibold text-brand-navy hover:bg-lca-gold/90">
            <Link to={`/tournaments/${banner.id}`}>
              {banner.registration_status === 'open' ? 'Register now' : 'View details'}
            </Link>
          </Button>
        </div>
      )}

      {/* ── Body ── */}
      {activeLoading ? (
        <LoadingBody view={query.view} />
      ) : error ? (
        <div className="px-6 py-12 text-center text-sm text-destructive">{error}</div>
      ) : query.view === 'map' ? (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
          <Suspense fallback={<LoadingBody view="map" />}>
            <TournamentMap
              tournaments={filtered}
              frameState={FRAMED_STATES.has(query.state) ? query.state : null}
              fitKey={filterKey}
              selectedKey={selectedKey}
              onSelect={handleSelect}
              details={detailsFor('large')}
              onClearFilters={clearFilters}
            />
          </Suspense>
        </div>
      ) : (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
            {/* The list: the wider left column; first on a phone. */}
            <section aria-labelledby="agenda-heading" className="min-w-0 self-start overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3">
                <div className="min-w-0">
                  <h2 id="agenda-heading" className="text-sm font-semibold text-ink">
                    {past ? 'Past tournaments' : 'Upcoming tournaments'}
                  </h2>
                  <p className="text-xs text-muted-foreground" aria-live="polite">
                    {agenda.length} {agenda.length === 1 ? 'tournament' : 'tournaments'}
                    {shown.day !== null ? ` on ${formatDate(`${shown.year}-${String(shown.month + 1).padStart(2, '0')}-${String(shown.day).padStart(2, '0')}`)}` : ''}
                  </p>
                </div>
                {shown.day !== null ? (
                  <button
                    type="button"
                    onClick={() => setCalendarPick({ ...shown, day: null })}
                    className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" aria-hidden="true" /> Show every date
                  </button>
                ) : (
                  <div className="flex items-center gap-3" aria-hidden="true">
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="size-2 rounded-full bg-lca-gold" /> LCA hosted
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="size-2 rounded-full bg-slate-400" /> External
                    </div>
                  </div>
                )}
              </div>
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
                  <Search className="size-5 text-muted-foreground/50" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">{emptyWords}</p>
                  {filtersActive && (
                    <>
                      <p className="text-xs text-muted-foreground">Try another date range or type, or clear the filters.</p>
                      <Button type="button" variant="outline" size="sm" className="mt-1 min-h-11 text-xs" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    </>
                  )}
                </div>
              ) : (
                <AgendaList
                  tournaments={agenda}
                  order={past ? 'desc' : 'asc'}
                  selectedKey={selectedKey}
                  onSelect={handleSelect}
                  className="max-h-[480px] lg:max-h-[min(720px,calc(100vh-10rem))]"
                />
              )}
            </section>

            {/* The calendar on top, the details under it; below the list on a phone. */}
            <div className="grid min-w-0 grid-cols-1 items-start gap-6 md:grid-cols-2 lg:sticky lg:top-20 lg:flex lg:flex-col lg:items-stretch lg:self-start">
              <MiniCalendar
                year={shown.year}
                month={shown.month}
                eventDays={new Set(filtered.filter(inShownMonth).map(t => Number(eventDays(t)!.start.slice(8, 10))))}
                selectedDay={shown.day}
                markedDay={selected && inShownMonth(selected) ? Number(eventDays(selected)!.start.slice(8, 10)) : null}
                onPrev={() => moveMonth(-1)}
                onNext={() => moveMonth(1)}
                onSelectDay={(day) => setCalendarPick({ ...shown, day: shown.day === day ? null : day })}
              />
              {detailsFor('small')}
              {/* Hidden until clubs can run their own tournaments; turn it
                  back on with FEATURES.clubTournaments in src/lib/features.ts. */}
              {FEATURES.clubTournaments && (
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  <RightColumn
                    lcaClubs={lcaClubs}
                    lcaDirectCount={lcaDirectCount}
                    selection={rightSelection}
                    onSelect={handleRightSelection}
                    otherLaCount={otherLaCount}
                    outOfStateCount={outOfStateCount}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
