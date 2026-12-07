// src/components/dashboard/RoleTabPanels.tsx
//
// The short parts My LCA's tabs add while dashboardTabs is on: Overview's
// "Needs your attention" list, and the head of each role tab with that role's
// links and what waits for it. The cards a tab holds besides (the newsletter
// card, the Board photo box, the clubs in your region) are the long page's
// own, drawn by src/pages/DashboardPage.tsx under these.
//
// Each link here is one the long page's tools card, the navigation bar or
// Admin already offers the same person, by the same check; none opens a page
// to anyone it did not open to before.
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, Building2, Mail, Shield, Trophy, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getTournamentCreation } from '@/areas/membership/api'
import { photosOn } from '@/areas/clubs/switches'
import { FEATURES } from '@/lib/features'
import { formatDate } from '@/lib/format'
import { eventDateWords } from './yourTools'
import { TAB_LABELS, searchForTab, type AttentionItem } from './dashboardTabs'

const LINK_BUTTON = 'min-h-11 min-w-11 px-4'

/** A link to a tab of this page, keeping the address's other parameters. */
function TabLink({ item, children }: { item: AttentionItem; children: ReactNode }) {
  const { search } = useLocation()
  const className = 'inline-flex min-h-11 min-w-11 items-center font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2'
  if (item.href) return <Link to={item.href} className={className}>{children}</Link>
  return <Link to={{ search: searchForTab(search, item.tab) }} className={className}>{children}</Link>
}

/** A list of what waits, each a link to where it is dealt with; `empty` when there is nothing. */
function WaitingList({ items, empty, showTab }: { items: ReadonlyArray<AttentionItem>; empty: string; showTab?: boolean }) {
  if (items.length === 0) return <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="mt-3 divide-y rounded-lg border">
      {items.map((item) => (
        <li key={item.id} data-attention={item.id} className="flex flex-col gap-1 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <TabLink item={item}>{item.words}</TabLink>
          {showTab && <span className="text-sm text-muted-foreground">{TAB_LABELS[item.tab]} tab</span>}
        </li>
      ))}
    </ul>
  )
}

function PanelCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mb-8 rounded-xl border bg-card p-6 shadow-sm">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        {icon} {title}
      </h2>
      {children}
    </section>
  )
}

/** Overview's list of everything waiting, from every tab. */
export function AttentionList({ items }: { items: ReadonlyArray<AttentionItem> }) {
  return (
    <section id="attention" aria-labelledby="attention-heading" className="mb-8 scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm">
      <h2 id="attention-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
        <Bell className="size-5 text-gold-ink" aria-hidden="true" /> Needs your attention
      </h2>
      <WaitingList items={items} empty="Nothing needs your attention right now." showTab />
    </section>
  )
}

/** The Admin tab's head: the way into Admin, and what waits for an LCA admin. */
export function AdminTabHead({ viewOnly, items }: { viewOnly: boolean; items: ReadonlyArray<AttentionItem> }) {
  return (
    <PanelCard icon={<Shield className="size-5 text-gold-ink" aria-hidden="true" />} title="Admin">
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild className={`${LINK_BUTTON} bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90`}>
          <Link to="/admin">Admin Panel</Link>
        </Button>
      </div>
      {!viewOnly && (
        <>
          <h3 className="mt-6 font-semibold text-ink">Waiting for an admin</h3>
          <WaitingList items={items} empty="Nothing is waiting for an admin right now." />
        </>
      )}
    </PanelCard>
  )
}

/** The seats a person holds, as GET /api/board/my-seats names them. */
export interface SeatLine {
  readonly id: string
  readonly role: string
  readonly started_at: string
}

/** The Board tab's head: the person's seats, the Board inbox and, for the President, Group email. */
export function BoardTabHead({ seats, boardInbox, groupEmail }: { seats: ReadonlyArray<SeatLine>; boardInbox: boolean; groupEmail: boolean }) {
  return (
    <PanelCard icon={<Users className="size-5 text-gold-ink" aria-hidden="true" />} title="Your Board seat">
      {seats.length > 0 ? (
        <ul className="mt-3 space-y-1 text-sm">
          {seats.map((seat) => (
            <li key={seat.id}>
              <span className="font-semibold text-ink">{seat.role}</span>
              <span className="text-muted-foreground">, since {formatDate(seat.started_at, { year: true })}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">You serve as an LCA officer.</p>
      )}
      {(boardInbox || groupEmail) && (
        <div className="mt-4 flex flex-wrap gap-3">
          {boardInbox && (
            <Button asChild variant="outline" className={LINK_BUTTON}>
              <Link to="/board/inbox">Board inbox</Link>
            </Button>
          )}
          {groupEmail && (
            <Button asChild variant="outline" className={LINK_BUTTON}>
              <Link to="/admin/email">Group email</Link>
            </Button>
          )}
        </div>
      )}
    </PanelCard>
  )
}

/** The My region tab's head: what waits for review in the region. The clubs follow it. */
export function RegionTabHead({ items, regionOpen }: { items: ReadonlyArray<AttentionItem>; regionOpen: boolean }) {
  return (
    <PanelCard icon={<Building2 className="size-5 text-gold-ink" aria-hidden="true" />} title="Waiting for your review">
      {regionOpen ? (
        <WaitingList items={items} empty="Nothing in your region is waiting for your review right now." />
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Your region’s clubs are listed below.</p>
      )}
    </PanelCard>
  )
}

/** The events a person directs, as the sign-in context holds them. */
export interface DirectedEvent {
  readonly id: string
  readonly name: string
  readonly date?: string | null
}

/**
 * Whether a standing director may create an event, asked of the server only
 * with standingDirectors on, as the workspace asks it; false until answered.
 */
function useStandingCreates(standing: boolean): boolean {
  const [creates, setCreates] = useState(false)
  useEffect(() => {
    if (!standing) return
    let current = true
    getTournamentCreation()
      .then((answer) => { if (current) setCreates(answer.canCreate === true) })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [standing])
  return standing && creates
}

/** The Tournaments tab: each event the person directs, the workspace, and New tournament for whoever may create. */
export function TournamentsTabHead({ events, standing }: { events: ReadonlyArray<DirectedEvent>; standing: boolean }) {
  const creates = useStandingCreates(standing)
  return (
    <PanelCard icon={<Trophy className="size-5 text-gold-ink" aria-hidden="true" />} title="Events you direct">
      {events.length > 0 ? (
        <ul className="mt-3 divide-y rounded-lg border">
          {events.map((t) => (
            <li key={t.id} className="flex flex-col gap-1 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <Link to={`/admin/tournaments/${t.id}`} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2">
                Manage {t.name}
              </Link>
              {t.date && <span className="text-sm text-muted-foreground">{eventDateWords(t.date)}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No events to direct right now.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild variant="outline" className={LINK_BUTTON}>
          <Link to="/workspace">Open workspace</Link>
        </Button>
        {creates && (
          <Button asChild className={`${LINK_BUTTON} bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90`}>
            <Link to="/workspace?tab=events">New tournament</Link>
          </Button>
        )}
      </div>
    </PanelCard>
  )
}

/** The My club tab: the club page's editor, its photos there, the workspace and New tournament, as a club rep has them. */
export function ClubTabHead({ clubId, creates }: { clubId: string; creates: boolean }) {
  return (
    <PanelCard icon={<Building2 className="size-5 text-gold-ink" aria-hidden="true" />} title="Your club">
      <p className="mt-3 text-sm text-muted-foreground">
        Changes you make to your club’s page go to your regional representative and an LCA admin for review.
        {photosOn() && ' Your club’s photos are edited on the same page.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild className={`${LINK_BUTTON} bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90`}>
          <Link to={`/admin/clubs/${clubId}`}>Edit club page</Link>
        </Button>
        <Button asChild variant="outline" className={LINK_BUTTON}>
          <Link to="/workspace">Open workspace</Link>
        </Button>
        {creates && (
          <Button asChild variant="outline" className={LINK_BUTTON}>
            <Link to="/workspace?tab=events">New tournament</Link>
          </Button>
        )}
      </div>
    </PanelCard>
  )
}

/** The Mail tab's head, for the Media manager: Group email, News posts and banners, and what waits. The newsletter card follows it. */
export function MailTabHead({ items }: { items: ReadonlyArray<AttentionItem> }) {
  return (
    <PanelCard icon={<Mail className="size-5 text-gold-ink" aria-hidden="true" />} title="Mail">
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild variant="outline" className={LINK_BUTTON}>
          <Link to="/admin/email">Group email</Link>
        </Button>
        {FEATURES.mailTools && (
          <>
            <Button asChild variant="outline" className={LINK_BUTTON}>
              <Link to="/admin/news">News posts</Link>
            </Button>
            <Button asChild variant="outline" className={LINK_BUTTON}>
              <Link to="/admin/announcements">Site banners</Link>
            </Button>
          </>
        )}
      </div>
      <WaitingList items={items} empty="Nothing is waiting for you in mail right now." />
    </PanelCard>
  )
}
