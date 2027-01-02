// src/areas/events/components/discovery/PreviewPane.tsx
//
// One preview for all four views (WS04, Tourn-List-Final frame B): the pane
// beside the list and the calendar at 1280px and wider, the drawer below
// that, the side panel of the table and the Map's detail. It owns the button
// row, so the partner and not-yet-open variants cannot show Register: an
// open LCA event reads Register · Add to calendar · Share · Full event page,
// an LCA event that has not opened leads with "Remind me when it opens", and
// a partner event shows "Register on the organizer's site ↗" in navy (it opens
// in a new tab and says so), never Register and never a count. Everything it shows comes from the row.
import { isLcaOrganizer } from '@domain/events/lcaListing'
import { useEntryMark } from '@/areas/events/myEntries'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, Share2, X } from 'lucide-react'
import type { EventRow } from '@domain/contracts'
import { eventDatesText } from '@domain/events/eventPage'
import { Button } from '@/components/ui/button'
import { RegistrationReminderButton } from '@/areas/registration'
import { useFinishProfileFirst } from '@/components/auth/useFinishProfileFirst'
import { eventIcs } from '@/lib/eventCalendar'
import { cn } from '@/lib/utils'
import { venueAndCity } from '@domain/events/publicName'
import { OrganizerSiteButton } from '../OrganizerSiteButton'
import { eventKey, eventPath, fillPercent, placeOf, formatWords, priceWords, ratingWords, registeredWords } from './eventsView'
import { EventStatus } from './EventStatus'

interface PreviewPaneProps {
  row: EventRow
  onClose: () => void
  /** "list", "map", "table" or "calendar": the pill at the top left of a phone's sheet reads "‹ Back to <view>". */
  backTo: string
  /** Opened in the panel below 1280 pixels: Back and Close stay at the panel's top while the rest scrolls under them. */
  inDrawer?: boolean
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-medium text-ink-muted">{term}</dt>
      <dd className="mt-0.5 text-base text-ink">{children}</dd>
    </div>
  )
}

/** The address of this event's preview: the page's own address with `event=` set, which is what a shared address opens. */
function shareUrl(row: EventRow): string {
  const url = new URL(window.location.href)
  url.searchParams.set('event', eventKey(row))
  return url.toString()
}

export function AddToCalendar({ row }: { row: EventRow }) {
  const dateKnown = /^\d{4}-\d{2}-\d{2}/.test(row.start_date)
  function save() {
    const url = `${window.location.origin}${eventPath(row)}`
    const blob = new Blob([eventIcs({ name: row.name, date: row.start_date, endDate: row.end_date, place: venueAndCity(row.venue, placeOf(row)) ?? '', url })], { type: 'text/calendar;charset=utf-8' })
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = `${row.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'event'}.ics`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(href)
  }
  return (
    <Button type="button" variant="outline" className="min-h-11" onClick={save} disabled={!dateKnown}>
      <CalendarPlus className="size-4" aria-hidden="true" /> Add to calendar
    </Button>
  )
}

export function Share({ row }: { row: EventRow }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  async function share() {
    const url = shareUrl(row)
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: row.name, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setState('copied')
    } catch (err) {
      // A person who closes the share sheet has changed their mind: that is not a failure.
      if (err instanceof DOMException && err.name === 'AbortError') return
      setState('failed')
    }
  }
  return (
    <>
      <Button type="button" variant="outline" className="min-h-11" onClick={share}>
        <Share2 className="size-4" aria-hidden="true" /> {state === 'copied' ? 'Link copied' : 'Share'}
      </Button>
      <span role="status" className="sr-only">{state === 'copied' ? 'Link copied' : state === 'failed' ? 'Could not copy the link' : ''}</span>
    </>
  )
}

export function PreviewPane({ row, onClose, backTo, inDrawer = false }: PreviewPaneProps) {
  const finishProfile = useFinishProfileFirst()
  const mark = useEntryMark(row.id)
  const lca = row.source === 'lca'
  const registered = registeredWords(row)
  const fill = fillPercent(row)
  const price = priceWords(row)
  const dates = eventDatesText(row.start_date, row.end_date)
  const path = eventPath(row)
  const notOpen = lca && row.status === 'announced'
  const canRegister = lca && row.status === 'open' && !mark?.self

  return (
    <aside aria-label={`${row.name}, preview`} className="rounded-xl border border-hairline bg-surface">
      <div className={cn('flex items-center justify-between gap-2 border-b border-hairline p-3', inDrawer && 'max-xl:sticky max-xl:top-0 max-xl:z-[1] max-xl:rounded-t-xl max-xl:bg-surface')}>
        <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center rounded-full border border-hairline px-4 text-sm font-medium text-ink hover:bg-surface-2 xl:hidden">
          ‹ Back to {backTo}
        </button>
        <span className="hidden text-sm font-semibold text-ink xl:inline">Preview</span>
        <button type="button" onClick={onClose} aria-label="Close preview" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-surface-2">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <EventStatus row={row} />
          <h2 id="preview-name" tabIndex={-1} className="mt-2 text-xl font-bold leading-snug text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus">{row.name}</h2>
          {mark && <p className="mt-1 text-base font-semibold text-ink">{mark.words}</p>}
        </div>

        <dl className="grid gap-3">
          <Fact term="When">{dates}</Fact>
          <Fact term="Where">{venueAndCity(row.venue, placeOf(row)) || 'Not listed yet'}</Fact>
          <Fact term="Organizer">{row.organizer ?? 'Not listed yet'}</Fact>
          <Fact term="Type">{formatWords(row, ratingWords)}</Fact>
          {row.eligibility && <Fact term="Open to">{row.eligibility}</Fact>}
          {price && <Fact term="Entry">{price}</Fact>}
          {registered && (
            <Fact term="Registered">
              {registered}
              {fill !== null && (
                <span aria-hidden="true" className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-gold-ink" style={{ width: `${fill}%` }} />
                </span>
              )}
            </Fact>
          )}
        </dl>

        <div className="flex flex-wrap gap-2 border-t border-hairline pt-4">
          {canRegister && (
            <Button asChild variant="gold" className="min-h-11">
              <Link to={path}>Register{row.price_now !== null && row.price_now > 0 ? ` · $${row.price_now}` : ''}</Link>
            </Button>
          )}
          {notOpen && <RegistrationReminderButton tournamentId={row.id} finishProfile={finishProfile} />}
          {!lca && (row.external_url ? (
            <OrganizerSiteButton href={row.external_url} />
          ) : (
            <Button asChild variant="outline" className="min-h-11">
              <Link to={path}>{isLcaOrganizer(row.organizer) ? 'How to register' : 'Contact the organizer'}</Link>
            </Button>
          ))}
          {row.status !== 'completed' && row.status !== 'cancelled' && <AddToCalendar row={row} />}
          <Share row={row} />
          <Button asChild variant="outline" className="min-h-11">
            <Link to={path}>{lca && row.status === 'completed' ? 'View results' : 'Full event page'}</Link>
          </Button>
        </div>
      </div>
    </aside>
  )
}
