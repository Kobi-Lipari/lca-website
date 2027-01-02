// src/pages/ResultsPage.tsx
//
// The results index at /results (WS10, newNews): the finished LCA events of one
// year, newest first, each with its section winners and a link to the event's
// own results page (its standings). The year and the State Championship filter
// are in the address. A hidden draft and, once members create events, theirs
// are never listed (the server leaves them out).
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { ResultsResponse } from '@domain/contracts'
import { parseYear } from '@domain/news/categories'
import { eventDates } from '@domain/news/dates'
import { PageHero } from '@/components/PageHero'
import { FilterChip } from '@/components/ui/filter-chip'
import { usePageMeta } from '@/hooks/usePageTitle'
import { getResults } from '@/lib/api'
import { LoadingList } from '@/components/layout/LoadingRows'
import { PageHold } from '@/components/layout/PageHold'
import { LoadNotice } from '@/components/LoadNotice'
import { SLOW_WORDS, useSlow } from '@/hooks/useSlow'

export function ResultsPage() {
  usePageMeta('results')
  const [params, setParams] = useSearchParams()
  const year = parseYear(params.get('year'))
  const championshipOnly = params.get('type') === 'championship'
  const key = `${year ?? ''}|${championshipOnly}`
  const [answer, setAnswer] = useState<{ key: string; data: ResultsResponse | null } | null>(null)

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    getResults({ year, championshipOnly })
      .then((data) => { if (!cancelled) setAnswer({ key, data }) })
      .catch(() => { if (!cancelled) setAnswer({ key, data: null }) })
    return () => { cancelled = true }
  }, [year, championshipOnly, key, attempt])

  const ready = answer !== null && answer.key === key
  const data = ready ? answer.data : null
  const [slow, restartSlow] = useSlow(!ready)
  const askAgain = () => {
    restartSlow()
    setAnswer(null)
    setAttempt((n) => n + 1)
  }
  const set = (patch: { year?: number | null; championship?: boolean }) => {
    const next = new URLSearchParams(params)
    if (patch.year !== undefined) { if (patch.year === null) next.delete('year'); else next.set('year', String(patch.year)) }
    if (patch.championship !== undefined) { if (patch.championship) next.set('type', 'championship'); else next.delete('type') }
    setParams(next)
  }

  return (
    <div>
      <PageHero photo="results" title="Results" trail={[{ label: 'Home', to: '/' }, { label: 'Results' }]} subtitle="Every finished LCA tournament, with who won each section." />
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
        {data && data.years.length > 0 && (
          <div className="space-y-3">
            <div role="group" aria-label="Year" className="flex flex-wrap gap-2">
              {data.years.map((y) => <FilterChip key={y} label={String(y)} pressed={data.year === y} onPressedChange={() => set({ year: y })} />)}
            </div>
            <div role="group" aria-label="Type" className="flex flex-wrap gap-2">
              <FilterChip label="State Championship only" pressed={championshipOnly} onPressedChange={(on) => set({ championship: on })} />
            </div>
          </div>
        )}
        <div className="mt-6">
          {slow ? (
            <LoadNotice words={SLOW_WORDS} onRetry={askAgain} />
          ) : !ready ? (
            // The wait holds the page's height and leaves the footer out, as the News page's does, so a short answer never pulls the footer up the screen.
            <PageHold><LoadingList words="Loading the results…" count={5}><p role="status" className="text-sm text-ink-muted">Loading…</p></LoadingList></PageHold>
          ) : !data ? (
            <LoadNotice alert words="The results could not be loaded. Check your connection and try again." onRetry={askAgain} />
          ) : data.events.length === 0 ? (
            <p className="rounded-lg border border-dashed border-hairline px-6 py-8 text-center text-sm text-ink-muted">
              {championshipOnly ? 'No State Championship results for this year yet.' : 'No finished tournaments yet.'}
              {!championshipOnly && <span className="mt-1 block"><Link to="/tournaments" className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4">See upcoming tournaments</Link></span>}
            </p>
          ) : (
            <ul className="divide-y divide-hairline border-y border-hairline">
              {data.events.map((e) => (
                <li key={e.id} className="py-4">
                  <p className="text-sm text-ink-muted">{eventDates(e.date, e.end_date)} · {e.location}</p>
                  <h2 className="mt-0.5 text-lg font-semibold leading-snug text-ink">{e.name}</h2>
                  {e.winners_line && <p className="mt-1 text-[15px] leading-relaxed text-ink">{e.winners_line}</p>}
                  <Link to={`/tournaments/${e.id}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">
                    Full results<span className="sr-only">: {e.name}</span> →
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
