// src/areas/events/components/ParentQuestions.tsx
//
// Questions parents ask (behind parentGuide): the guide for a child's first
// tournament on today's Scholastic page. Seven questions, each opening with a
// tap, the first one open, and the next scholastic event beside them. On a
// phone the next event comes first, then the questions; from the large width
// up the questions take the left column and the event card the right. The
// events are the list the page has already read, so this draws no request of
// its own.
import { isLcaOrganizer } from '@domain/events/lcaListing'
import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { isPastTournament, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { formatEventDate } from '@/lib/format'
import { PARENT_QUESTIONS } from '@/areas/events/parentQuestions'
import { LoadingList } from '@/components/layout/LoadingRows'

const inLouisiana = (t: UnifiedTournament) => !t.state || t.state === 'LA'

/**
 * The events the card names, soonest first: those not yet over, the ones in
 * Louisiana first when there are any, and the rest only when there are none.
 */
export function nextScholasticEvents(events: readonly UnifiedTournament[]): UnifiedTournament[] {
  const coming = events
    .filter((t) => !isPastTournament(t))
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
  const home = coming.filter(inLouisiana)
  return home.length > 0 ? home : coming
}

function placeOf(t: UnifiedTournament): string {
  const place = t.city ?? t.venue
  if (!place) return ''
  return t.state && t.state !== 'LA' ? `${place}, ${t.state}` : place
}

function EventLink({ t }: { t: UnifiedTournament }) {
  if (t.is_lca === 1) {
    return (
      <Button asChild className="mt-4 min-h-11">
        <Link to={`/tournaments/${t.id}`}>See the event</Link>
      </Button>
    )
  }
  if (!t.link) {
    return isLcaOrganizer(t.organizer) ? (
      <Button asChild className="mt-4 min-h-11">
        <Link to={`/tournaments/p/${t.id}`}>How to register</Link>
      </Button>
    ) : null
  }
  return (
    <Button asChild variant="outline" className="mt-4 h-auto min-h-11 max-w-full py-2 text-center whitespace-normal">
      <a href={t.link} target="_blank" rel="noopener noreferrer">
        See the event on the organizer's site
        <ExternalLink aria-hidden="true" className="ml-1 size-4" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </Button>
  )
}

function NextEvent({ events, loading, failed }: { events: readonly UnifiedTournament[]; loading: boolean; failed?: boolean }) {
  const [next, then] = nextScholasticEvents(events)
  return (
    <aside aria-labelledby="next-scholastic-h" className="rounded-xl border bg-card p-5 shadow-sm lg:col-start-2 lg:row-start-1">
      <h2 id="next-scholastic-h" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Next scholastic event
      </h2>
      {loading ? (
        <LoadingList words="Loading events" count={1} className="mt-2"><p role="status" className="mt-2 text-sm text-muted-foreground">Loading events</p></LoadingList>
      ) : !next ? (
        <>
          <p className="mt-2 text-base text-ink">{failed ? 'The next event could not be loaded.' : 'No scholastic events are listed right now.'}</p>
          <Button asChild variant="outline" className="mt-4 min-h-11">
            <Link to="/tournaments">All tournaments</Link>
          </Button>
        </>
      ) : (
        <>
          <p className="mt-2 text-lg font-semibold text-ink">{next.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatEventDate(next.start_date)}
            {placeOf(next) ? ` · ${placeOf(next)}` : ''}
          </p>
          <EventLink t={next} />
          {then && (
            <p className="mt-4 text-sm text-muted-foreground">
              Then: {then.name}, {formatEventDate(then.start_date)}
            </p>
          )}
        </>
      )}
    </aside>
  )
}

/** The guide: the next event and the seven questions, for the events the page has read. */
export function ParentQuestions({ events, loading, failed }: { events: readonly UnifiedTournament[]; loading: boolean; failed?: boolean }) {
  return (
    <section aria-labelledby="parent-questions-h" data-section="parent-questions" className="mx-auto max-w-6xl px-4 sm:px-6 pt-10">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <NextEvent events={events} loading={loading} failed={failed} />
        <div className="lg:col-start-1 lg:row-start-1">
          <h2 id="parent-questions-h" className="text-xl font-bold text-ink">Questions parents ask</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            For a child's first tournament. Times, fees and sections differ from event to event.
          </p>
          <div className="mt-4 divide-y rounded-xl border bg-card shadow-sm">
            {PARENT_QUESTIONS.map((x, i) => (
              <details key={x.q} open={i === 0} className="group">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-3 text-base font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
                  <span>{x.q}</span>
                  <span aria-hidden="true" className="text-muted-foreground group-open:rotate-45">+</span>
                </summary>
                <div className="px-4 pb-4">
                  <p className="text-sm leading-relaxed text-muted-foreground">{x.a}</p>
                  {x.link && (
                    <p className="mt-2 text-sm">
                      <Link to={x.link.to} className="font-semibold text-ink underline underline-offset-2">{x.link.label}</Link>
                    </p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
