// src/areas/events/components/discovery/RowDetails.tsx
//
// What a phone's row shows when it is opened in place (W21): where it is, the
// format and rating line, who runs it, and its actions. A partner event's button
// is "Register on the organizer's site" with an outside arrow, and the line
// under it names the site it opens; its page here, the calendar file and Share follow, as in the preview on a wider screen. An LCA event that is open for registration
// has the gold Register button; any other LCA event has an outline button to
// its own page. Everything comes from the row.
import { isLcaOrganizer } from '@domain/events/lcaListing'
import { useEntryMark } from '@/areas/events/myEntries'
import { Link } from 'react-router-dom'
import type { EventRow } from '@domain/contracts'
import { venueAndCity } from '@domain/events/publicName'
import { Button } from '@/components/ui/button'
import { OrganizerSiteButton } from '../OrganizerSiteButton'
import { eventPath, formatWords, placeOf } from './eventsView'
import { AddToCalendar, Share } from './PreviewPane'

/** The site a link opens, as a person says it: the host without "www.". Empty when the address cannot be read. */
function siteName(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-medium text-ink-muted">{term}</dt>
      <dd className="mt-0.5 text-base text-ink">{children}</dd>
    </div>
  )
}

export function RowDetails({ row, id }: { row: EventRow; id: string }) {
  const mark = useEntryMark(row.id)
  const lca = row.source === 'lca'
  const path = eventPath(row)
  const site = row.external_url ? siteName(row.external_url) : ''
  return (
    <div id={id} data-slot="row-details" className="space-y-3 border-t border-hairline px-3.5 py-3.5">
      <dl className="grid gap-2">
        <Fact term="Where">{venueAndCity(row.venue, placeOf(row)) || 'Not listed yet'}</Fact>
        <Fact term="Format">{formatWords(row)}</Fact>
        <Fact term="Run by">{row.organizer ?? (lca ? 'Louisiana Chess Association' : 'Not listed yet')}</Fact>
        {row.eligibility && <Fact term="Open to">{row.eligibility}</Fact>}
      </dl>
      {mark && <p className="text-base font-semibold text-ink">{mark.words}</p>}
      {lca ? (
        row.status === 'open' && !mark?.self ? (
          <Button asChild variant="gold" className="min-h-11"><Link to={path}>Register</Link></Button>
        ) : (
          <Button asChild variant="outline" className="min-h-11"><Link to={path}>{row.status === 'completed' ? 'View results' : mark?.self ? 'View your entry' : 'Event details'}</Link></Button>
        )
      ) : row.external_url ? (
        <div className="space-y-1">
          <OrganizerSiteButton href={row.external_url} />
          {site && <p className="text-sm text-ink-muted">Opens {site} in a new tab.</p>}
        </div>
      ) : (
        <Button asChild variant="outline" className="min-h-11"><Link to={path}>{isLcaOrganizer(row.organizer) ? 'How to register' : 'Contact the organizer'}</Link></Button>
      )}
      {!lca && (
        <div className="flex flex-wrap gap-2">
          {row.external_url && <Button asChild variant="outline" className="min-h-11"><Link to={path}>Full event page</Link></Button>}
          {row.status !== 'completed' && row.status !== 'cancelled' && <AddToCalendar row={row} />}
          <Share row={row} />
        </div>
      )}
    </div>
  )
}
