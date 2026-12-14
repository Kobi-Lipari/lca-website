// src/areas/events/components/discovery/EventsDiscovery.tsx
//
// The new Tournaments page (WS04, behind newTournaments): one list with four
// views. The page band holds Upcoming · Results, the view switcher and the
// search box; under it the one filter-and-sort line, the info note, and the
// view, with the rail or the preview in one 400px column beside it at 1280px
// and wider. Every choice lives in the address bar, so back and forward
// restore it and the address is the link: there is no "Copy link" control.
// Keyboard: J and K move through the rows, Esc closes the preview and returns
// the rail. The filters keep decision 120's x button on each filter in force.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/usePageTitle'
import { apiQueryString, centralDay, type View } from '@domain/events/discovery'
import type { EventRow } from '@domain/contracts'
import { CalendarView } from './CalendarView'
import { FilterBar } from './FilterBar'
import { InfoNote } from './InfoNote'
import { ListView } from './ListView'
import { MapView } from './MapView'
import { PreviewPane } from './PreviewPane'
import { Rail } from './Rail'
import { TableView } from './TableView'
import { TabSwitcher, ViewSwitcher } from './ViewSwitcher'
import { eventKey, feedAddress } from './eventsView'
import { allPageFiltersOff, keepsRow, needsOutsideStates, pageQueryString, parsePageQuery, type PageQuery } from './pageQuery'
import { useEvents } from './useEvents'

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
  usePageTitle('Tournaments')
  const [params, setParams] = useSearchParams()
  const page = useMemo(() => parsePageQuery(params), [params])
  const query = page.events
  const filters = page.filters
  // The day the Results tab reaches back from; read once, so the request does not change under the page.
  const [todayDay] = useState(() => centralDay(Date.now()))
  const answer = useEvents(apiQueryString(query, todayDay), needsOutsideStates(filters.state) ? query : null)
  const { loading, error } = answer
  const rows = useMemo(() => {
    const found = answer.rows.filter((r) => keepsRow(r, filters, query.q))
    // Finished events are listed latest first.
    return query.tab === 'results' ? [...found].reverse() : found
  }, [answer.rows, filters, query.q, query.tab])

  const selected = rows.find((r) => eventKey(r) === query.event) ?? null
  const selectedKey = selected ? eventKey(selected) : null

  const goPage = useCallback((next: PageQuery, replace = false) => {
    setParams(new URLSearchParams(pageQueryString(next)), { replace })
  }, [setParams])
  const go = useCallback((next: typeof query, replace = false) => goPage({ events: next, filters }, replace), [goPage, filters])

  const select = useCallback((row: EventRow | null) => {
    go({ ...query, event: row ? eventKey(row) : null })
    if (row) requestAnimationFrame(() => document.getElementById('preview-name')?.focus())
  }, [go, query])

  const close = useCallback(() => {
    const key = selectedKey
    go({ ...query, event: null })
    // Focus returns to the row the preview was opened from.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-event-row="${key}"]`)?.focus())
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
      if (rows.length === 0) return
      const at = rows.findIndex((r) => eventKey(r) === movedTo.current)
      const next = rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === 'j' ? 1 : -1)))]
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

  const count = loading && answer.rows.length === 0 ? null : rows.length
  const fitKey = JSON.stringify({ ...page, events: { ...query, event: null, view: null } })
  const preview = selected ? <PreviewPane row={selected} onClose={close} backTo={VIEW_WORDS[query.view]} /> : null
  const sidePane = query.view !== 'map' && (query.tab === 'upcoming' || selected)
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

  return (
    <>
      <PageHero
        title="Tournaments"
        trail={[{ label: 'Home', to: '/' }, { label: 'Tournaments' }]}
        subtitle={<>LCA events and Gulf South tournaments from outside organizers, in one list. Register for LCA events here; other events register on their organizer&apos;s site. <Link to="/champions" className="font-medium text-lca-gold underline underline-offset-2">State champions</Link></>}
      >
        <FilterBar page={page} onChange={(next) => goPage({ ...next, events: { ...next.events, event: null } })} count={count} />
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
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <TabSwitcher
                tab={query.tab}
                upcomingCount={count}
                onChange={(tab) => go({ ...query, tab, when: 'any', from: null, to: null, view: tab === 'results' ? 'list' : query.view, event: null })}
              />
              {query.tab === 'upcoming' && <ViewSwitcher view={query.view} onChange={(view) => go({ ...query, view })} />}
              <div className="relative w-full sm:ml-auto sm:w-72">
                <label htmlFor="events-search" className="sr-only">Search tournaments by name or town</label>
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                <input
                  id="events-search"
                  type="search"
                  value={query.q}
                  onChange={(e) => go({ ...query, q: e.target.value }, true)}
                  placeholder="Search tournaments"
                  className="min-h-11 w-full rounded-md border border-hairline bg-surface py-2 pr-11 pl-9 text-base text-ink placeholder:text-ink-muted focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {query.q && (
                  <button
                    type="button"
                    onClick={() => go({ ...query, q: '' }, true)}
                    aria-label="Clear search"
                    className="absolute top-0 right-0 inline-flex size-11 items-center justify-center rounded-md text-ink-muted hover:text-ink focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            <InfoNote rows={rows} feedHref={query.tab === 'upcoming' && feedFilters && oneState ? feedAddress(feedText, window.location.host) : null} />
            <div className={sidePane ? 'mt-4 grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]' : 'mt-4'}>
              <div className="min-w-0">
                {firstLoad ? (
                  <LoadingBody />
                ) : rows.length === 0 ? (
                  <EmptyBody narrowed={narrowed} results={query.tab === 'results'} onClear={clearAll} />
                ) : query.view === 'calendar' && query.tab === 'upcoming' ? (
                  <CalendarView rows={rows} today={answer.today} selectedKey={selectedKey} onSelect={select} />
                ) : query.view === 'map' && query.tab === 'upcoming' ? (
                  <MapView rows={rows} frameState={filters.state === 'all' || filters.state === 'out-of-state' ? null : filters.state} fitKey={fitKey} selectedKey={selectedKey} onSelect={select} details={preview} onClearFilters={clearAll} />
                ) : query.view === 'table' && query.tab === 'upcoming' ? (
                  <TableView rows={rows} selectedKey={selectedKey} onSelect={select} sort={query.sort} onSort={(sort) => go({ ...query, sort })} />
                ) : (
                  <ListView rows={rows} selectedKey={selectedKey} onSelect={select} />
                )}
              </div>
              {sidePane && (
                <div
                  className={
                    selected
                      ? 'fixed inset-0 z-40 overflow-y-auto bg-background p-3 sm:left-auto sm:w-[26rem] sm:shadow-2xl xl:static xl:z-auto xl:w-auto xl:overflow-visible xl:bg-transparent xl:p-0 xl:shadow-none'
                      : 'hidden xl:block'
                  }
                >
                  {preview ?? <Rail />}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  )
}
