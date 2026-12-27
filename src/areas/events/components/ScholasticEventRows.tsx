// src/areas/events/components/ScholasticEventRows.tsx
//
// The Scholastic pages' event rows drawn as the shared event row (the eventRow switch): today's page and the parents' page
// (newScholastic). The page is all scholastic, so the "Scholastic" tag is left off; the status, the places left and the
// sections stay under the line as they were.
import { isLcaOrganizer } from '@domain/events/lcaListing'
import { EventRow } from '@/components/EventRow'
import { StatusBadge } from '@/components/StatusBadge'
import { actionLabel, ORGANIZER_SITE_WORDS } from '@/lib/eventRowWords'
import { TOURNAMENT_STATUS } from '@/areas/events/tournamentStatus'
import { eventStatus, placesLeft } from '@/areas/events/scholasticEvents'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { isCancelled } from '@domain/events/cancelled'
import { CancelledTag } from '@/components/CancelledTag'

function town(t: UnifiedTournament): string {
  return `${t.city ?? t.venue ?? ''}${t.state && t.state !== 'LA' ? `, ${t.state}` : ''}`
}

function actionOf(t: UnifiedTournament) {
  return t.is_lca === 1
    ? { href: `/tournaments/${t.id}`, external: false, label: actionLabel(t.registration_status === 'open') }
    : t.link ? { href: t.link, external: true, label: ORGANIZER_SITE_WORDS }
      : isLcaOrganizer(t.organizer) ? { href: `/tournaments/p/${t.id}`, external: false, label: 'Details' } : null
}

/** A row of today's Scholastic page: the status pill and the sections under the line. */
export function ScholasticTodayRow({ t }: { t: UnifiedTournament }) {
  const lca = t.is_lca === 1
  const status = TOURNAMENT_STATUS[t.status ?? 'upcoming'] ?? TOURNAMENT_STATUS.upcoming
  const sections = t.sections ?? []
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <EventRow
        name={t.name}
        start={t.start_date}
        end={t.end_date}
        lca={lca}
        meta={[town(t), !lca && t.organizer ? `Run by ${t.organizer}` : null]}
        action={actionOf(t)}
      >
        {(lca || sections.length > 0) && (
          <span className="mt-2 flex flex-wrap items-center gap-1.5">
            {lca && (isCancelled(t.cancelled_at)
              ? <CancelledTag />
              : <StatusBadge tone={status.tone} on="light">{status.label}</StatusBadge>)}
            {sections.map((s) => (
              <span key={s.name} className="rounded-full border border-ink/20 bg-ink/7 px-2 py-0.5 text-[13px] font-medium text-ink">{s.name}</span>
            ))}
          </span>
        )}
      </EventRow>
    </div>
  )
}

/** A row of the parents' Scholastic page: the registration state and the places left under the line. */
export function ScholasticParentsRow({ t }: { t: UnifiedTournament }) {
  const lca = t.is_lca === 1
  const left = lca ? placesLeft(t) : null
  return (
    <li className="overflow-hidden rounded-2xl border border-hairline bg-surface">
      <EventRow
        name={t.name}
        start={t.start_date}
        end={t.end_date}
        lca={lca}
        meta={[town(t), !lca && t.organizer ? `Run by ${t.organizer}` : null, lca && t.entry_fee != null ? (t.entry_fee > 0 ? `$${t.entry_fee} entry` : 'Free entry') : null]}
        action={actionOf(t)}
      >
        {lca && (
          <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            {isCancelled(t.cancelled_at) ? <CancelledTag /> : <StatusBadge status={eventStatus(t)} on="light" />}
            {left !== null && <span className="text-sm text-ink">{left} {left === 1 ? 'place' : 'places'} left</span>}
          </span>
        )}
      </EventRow>
    </li>
  )
}
