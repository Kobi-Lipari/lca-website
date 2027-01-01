// src/pages/PartnerEventPage.tsx
//
// A partner listing's own page, /tournaments/p/:slug (WS04, behind
// newTournaments), for every way a hand-kept spreadsheet can be wrong or late:
// a facts card that never hides a row (a blank one reads "Not in the listing
// yet"), a date nobody can pin down read as "Date to be confirmed by the
// organizer" with Add to calendar held off, a link that cannot be opened
// replaced by "Contact the organizer", a stale sync told in words, and the
// source line. The rules are domain/events/partnerPage.ts; this draws them.
import { LoadNotice } from '@/components/LoadNotice'
import { SLOW_WORDS, useSlow } from '@/hooks/useSlow'
import { RUN_BY_LCA } from '@/lib/eventRowWords'
import { isLcaOrganizer, LCA_EMAIL, LCA_REGISTER_WORDS } from '@domain/events/lcaListing'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarPlus, MapPin } from 'lucide-react'
import type { PartnerEventResponse } from '@domain/contracts'
import { directionsUrl } from '@domain/events/eventPage'
import { DATE_TO_CONFIRM, dateIsConfirmed, mainAction, mapTarget, partnerDates, partnerFacts, sourceLine, staleNotice } from '@domain/events/partnerPage'
import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { getPartnerEvent } from '@/areas/events/api'
import { OrganizerSiteButton } from '@/areas/events/components/OrganizerSiteButton'
import { eventIcs } from '@/lib/eventCalendar'
import { formatDate } from '@/lib/format'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cn } from '@/lib/utils'
import { PagePlaceholder } from '@/components/layout/PagePlaceholder'
import { FEATURES } from '@/lib/features'

type State = { kind: 'loading' } | { kind: 'missing' } | { kind: 'error'; message: string } | { kind: 'ready'; data: PartnerEventResponse }

export function PartnerEventPage() {
  const { slug = '' } = useParams()
  const [state, setState] = useState<State>({ kind: 'loading' })
  // Read once, so the stale notice does not change under the reader.
  const [nowMs] = useState(() => Date.now())
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getPartnerEvent(slug, controller.signal)
      .then((data) => setState({ kind: 'ready', data }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        const message = err instanceof Error ? err.message : ''
        setState(/not found/i.test(message) ? { kind: 'missing' } : { kind: 'error', message: 'The listing could not be loaded. Check your connection and try again.' })
      })
    return () => controller.abort()
  }, [slug, attempt])

  const [slow, restartSlow] = useSlow(state.kind === 'loading')
  const name = state.kind === 'ready' ? state.data.listing.name : 'Tournament'
  usePageTitle(name)

  if (slow) return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
      <LoadNotice words={SLOW_WORDS} onRetry={() => { restartSlow(); setAttempt((n) => n + 1) }} />
    </div>
  )
  if (state.kind === 'loading' && FEATURES.loadingShapes) return <PagePlaceholder />
  if (state.kind !== 'ready') {
    return (
      <>
        <PageHero title={state.kind === 'missing' ? 'Listing not found' : 'Tournament'} backTo={{ to: '/tournaments', label: 'All tournaments' }} />
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
          {state.kind === 'loading' && <p role="status" className="min-h-48 text-base text-ink-muted">Loading the listing…</p>}
          {state.kind === 'missing' && <p className="text-sm text-ink">This listing is no longer in the Gulf South tournament calendar. <Link to="/tournaments" className="font-medium underline underline-offset-2">See all tournaments</Link>.</p>}
          {state.kind === 'error' && (
            <div role="alert" className="space-y-3">
              <p className="text-base text-ink">{state.message}</p>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => { setState({ kind: 'loading' }); setAttempt((n) => n + 1) }}>Try again</Button>
            </div>
          )}
        </div>
      </>
    )
  }

  const { listing, also_near } = state.data
  const confirmed = dateIsConfirmed(listing)
  const action = mainAction(listing)
  const facts = partnerFacts(listing)
  const target = mapTarget(listing)
  const stale = staleNotice(listing.synced_at, nowMs)

  function saveCalendar() {
    const url = `${window.location.origin}/tournaments/p/${listing.slug}`
    const place = [listing.venue, [listing.city, listing.state].filter(Boolean).join(', ')].filter(Boolean).join(', ')
    const blob = new Blob([eventIcs({ name: listing.name, date: listing.start_date, endDate: listing.end_date, place, url })], { type: 'text/calendar;charset=utf-8' })
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = `${listing.slug}.ics`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(href)
  }

  return (
    <>
      <PageHero
        title={listing.name}
        backTo={{ to: '/tournaments', label: 'All tournaments' }}
        subtitle={`${isLcaOrganizer(listing.organizer) ? RUN_BY_LCA : 'Outside organizer'} · ${confirmed ? partnerDates(listing) : DATE_TO_CONFIRM}`}
      />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          {stale && <p role="note" className="rounded-lg border border-hairline bg-surface p-3 text-sm text-ink">{stale}</p>}

          <div className="flex flex-wrap gap-2">
            {action.kind === 'site' ? (
              <OrganizerSiteButton href={action.url} />
            ) : isLcaOrganizer(listing.organizer) ? (
              <Button asChild className="min-h-11"><a href={`mailto:${LCA_EMAIL}?subject=${encodeURIComponent(listing.name)}`}>Email LCA to register</a></Button>
            ) : (
              <Button asChild className="min-h-11"><a href={listing.contact?.includes('@') ? `mailto:${listing.contact}` : '/contact'}>Contact the organizer</a></Button>
            )}
            <Button type="button" variant="outline" className="min-h-11" disabled={!confirmed} onClick={saveCalendar} aria-describedby={confirmed ? undefined : 'date-note'}>
              <CalendarPlus className="size-4" aria-hidden="true" /> Add to calendar
            </Button>
            {!confirmed && <span id="date-note" className="self-center text-sm text-ink-muted">Date to be confirmed</span>}
          </div>

          {action.kind !== 'site' && isLcaOrganizer(listing.organizer) && <p data-slot="lca-register" className="text-base text-ink">{LCA_REGISTER_WORDS}</p>}

          <section aria-label="Facts" className="rounded-xl border border-hairline bg-surface p-5">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-medium text-ink-muted">When</dt>
                <dd className="mt-0.5 text-base text-ink">{partnerDates(listing)}</dd>
              </div>
              {facts.map((f) => (
                <div key={f.term}>
                  <dt className="text-sm font-medium text-ink-muted">{f.term}</dt>
                  <dd className={cn('mt-0.5 text-base', f.blank ? 'text-ink-muted' : 'text-ink')}>{f.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {target && (
            <p className="flex items-start gap-2 text-sm text-ink">
              <MapPin className="mt-0.5 size-4 flex-none text-ink-muted" aria-hidden="true" />
              <span>
                {target.approximate ? 'The listing has no venue, so directions are from the city center. ' : ''}
                <a href={directionsUrl(null, target.query)} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">
                  Get directions to {target.query}<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </span>
            </p>
          )}

          <p className="text-sm text-ink-muted">{sourceLine(listing.synced_at, listing.manual === true, listing.organizer)}</p>
          <p className="text-sm text-ink">
            Something wrong with this listing? <Link to="/contact" className="font-medium underline underline-offset-2">Tell the LCA</Link>.
          </p>
        </div>

        {also_near.length > 0 && (
          <aside aria-label={`Also near ${listing.city ?? 'here'}`} className="self-start rounded-xl border border-hairline bg-surface p-4">
            <h2 className="mb-2 text-base font-semibold text-ink">Also near {listing.city}</h2>
            <ul className="space-y-2 text-sm">
              {also_near.map((e) => (
                <li key={`${e.source}-${e.id}`}>
                  <Link to={e.source === 'lca' ? `/tournaments/${e.id}` : `/tournaments/p/${e.slug ?? e.id}`} className="font-medium text-ink underline underline-offset-2">{e.name}</Link>
                  <span className="block text-ink-muted">{formatDate(e.start_date)}</span>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </>
  )
}
