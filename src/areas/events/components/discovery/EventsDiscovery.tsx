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
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { PageHero } from '@/components/PageHero'
import { usePageTitle } from '@/hooks/usePageTitle'
import { apiQueryString, centralDay, clearedEventsQuery, eventsQueryString, parseEventsQuery, type EventsQuery, type View } from '@domain/events/discovery'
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
import { useEvents } from './useEvents'

const VIEW_WORDS: Record<View, string> = { list: 'list', calendar: 'calendar', map: 'map', table: 'table' }

/** Whether the search words are in the event's name, city or organizer. */
function matches(row: EventRow, q: string): boolean {
  const needle = q.toLowerCase()
  return [row.name, row.city, row.organizer].some((part) => (part ?? '').toLowerCase().includes(needle))
}

export function EventsDiscovery() {
  usePageTitle('Tournaments')
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => parseEventsQuery(params), [params])
  // The day the Results tab reaches back from; read once, so the request does not change under the page.
  const [todayDay] = useState(() => centralDay(Date.now()))
  const answer = useEvents(apiQueryString(query, todayDay))
  const { loading, error } = answer
  const rows = useMemo(() => {
    const found = query.q ? answer.rows.filter((r) => matches(r, query.q)) : answer.rows
    // Finished events are listed latest first.
    return query.tab === 'results' ? [...found].reverse() : found
  }, [answer.rows, query.q, query.tab])

  const selected = rows.find((r) => eventKey(r) === query.event) ?? null
  const selectedKey = selected ? eventKey(selected) : null

  const go = useCallback((next: EventsQuery, replace = false) => {
    setParams(new URLSearchParams(eventsQueryString(next)), { replace })
  }, [setParams])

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
  const fitKey = JSON.stringify({ ...query, event: null, view: null })
  const preview = selected ? <PreviewPane row={selected} onClose={close} backTo={VIEW_WORDS[query.view]} /> : null
  const sidePane = query.view !== 'map' && (query.tab === 'upcoming' || selected)

  return (
    <>
      <PageHero
        title="Tournaments"
        subtitle="LCA events and Gulf South partner tournaments in one list. Register for LCA events here; partner events register on their organizer's site."
      >
        <FilterBar query={query} onChange={(next) => go({ ...next, event: null })} count={count} />
      </PageHero>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6" aria-busy={loading}>
        {error ? (
          <p role="alert" className="py-12 text-center text-sm text-destructive">{error}</p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <TabSwitcher
                tab={query.tab}
                upcomingCount={count}
                onChange={(tab) => go({ ...clearedEventsQuery(query), tab, event: null })}
              />
              {query.tab === 'upcoming' && <ViewSwitcher view={query.view} onChange={(view) => go({ ...query, view })} />}
              <div className="relative w-full sm:ml-auto sm:w-72">
              <label htmlFor="events-search" className="sr-only">Search tournaments by name, city or organizer</label>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                id="events-search"
                type="search"
                value={query.q}
                onChange={(e) => go({ ...query, q: e.target.value }, true)}
                placeholder="Search tournaments"
                className="min-h-11 w-full rounded-md border border-hairline bg-surface py-2 pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
              />
              </div>
            </div>
            <InfoNote rows={rows} feedHref={query.tab === 'upcoming' ? feedAddress(apiQueryString(query, todayDay), window.location.host) : null} />
            <div className={sidePane ? 'mt-4 grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]' : 'mt-4'}>
              <div className="min-w-0">
                {loading && answer.rows.length === 0 ? (
                  <p role="status" className="py-12 text-center text-sm text-ink-muted">Loading tournaments…</p>
                ) : query.view === 'calendar' && query.tab === 'upcoming' ? (
                  <CalendarView rows={rows} today={answer.today} selectedKey={selectedKey} onSelect={select} />
                ) : query.view === 'map' && query.tab === 'upcoming' ? (
                  <MapView rows={rows} region={query.region} fitKey={fitKey} selectedKey={selectedKey} onSelect={select} details={preview} onClearFilters={() => go(clearedEventsQuery(query))} />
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
