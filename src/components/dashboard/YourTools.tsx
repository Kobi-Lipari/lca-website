// src/components/dashboard/YourTools.tsx
//
// Your tools, the section at the top of My LCA while mailOnePage is on (part
// A of the one mail page): each tool the person holds, one row each, its name
// a link, one plain line on what it does, and a count when something waits.
// The rows come from yourToolsRows (./yourTools.ts). A member who holds no
// tool is drawn nothing.
//
// After them, while mailOnePage and mailAsk are on, the asker's rows: one
// for each event the person runs as a club rep or a director that may be
// announced or already has a request, with its state, from GET
// /api/admin/mail/announce-requests?mine=1, each opening the asker's view.
//
// The one count today is the Email row's: the clubs' requests to announce an
// event that no sender has taken up yet (status "asked"), from GET
// /api/admin/mail/announce-requests, asked only for an LCA sender. The
// server answers 404 while its switches are off, so any failure shows no
// count and says nothing.
//
// A first visit shows a short Help card that names each row, until "Got it".
// That is remembered in this browser alone; where storage cannot be read or
// written the card still draws and still closes, for this visit. The Help
// button is always there, says whether the card is open, and opens it again;
// opening it moves focus to the card's heading, and "Got it" moves focus
// back to the Help button.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { canAccessAdmin, holdsMailArchiveSeat, holdsMoneySeat, holdsPresidentSeat, holdsScholasticSeat, holdsSecretaryTreasurerSeat, holdsSitePhotosSeat, holdsSponsorSeat, isViewOnlyAdmin } from '@/areas/admin/roles'
import { useMediaManager } from '@/areas/admin/useMediaManager'
import { getMyAnnounceRequests, getOpenAnnounceRequests } from '@/areas/admin/api'
import { FEATURES } from '@/lib/features'
import { EMAIL_REQUESTS_HREF, REGION_CARD_ID, askerRows, isLcaSender, mayAsk, requestsWaiting, yourToolsRows, type AskableEvent, type ToolRow, type ToolsHolder } from './yourTools'

/** Where the Help card's "Got it" is remembered. */
export const TOOLS_HELP_KEY = 'lca.myLca.toolsHelp'

/** The Help card's id, which the Help button names while the card is open. */
const HELP_CARD_ID = 'your-tools-help'

/** Whether this browser has been told about the section already; false when storage cannot be read. */
function helpSeen(): boolean {
  try {
    return window.localStorage.getItem(TOOLS_HELP_KEY) === 'seen'
  } catch {
    return false
  }
}

function rememberHelpSeen(): void {
  try {
    window.localStorage.setItem(TOOLS_HELP_KEY, 'seen')
  } catch {
    // Not remembered; the card is closed for this visit all the same.
  }
}

/** The person's tools, as the sign-in context holds them. */
function useToolsHolder(): ToolsHolder {
  const { role, member, isBoardMember, seats, directedTournaments, managedClubs } = useAuth()
  // The same question the navigation bar asks for its Group email link: a seat
  // holder whose role Admin does not let in, or a view-only admin with a seat,
  // may be the Media manager.
  const mayBeMediaManager = FEATURES.mailLists && isBoardMember && (!canAccessAdmin(role) || (isViewOnlyAdmin(role) && seats.length > 0))
  const mediaManager = useMediaManager(mayBeMediaManager)
  return {
    role,
    accountRole: member?.role ?? null,
    clubId: member?.club_id ?? null,
    isBoardMember,
    president: holdsPresidentSeat(seats),
    treasurerSeat: holdsSecretaryTreasurerSeat(seats),
    archiveSeat: holdsMailArchiveSeat(seats),
    scholasticSeat: holdsScholasticSeat(seats),
    sponsorSeat: holdsSponsorSeat(seats),
    photosSeat: holdsSitePhotosSeat(seats),
    moneySeat: holdsMoneySeat(seats),
    mediaManager: mayBeMediaManager && mediaManager.mediaManager,
    directedTournaments,
    managedClubs: managedClubs.length,
    regionalSeat: seats.some((s) => s.category === 'regional_rep'),
  }
}

/**
 * The clubs' requests waiting for an LCA sender to take up, those still
 * "asked"; one being written already has a sender. Null until it is known,
 * and on any failure.
 */
function useRequestsWaiting(sender: boolean): number | null {
  const [count, setCount] = useState<number | null>(null)
  // A count from an earlier answer is never shown while a new one is asked
  // for: the effect below asks again only when `sender` changes, so the count
  // is cleared at that change, while drawing, as React recommends for state
  // that follows a changed value (an effect may not set state before it asks).
  const [countFor, setCountFor] = useState(sender)
  if (countFor !== sender) {
    setCountFor(sender)
    setCount(null)
  }
  useEffect(() => {
    if (!sender) return
    let current = true
    getOpenAnnounceRequests()
      .then((answer) => {
        if (current) setCount(answer.requests.filter((r) => r.status === 'asked').length)
      })
      .catch(() => {
        // The server answers 404 while its switches are off: no count, and nothing said.
      })
    return () => {
      current = false
    }
  }, [sender])
  return sender ? count : null
}

/**
 * The events the person runs, each with its request's state, for the asker's rows (part D of the one mail page): asked
 * only of someone who may ask (mayAsk), and only while mailOnePage and mailAsk are on. Empty until it is known, and on
 * any failure, which says nothing: the server answers 404 while its switches are off.
 */
function useAskableEvents(asker: boolean): readonly AskableEvent[] {
  const [events, setEvents] = useState<readonly AskableEvent[]>([])
  const [eventsFor, setEventsFor] = useState(asker)
  if (eventsFor !== asker) {
    setEventsFor(asker)
    setEvents([])
  }
  useEffect(() => {
    if (!asker) return
    let current = true
    getMyAnnounceRequests()
      .then((answer) => {
        if (current) setEvents(answer.events)
      })
      .catch(() => {
        // No rows, and nothing said.
      })
    return () => {
      current = false
    }
  }, [asker])
  return asker ? events : []
}

const LINK =
  'inline-flex min-h-11 min-w-11 items-center font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2'

function ToolName({ row }: { row: ToolRow }) {
  // A place on this page is a plain anchor, so the browser scrolls to it.
  if (row.href.startsWith('#')) {
    return <a href={row.href} className={LINK}>{row.name}</a>
  }
  return <Link to={row.href} className={LINK}>{row.name}</Link>
}

/**
 * `headingLevel` is the card's heading level (2 on the page, 3 under the rail's Home heading). `clubsAddress`, with the
 * rail, is where the region clubs are drawn, since the page's own #region-clubs place is not on Home.
 */
export function YourTools({ headingLevel = 2, clubsAddress, askable }: { headingLevel?: 2 | 3; clubsAddress?: string; askable?: readonly AskableEvent[] } = {}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const holder = useToolsHolder()
  // With `askable` given (the rail's page-level read), no read of its own is made.
  const ownAsks = useAskableEvents(askable === undefined && mayAsk(holder))
  const asks = askable ?? ownAsks
  const rows = [...yourToolsRows(holder), ...askerRows(asks)].map((row) =>
    clubsAddress && row.href === `#${REGION_CARD_ID}` ? { ...row, href: clubsAddress, line: 'The clubs in your region, on Clubs in your region.' } : row,
  )
  const sender = isLcaSender(holder)
  const waiting = requestsWaiting(useRequestsWaiting(sender) ?? 0)
  const [helpOpen, setHelpOpen] = useState(() => !helpSeen())
  const helpButton = useRef<HTMLButtonElement>(null)
  const helpHeading = useRef<HTMLHeadingElement>(null)
  // Where focus goes once the card has opened or closed by a person's own
  // action; null on the first draw, so the page never moves focus by itself.
  const focusNext = useRef<'card' | 'button' | null>(null)

  useEffect(() => {
    const target = focusNext.current
    focusNext.current = null
    if (target === 'card') helpHeading.current?.focus()
    if (target === 'button') helpButton.current?.focus()
  }, [helpOpen])

  if (rows.length === 0) return null

  function toggleHelp() {
    focusNext.current = helpOpen ? null : 'card'
    setHelpOpen((open) => !open)
  }

  function gotIt() {
    rememberHelpSeen()
    focusNext.current = 'button'
    setHelpOpen(false)
  }

  return (
    <section aria-labelledby="your-tools-heading" className="mb-8 rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading id="your-tools-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
          <Wrench className="size-5 text-ink" aria-hidden="true" /> Your tools
        </Heading>
        <Button
          ref={helpButton}
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 min-w-11"
          aria-expanded={helpOpen}
          aria-controls={helpOpen ? HELP_CARD_ID : undefined}
          onClick={toggleHelp}
        >
          Help
        </Button>
      </div>

      {helpOpen && (
        <div id={HELP_CARD_ID} data-slot="your-tools-help" className="mt-4 rounded-lg border bg-muted/40 p-4 text-sm text-ink">
          <h3 ref={helpHeading} tabIndex={-1} className="font-semibold">Every tool you hold is in this list.</h3>
          <p className="mt-1">Each row is one tool you hold, with what it is for:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {rows.map((row) => (
              <li key={row.id}>
                <span className="font-semibold">{row.name}</span>: {row.line}
              </li>
            ))}
          </ul>
          <p className="mt-2">A row shows a count when something waits for you.</p>
          <Button type="button" className="mt-3 min-h-11 min-w-11" onClick={gotIt}>
            Got it
          </Button>
        </div>
      )}

      <ul className="mt-4 divide-y rounded-lg border">
        {rows.map((row) => (
          <li key={row.id} data-tool={row.id} className="flex flex-col gap-1 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <ToolName row={row} />
              <p className="text-sm text-muted-foreground">{row.line}</p>
            </div>
            {row.id === 'email' && waiting && (
              <Link
                to={EMAIL_REQUESTS_HREF}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center self-start rounded-md border px-3 text-sm font-semibold text-ink underline-offset-4 hover:underline sm:self-center"
              >
                {waiting}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
