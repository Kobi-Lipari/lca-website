// src/components/dashboard/RoleTabPanels.tsx
//
// The short parts My LCA's tabs add while dashboardTabs is on: Overview's
// "Needs your attention" list, and on the roles tab (decision 112) a part
// for each role, with that role's heading, its links and what waits for it.
// The cards a part holds besides (the newsletter card, the Board photo box,
// the clubs in your region) are the long page's own, drawn by
// src/pages/DashboardPage.tsx under these.
//
// Each link here is one the long page's tools card, the navigation bar or
// Admin already offers the same person, by the same check; none opens a page
// to anyone it did not open to before.
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, type To } from 'react-router-dom'
import { Bell, Building2, CheckCircle2, Mail, Shield, Trophy, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getTournamentCreation } from '@/areas/membership/api'
import { keepersOn, photosOn } from '@/areas/clubs/switches'
import { FEATURES } from '@/lib/features'
import { formatDate } from '@/lib/format'
import { eventDateWords } from './yourTools'
import {
  ROLE_SECTION_LABELS,
  TAB_LABELS,
  itemAddress,
  placeOf,
  roleSectionId,
  type AttentionItem,
  type RoleSection,
} from './dashboardTabs'

const LINK_BUTTON = 'min-h-11 min-w-11 px-4'

/**
 * Each card's one main action: the gold button. Every other action on the
 * card is an outlined button, so a row of cards reads the same way across
 * the tab, one primary each (decision 119).
 */
const PRIMARY = `${LINK_BUTTON} bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90`

/**
 * One role's part of the roles tab: its heading, a level 2 heading under the
 * page's one level 1, and an id a link can land on, clear of the header.
 * The cards inside head themselves at level 3.
 */
export function RoleSectionFrame({ section, children }: { section: RoleSection; children: ReactNode }) {
  const id = roleSectionId(section)
  return (
    <section id={id} aria-labelledby={`${id}-heading`} data-role-section={section} className="mb-12 scroll-mt-24 last:mb-0">
      <h2 id={`${id}-heading`} className="mb-4 text-2xl font-bold text-ink">{ROLE_SECTION_LABELS[section]}</h2>
      {children}
    </section>
  )
}

/** A link to a tab of this page, keeping the address's other parameters, at the item's role for one on the roles tab. */
function TabLink({ item, children }: { item: AttentionItem; children: ReactNode }) {
  const { search } = useLocation()
  const className = 'inline-flex min-h-11 min-w-11 items-center font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2'
  if (item.href) return <Link to={item.href} className={className}>{children}</Link>
  return <Link to={itemAddress(item, search)} className={className}>{children}</Link>
}

/** A list of what waits, each a link to where it is dealt with; `empty` when there is nothing. */
function WaitingList({ items, empty, place }: { items: ReadonlyArray<AttentionItem>; empty: string; place?: (item: AttentionItem) => string }) {
  if (items.length === 0) return <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="mt-3 divide-y rounded-lg border">
      {items.map((item) => (
        <li key={item.id} data-attention={item.id} className="flex flex-col gap-1 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <TabLink item={item}>{item.words}</TabLink>
          {place && <span className="text-sm text-muted-foreground">{place(item)}</span>}
        </li>
      ))}
    </ul>
  )
}

function PanelCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mb-8 rounded-xl border bg-card p-6 shadow-sm">
      <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
        {icon} {title}
      </h3>
      {children}
    </section>
  )
}

/** Overview's list of everything waiting, from every tab; `rolesLabel` is the roles tab's name for this person. */
export function AttentionList({ items, rolesLabel = TAB_LABELS.roles }: { items: ReadonlyArray<AttentionItem>; rolesLabel?: string }) {
  // With nothing waiting, one short line rather than an empty card (decision 119); the heading stays for a screen reader.
  if (items.length === 0) {
    return (
      <section id="attention" aria-labelledby="attention-heading" className="mb-8 scroll-mt-24">
        <h2 id="attention-heading" className="sr-only">Needs your attention</h2>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CheckCircle2 className="size-4 text-ink" aria-hidden="true" /> Nothing needs your attention right now.
        </p>
      </section>
    )
  }
  return (
    <section id="attention" aria-labelledby="attention-heading" className="mb-8 scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm">
      <h2 id="attention-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
        <Bell className="size-5 text-ink" aria-hidden="true" /> Needs your attention
      </h2>
      <WaitingList items={items} empty="Nothing needs your attention right now." place={(item) => placeOf(item, rolesLabel)} />
    </section>
  )
}

/**
 * The Admin part's head: the way into Admin, and what waits for an LCA admin.
 * boardInbox adds the Board inbox for an admin or an observer with no seat,
 * who has no Board part to hold it, since the header's My LCA menu is one
 * link now (decision 121) and the inbox was one of its rows.
 */
export function AdminTabHead({ viewOnly, items, boardInbox = false }: { viewOnly: boolean; items: ReadonlyArray<AttentionItem>; boardInbox?: boolean }) {
  return (
    <PanelCard icon={<Shield className="size-5 text-ink" aria-hidden="true" />} title="Your admin tools">
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild className={PRIMARY}>
          <Link to="/admin">Admin Panel</Link>
        </Button>
        {boardInbox && (
          <Button asChild variant="outline" className={LINK_BUTTON}>
            <Link to="/board/inbox">Board inbox</Link>
          </Button>
        )}
      </div>
      {!viewOnly && (
        <>
          <h4 className="mt-6 font-semibold text-ink">Waiting for an admin</h4>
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

/** The Board part's head: the person's seats, the Board inbox and, for the President, Group email. */
export function BoardTabHead({ seats, boardInbox, groupEmail }: { seats: ReadonlyArray<SeatLine>; boardInbox: boolean; groupEmail: boolean }) {
  return (
    <PanelCard icon={<Users className="size-5 text-ink" aria-hidden="true" />} title="Your Board seat">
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
            <Button asChild className={PRIMARY}>
              <Link to="/board/inbox">Board inbox</Link>
            </Button>
          )}
          {groupEmail && (
            <Button asChild variant={boardInbox ? 'outline' : undefined} className={boardInbox ? LINK_BUTTON : PRIMARY}>
              <Link to="/admin/email">Group email</Link>
            </Button>
          )}
        </div>
      )}
    </PanelCard>
  )
}

/** The My region part's head: what waits for review in the region. The clubs follow it. */
export function RegionTabHead({ items, regionOpen, clubsLink, onLca }: { items: ReadonlyArray<AttentionItem>; regionOpen: boolean; clubsLink?: To; onLca?: number | null }) {
  return (
    <PanelCard icon={<Building2 className="size-5 text-ink" aria-hidden="true" />} title="Waiting for your review">
      {regionOpen ? (
        <>
          <WaitingList items={items} empty="Nothing in your region is waiting for your review right now." />
          {!!onLca && (
            <p className="mt-3 text-sm text-ink">
              {onLca === 1 ? '1 region event is' : `${onLca} region events are`} waiting on LCA.{' '}
              <Link to="/workspace/region" className="font-medium underline underline-offset-4">Open My region</Link>
            </p>
          )}
        </>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          {clubsLink ? (
            <>Your region’s clubs are on <Link to={clubsLink} className="font-medium text-ink underline underline-offset-4">Clubs in your region</Link>.</>
          ) : (
            <>Your region’s clubs are listed below.</>
          )}
        </p>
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

/** The Tournaments part: each event the person directs, the workspace, and New tournament for whoever may create. */
export function TournamentsTabHead({ events, standing }: { events: ReadonlyArray<DirectedEvent>; standing: boolean }) {
  const creates = useStandingCreates(standing)
  return (
    <PanelCard icon={<Trophy className="size-5 text-ink" aria-hidden="true" />} title="Events you direct">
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
        <Button asChild className={PRIMARY}>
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

/** The My club part: the club page's editor, its photos there, the workspace and New tournament, as a club rep has them. */
export function ClubTabHead({ clubId, creates }: { clubId: string; creates: boolean }) {
  return (
    <PanelCard icon={<Building2 className="size-5 text-ink" aria-hidden="true" />} title="Your club">
      <p className="mt-3 text-sm text-muted-foreground">
        Changes you make to your club’s page go to your regional representative and an LCA admin for review.
        {photosOn() && ' Your club’s photos are edited on the same page.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild className={PRIMARY}>
          <Link to={keepersOn() ? `/my/club/${clubId}` : `/admin/clubs/${clubId}`}>Edit club page</Link>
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

/** The Mail part's head, for the Media manager: Group email, News posts and banners, and what waits. The newsletter card follows it. */
export function MailTabHead({ items }: { items: ReadonlyArray<AttentionItem> }) {
  return (
    <PanelCard icon={<Mail className="size-5 text-ink" aria-hidden="true" />} title="Your mail tools">
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild className={PRIMARY}>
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

/**
 * The Email item's list under its newsletter card, with the rail: the announce requests from clubs and the addresses on
 * the Not delivered list, the two things the item's count is made of.
 */
export function EmailTabHead({ items }: { items: ReadonlyArray<AttentionItem> }) {
  return (
    <PanelCard icon={<Mail className="size-5 text-ink" aria-hidden="true" />} title="Waiting in Email">
      <WaitingList items={items} empty="Nothing is waiting in Email right now." />
    </PanelCard>
  )
}
