// src/pages/SeriesStandingsPage.tsx
//
// A Grand Prix series' standings (Phase 5, gpSeries): /series/:id, read-only.
// One table, a row for each player with their points in each finished event
// and a total. An event the series does not count for a player (a best-of
// series) is written "dropped" in words, not by colour alone.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { handleResponse } from '@/lib/http'
import type { SeriesStandingsResponse } from '@domain/contracts'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatScore } from '@/lib/format'

/** The page's one read, a public GET: no sign-in is sent. Kept here so the site's API modules and their pins stay as they are. */
async function getSeriesStandings(id: string, signal: AbortSignal): Promise<SeriesStandingsResponse> {
  return handleResponse<SeriesStandingsResponse>(await fetch(`/api/series/${encodeURIComponent(id)}/standings`, { signal }))
}

type State = { kind: 'loading' } | { kind: 'missing' } | { kind: 'failed' } | { kind: 'ready'; data: SeriesStandingsResponse }

export function SeriesStandingsPage() {
  const { id } = useParams<{ id: string }>()
  const [state, setState] = useState<State>({ kind: 'loading' })
  usePageTitle(state.kind === 'ready' ? `${state.data.series.name} standings` : 'Series standings')

  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    getSeriesStandings(id, controller.signal)
      .then((data) => setState({ kind: 'ready', data }))
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        setState({ kind: (e as { status?: number }).status === 404 ? 'missing' : 'failed' })
      })
    return () => controller.abort()
  }, [id])

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      {state.kind === 'loading' && <p role="status">Loading the standings</p>}
      {state.kind === 'missing' && <p>This series was not found.</p>}
      {state.kind === 'failed' && <p role="alert">The standings could not be loaded. Try again in a minute.</p>}
      {state.kind === 'ready' && <SeriesBody data={state.data} />}
    </div>
  )
}

function SeriesBody({ data }: { data: SeriesStandingsResponse }) {
  const { series, events, rows } = data
  return (
    <>
      <h1 className="font-heading text-3xl font-bold">{series.name}</h1>
      <p className="mt-1 text-muted-foreground">Season {series.season} · {events.length === 1 ? '1 finished event' : `${events.length} finished events`}</p>
      {rows.length === 0 ? (
        <p className="mt-6">No standings yet. The table appears once an event in the series is finished.</p>
      ) : (
        <div className="mt-6 overflow-x-auto" role="region" aria-label={`${series.name} standings, scrolls sideways on a small screen`} tabIndex={0}>
          <table className="w-full min-w-[32rem] border-collapse text-left">
            <caption className="sr-only">{series.name} standings after {events.length === 1 ? '1 event' : `${events.length} events`}</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="px-3 py-3">Place</th>
                <th scope="col" className="px-3 py-3">Player</th>
                {events.map((e) => (
                  <th key={e.id} scope="col" className="px-3 py-3 text-right font-semibold">
                    <Link to={`/tournaments/${e.id}/standings`} className="inline-flex min-h-11 items-center underline underline-offset-2">{e.name}</Link>
                  </th>
                ))}
                <th scope="col" className="px-3 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.playerId} className="border-b border-border">
                  <td className="px-3 py-3 font-mono tabular-nums">{r.placeLabel}</td>
                  <th scope="row" className="px-3 py-3 font-semibold">{r.name}</th>
                  {events.map((e) => {
                    const s = r.events.find((x) => x.eventId === e.id)
                    return (
                      <td key={e.id} className="px-3 py-3 text-right font-mono tabular-nums">
                        {s ? <>{formatScore(s.points)}{s.counted ? '' : ' dropped'}</> : <span aria-label="did not play">–</span>}
                      </td>
                    )
                  })}
                  <td className="px-3 py-3 text-right font-mono font-bold tabular-nums">{formatScore(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
