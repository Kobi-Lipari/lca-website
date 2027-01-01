// src/areas/events/components/discovery/EventsDiscovery.tsx
//
// The new Tournaments page (WS04, behind newTournaments): one list with four
// views. The page band holds the one search-and-filter line, which ends in the
// view buttons (and the Results button while Site settings show it); under it
// the view, with the rail or the preview in one 400px column beside it at 1280px
// and wider. Every choice lives in the address bar, so back and forward
// restore it and the address is the link: there is no "Copy link" control.
// On a phone (under 640 pixels, W21) the list is the page: the header says how many are coming up, a row opens
// in place (one at a time; tapping it again closes it; the address keeps it, so a shared link opens it), the Calendar
// is a month with the chosen day's events under it, and there is no pane or drawer. Keyboard: J and K move through the rows, Esc closes the preview and returns
// the rail. The filters keep decision 120's x button on each filter in force.
import { LoadNotice } from '@/components/LoadNotice'
import { SLOW_WORDS, useSlow } from '@/hooks/useSlow'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { usePageMeta } from '@/hooks/usePageTitle'
import { useResultsButton } from '@/lib/siteSettings'
import { usePhoneScreen } from '@/hooks/useWideScreen'
import { STATE_OPTIONS } from '@/areas/events/tournamentFilters'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { apiQueryString, centralDay, type View } from '@domain/events/discovery'
import type { EventRow } from '@domain/contracts'
import { MyEntriesContext, useMyEntryMarks } from '@/areas/events/myEntries'
import { CalendarView } from './CalendarView'
import { FilterBar } from './FilterBar'
import { FeedBlock } from './FeedBlock'
import { EmptyWeekend } from './EmptyWeekend'
import { ListView } from './ListView'
import { MapView } from './MapView'
import { PreviewPane } from './PreviewPane'
import { Rail } from './Rail'
import { RowDetails } from './RowDetails'
import { TableView } from './TableView'
import { eventKey, feedAddress } from './eventsView'
import { allPageFiltersOff, keepsRow, needsOutsideStates, pageQueryString, parsePageQuery, type PageQuery } from './pageQuery'
import { useEvents } from './useEvents'
import { rowFocusTarget } from './rowFocus'
import { LoadingList } from '@/components/layout/LoadingRows'

const VIEW_WORDS: Record<View, string> = { list: 'list', calendar: 'calendar', map: 'map', table: 'table' }

/** What the page holds while the first answer comes: the shape of the list, so nothing moves when it arrives. */
function LoadingBody() {
  return (
    <div role="status" className="space-y-2" aria-label="Loading tournaments">
      <p className="sr-only">Loading tournaments…</p>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} aria-hidden="true" className="flex min-h-24 items-start gap-3 rounded-lg border border-hairline bg-surface px-3 py-3">
          <div className="size-16 flex-none rounded-lg bg-surface-2" />
          <div className="min-w-0 flex-1 space-y-2 pt-1">
            <div className="h-5 w-2/3 rounded bg-surface-2" />
            <div className="h-4 w-1/2 rounded bg-surface-2" />
            <div className="h-4 w-1/3 rounded bg-surface-2" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** The page when no tournament is to be listed: plain words, and the next step. */
function EmptyBody({ narrowed, results, onClear }: { narrowed: boolean; results: boolean; onClear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-hairline bg-surface px-4 py-12 text-center">
      <p className="text-base font-semibold text-ink">
        {narrowed ? 'No tournaments match these filters.' : results ? 'No past tournaments are listed yet.' : 'No upcoming tournaments are listed yet.'}
      </p>
      {narrowed ? (
        <>
          <p className="max-w-md text-sm text-ink-muted">Try another date or type, or take the filters off to see every tournament.</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={onClear}>Clear filters</Button>
        </>
      ) : (
        <p className="max-w-md text-sm text-ink-muted">
          {results ? 'Finished tournaments appear here.' : 'New tournaments are added as organizers announce them. Check back soon.'}
        </p>
      )}
    </div>
  )
}

export function EventsDiscovery() {
  usePageMeta('tournaments')
  const phone = usePhoneScreen()
  const myEntries = useMyEntryMarks()
  const [params, setParams] = useSearchParams()
  const page = useMemo(() => parsePageQuery(params), [params])
  const query = page.events
  const resultsOn = useResultsButton()
  const filters = page.filters
  // The day the Results tab reaches back from; read once, so the request does not change under the page.
  const [todayDay] = useState(() => centralDay(Date.now()))
  const answer = useEvents(apiQueryString(query, todayDay), needsOutsideStates(filters.state) ? query : null)
  const { loading, error } = answer
  const [slow, restartSlow] = useSlow(loading)
  const rows = useMemo(() => {
    const found = answer.rows.filter((r) => keepsRow(r, filters, query.q))
    // Finished events are listed latest first.
    return query.tab === 'results' ? [...found].reverse() : found
  }, [answer.rows, filters, query.q, query.tab])

  const selected = rows.find((r) => eventKey(r) === query.event) ?? null
  const selectedKey = selected ? eventKey(selected) : null
  const view: View = query.view
  // A phone opens a row in place in the List and the Calendar; the Table and the Map keep the panel they draw.
  const inPlace = phone && (view === 'list' || view === 'calendar')

  const goPage = useCallback((next: PageQuery, replace = false) => {
    setParams(new URLSearchParams(pageQueryString(next)), { replace })
  }, [setParams])
  const go = useCallback((next: typeof query, replace = false) => goPage({ events: next, filters }, replace), [goPage, filters])

  const select = useCallback((row: EventRow | null) => {
    // On a phone the row opens in place and the same tap closes it; the focus stays on the row.
    if (inPlace) {
      go({ ...query, event: row && eventKey(row) !== query.event ? eventKey(row) : null })
      return
    }
    go({ ...query, event: row ? eventKey(row) : null })
    if (row) requestAnimationFrame(() => document.getElementById('preview-name')?.focus())
  }, [go, query, inPlace])

  const close = useCallback(() => {
    const key = selectedKey
    go({ ...query, event: null })
    // Focus returns to the row the preview was opened from.
    requestAnimationFrame(() => (key ? rowFocusTarget(key) : null)?.focus())
  }, [go, query, selectedKey])

  // The row the keys last moved to, kept apart from the address so two presses in one breath step twice.
  const movedTo = useRef<string | null>(null)
  useEffect(() => { movedTo.current = selectedKey }, [selectedKey])

  // J and K move through the rows, Esc closes the preview. Typing in a field is left alone.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Escape' && selectedKey) { close(); return }
      if ((e.key !== 'j' && e.key !== 'k') || query.view === 'map') return
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      // The calendar's list starts at the month on show, so the keys move through what is drawn.
      const drawn = query.view === 'calendar' ? rows.filter((r) => document.querySelector(`[data-event-row="${eventKey(r)}"]`)) : rows
      if (drawn.length === 0) return
      const at = drawn.findIndex((r) => eventKey(r) === movedTo.current)
      const next = drawn[Math.max(0, Math.min(drawn.length - 1, at + (e.key === 'j' ? 1 : -1)))]
      if (next) {
        e.preventDefault()
        movedTo.current = eventKey(next)
        go({ ...query, event: eventKey(next) }, true)
        requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-event-row="${eventKey(next)}"]`)?.scrollIntoView?.({ block: 'nearest' }))
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [rows, selectedKey, query, close, go])

  // A shared link that names an event opens it, and a phone scrolls it into view once.
  const scrolledTo = useRef<string | null>(null)
  useEffect(() => {
    if (!inPlace || !selectedKey || scrolledTo.current !== null) return
    scrolledTo.current = selectedKey
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-event-row="${selectedKey}"]`)?.scrollIntoView?.({ block: 'start' }))
  }, [inPlace, selectedKey])

  // A list that failed counts nothing: "0 coming up" would say there are none.
  // An event finished today stays in the list, and is not counted as coming up.
  const counted = query.tab === 'results' ? rows.length : rows.filter((r) => r.status !== 'completed').length
  const count = error || (loading && answer.rows.length === 0) ? null : counted
  const openInPlace = inPlace ? (row: EventRow, id: string) => <RowDetails row={row} id={id} /> : undefined
  // The phone's header line: "12 coming up in Louisiana", or what the filters narrow it to.
  const whereWords = filters.region ?? (filters.state === 'all' ? '' : STATE_OPTIONS.find((o) => o.value === filters.state)?.label ?? '')
  const otherFilters = query.q !== '' || query.when !== 'any' || query.type !== null || filters.city !== '' || filters.type !== 'all' || filters.lcaOnly || filters.partnerOnly || filters.rated || filters.here
  const countLine = count === null
    ? '\u00a0'
    : query.tab === 'results'
      ? `${count} finished${whereWords ? ` in ${whereWords}` : ''}`
      : `${count} ${otherFilters ? (count === 1 ? 'tournament matches' : 'tournaments match') : 'coming up'}${whereWords ? ` in ${whereWords}` : ''}`
  const fitKey = JSON.stringify({ ...page, events: { ...query, event: null, view: null } })
  const preview = selected && !inPlace ? <PreviewPane row={selected} onClose={close} backTo={VIEW_WORDS[view]} /> : null
  // The right-hand column (the info cards or the preview, then the calendar feed) is drawn on the List and Table
  // views, and only from 1280 pixels, where they keep a comfortable width (the Table is four columns, to fit the
  // 680 pixels beside it). The Calendar has a month beside its list, and the Map has its own list: there the blocks
  // stay below, and a picked event opens as a panel.
  const sidePane = !inPlace && (query.view === 'list' || query.view === 'table') && (query.tab === 'upcoming' || selected)
  const overlayPreview = !inPlace && query.view === 'calendar' && selected
  const narrowed = pageQueryString({ events: { ...query, tab: 'upcoming', view: 'list', sort: 'soonest', event: null }, filters }) !== ''
  const clearAll = () => goPage(allPageFiltersOff(page))
  const firstLoad = loading && answer.rows.length === 0
  // The calendar feed holds what the server can filter: the days, the type and one state. With a town, a region,
  // "LCA hosted only", rated or the search words in force it would hold more than the list, so no link is offered.
  const feedFilters = filters.city === '' && filters.region === null && filters.type === 'all' && !filters.lcaOnly && !filters.partnerOnly && !filters.rated && !filters.here && query.q === ''
  const oneState = /^[A-Z]{2}$/.test(filters.state)
  const feedText = (() => {
    const text = new URLSearchParams(apiQueryString(query, todayDay))
    if (oneState) text.set('state', filters.state)
    const joined = text.toString()
    return joined ? `?${joined}` : ''
  })()
  const feedHref = query.tab === 'upcoming' && feedFilters && oneState ? feedAddress(feedText, window.location.host) : null

  return (
    <MyEntriesContext.Provider value={myEntries}>
      <PageHero photo="tournaments"
        title={PAGES.tournaments.name}
        trail={pageTrail('tournaments')}
        subtitle={
          phone
            ? <span data-slot="tournaments-count" role="status" className="text-white/90">{countLine}</span>
            : 'LCA events and Gulf South tournaments from outside organizers, in one list.'
        }
      >
        <FilterBar page={page} onChange={(next) => goPage({ ...next, events: { ...next.events, event: null } })} count={count} hasLca={answer.rows.some((r) => r.source === 'lca')} q={query.q} onQ={(q) => go({ ...query, q }, true)} onView={(view) => go({ ...query, view })} resultsOn={resultsOn} />
      </PageHero>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6" aria-busy={loading}>
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border border-hairline bg-surface px-4 py-12 text-center">
            <p className="text-base font-semibold text-ink">The tournaments could not be loaded.</p>
            <p className="max-w-md text-sm text-ink-muted">Check your connection and try again. If it keeps happening, the list may be down for a few minutes.</p>
            <Button type="button" variant="outline" className="min-h-11" onClick={answer.retry}>Try again</Button>
          </div>
        ) : (
          <>
            {slow && <LoadNotice words={SLOW_WORDS} onRetry={() => { restartSlow(); answer.retry() }} className="mt-4" />}
            <div data-slot="tournament-list" className={sidePane ? 'mt-4 grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]' : 'mt-4'}>
              <div className="min-w-0">
                {firstLoad ? (
                  <LoadingList words="Loading tournaments…" count={5} rowClass="h-24"><LoadingBody /></LoadingList>
                ) : rows.length === 0 && query.when === 'weekend' && query.tab === 'upcoming' ? (
                  <EmptyWeekend query={apiQueryString({ ...query, when: 'any' }, todayDay)} keeps={(r) => keepsRow(r, filters, query.q)} onClear={clearAll} />
                ) : rows.length === 0 ? (
                  <EmptyBody narrowed={narrowed} results={query.tab === 'results'} onClear={clearAll} />
                ) : view === 'calendar' && query.tab === 'upcoming' ? (
                  <CalendarView rows={rows} today={answer.today} selectedKey={selectedKey} onSelect={select} phone={inPlace} renderOpen={openInPlace} />
                ) : view === 'map' && query.tab === 'upcoming' ? (
                  <MapView rows={rows} frameState={filters.state === 'all' || filters.state === 'out-of-state' ? null : filters.state} fitKey={fitKey} selectedKey={selectedKey} onSelect={select} details={preview} onClearFilters={clearAll} />
                ) : view === 'table' && query.tab === 'upcoming' ? (
                  <TableView rows={rows} selectedKey={selectedKey} onSelect={select} sort={query.sort} onSort={(sort) => go({ ...query, sort })} />
                ) : (
                  <ListView rows={rows} selectedKey={selectedKey} onSelect={select} renderOpen={openInPlace} />
                )}
              </div>
              {sidePane && (
                <div
                  className={
                    selected
                      ? 'fixed inset-0 z-40 overflow-y-auto bg-background p-3 sm:left-auto sm:w-[26rem] sm:border-l-2 sm:border-ink sm:shadow-[-12px_0_32px_-6px_rgb(0_0_0/0.28)] xl:static xl:z-auto xl:w-auto xl:overflow-visible xl:border-l-0 xl:bg-transparent xl:p-0 xl:shadow-none'
                      : 'hidden xl:block'
                  }
                >
                  {preview ?? <Rail resultsOn={resultsOn} />}
                  {feedHref && <div className="mt-4 hidden xl:block"><FeedBlock href={feedHref} /></div>}
                </div>
              )}
            </div>
            {/* Below the list wherever the column is not drawn: phones and tablets, the Table, the Calendar and the Map. */}
            {feedHref && <div className={sidePane ? 'mt-6 xl:hidden' : 'mt-6'}><FeedBlock href={feedHref} /></div>}
            {overlayPreview && (
              <div className="fixed inset-0 z-40 overflow-y-auto bg-background p-3 sm:left-auto sm:w-[26rem] sm:border-l-2 sm:border-ink sm:shadow-[-12px_0_32px_-6px_rgb(0_0_0/0.28)]">{preview}</div>
            )}
          </>
        )}
      </div>
    </MyEntriesContext.Provider>
  )
}
