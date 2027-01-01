// src/components/dashboard/yourTools.ts
//
// The rows of Your tools, the section at the top of My LCA while mailOnePage
// is on (part A of the one mail page): each tool a leader holds, one row
// each, with its name, one plain line on what it does, and where it goes.
// A row is drawn exactly when today's link to the same place is: the
// navigation bar's account links (useAccountLinks in
// src/components/layout/Navbar.tsx) and the dashboard's tools card, with
// the same role helpers from src/areas/admin/roles.ts. Plain data, so the
// rules can be tested without drawing the page.
import { WORKSPACE_ROLES, canAccessAdmin, type MemberRole } from '@/areas/admin/roles'
import { FEATURES, type Features } from '@/lib/features'
import { formatDate } from '@/lib/format'
import { adminRowFor, navLabel } from '@/lib/nav'
import { requestStateWords, type RequestState } from '@domain/mail/announceRequests'

/** What the rows need to know about the person signed in. */
export interface ToolsHolder {
  /** The role the sign-in context resolves. */
  readonly role: MemberRole
  /** The account's own stored role: a guest account resolves to member, so only this tells it apart. */
  readonly accountRole: string | null
  /** The club a club rep represents. */
  readonly clubId: string | null
  /** A current seat, an LCA admin or a view-only admin, as the sign-in context works it out. */
  readonly isBoardMember: boolean
  /** Holds the President seat (holdsPresidentSeat). */
  readonly president: boolean
  /** Holds the President seat or the Secretary-Treasurer seat (holdsMailArchiveSeat): with an LCA admin, who may read the mail archive. */
  readonly archiveSeat: boolean
  /** Holds the President seat or the Media manager seat (holdsSponsorSeat): with an LCA admin, who may manage the sponsors. */
  readonly sponsorSeat?: boolean
  /** Holds the President seat or the Media manager seat (holdsSitePhotosSeat): with an LCA admin, who may manage the site's photos. */
  readonly photosSeat?: boolean
  /** Holds the Secretary - Treasurer seat (holdsSecretaryTreasurerSeat). */
  readonly treasurerSeat?: boolean
  /** Holds a regional representative's seat, whether or not their region has a club yet. */
  readonly regionalSeat?: boolean
  /** Holds the Scholastic Director seat (holdsScholasticSeat). */
  readonly scholasticSeat?: boolean
  /** Holds the President seat or the Secretary-Treasurer seat (holdsMoneySeat): with an LCA admin, who may read the payment records. */
  readonly moneySeat?: boolean
  /** The Media manager seat's holder, as useMediaManager answers it for the navigation bar. */
  readonly mediaManager: boolean
  /** The events the person directs. */
  readonly directedTournaments: ReadonlyArray<{ readonly id: string; readonly name: string; readonly date?: string | null }>
  /** How many clubs a regional seat covers. */
  readonly managedClubs: number
}

/** One row of Your tools. */
export interface ToolRow {
  /** Stable and unique among the rows: a key, and a test's handle. */
  readonly id: string
  /** The link's words. */
  readonly name: string
  /** One plain line on what the tool does. */
  readonly line: string
  /** Where the name goes. A "#" address is a place further down My LCA itself. */
  readonly href: string
}

/** The Email row's address: the one mail page. */
export const EMAIL_HREF = '/admin/mail'

/** The Mail archive row's address: the archive page. */
export const MAIL_ARCHIVE_HREF = '/admin/mail-archive'

/** The Sponsors row's address: the sponsors page. */
export const SPONSORS_HREF = '/admin/sponsors'
/** The Money row's address: the page. */
export const MONEY_HREF = '/admin/money'
/** The Site photos row's address: the page. */
export const SITE_PHOTOS_HREF = '/admin/site-photos'

/** Where the Email row's count goes: the mail page's Requests tab. */
export const EMAIL_REQUESTS_HREF = '/admin/mail?tab=requests'

/** The id of the dashboard's "Clubs in your region" card, which the region row points to when My region is not open to the person. */
export const REGION_CARD_ID = 'region-clubs'

/**
 * Whether the person sends LCA's mail: an LCA admin, the President seat's
 * holder or the Media manager seat's holder. The same rule as the navigation
 * bar's Group email and Newsletter links, read together: the person is
 * offered either one today.
 */
export function isLcaSender(holder: ToolsHolder, features: Features = FEATURES): boolean {
  const groupEmail = holder.mediaManager || (holder.president && !canAccessAdmin(holder.role))
  const newsletter = features.mailPage && (holder.role === 'lca_admin' || holder.president || holder.mediaManager)
  return groupEmail || newsletter
}

/** The words of the Email row's count, or null when nothing waits. */
export function requestsWaiting(count: number): string | null {
  if (!Number.isInteger(count) || count <= 0) return null
  return count === 1 ? '1 request from a club waiting' : `${count.toLocaleString('en-US')} requests from clubs waiting`
}

/** The year of a date or an instant as Central time reads it, taken from the date's own words ("Sat, Dec 13, 2025"). */
const yearOf = (value: string | Date) => formatDate(value, { year: true }).slice(-4)

/**
 * An event's date with its weekday, and with its year when that is not this
 * year in Central time: "Sat, Dec 12", or "Sat, Dec 13, 2025".
 */
export function eventDateWords(date: string, today: Date = new Date()): string {
  return formatDate(date, { year: yearOf(date) !== yearOf(today) })
}

/**
 * The rows of Your tools for this person, in order; none for a member who
 * holds no tool. `today` is the day an event's year is read against.
 */
export function yourToolsRows(holder: ToolsHolder, features: Features = FEATURES, today: Date = new Date()): ToolRow[] {
  const rows: ToolRow[] = []
  const { role } = holder

  if (canAccessAdmin(role)) {
    // The view-only roles are named as the new header's My LCA menu names them (adminRowFor).
    rows.push(
      adminRowFor(role) === 'adminViewOnly'
        ? { id: 'admin', name: navLabel('adminViewOnly'), line: 'See members, events and clubs.', href: '/admin' }
        : { id: 'admin', name: 'Admin panel', line: 'Members, events, clubs and the site’s settings.', href: '/admin' },
    )
  } else if (WORKSPACE_ROLES.includes(role) || holder.directedTournaments.length > 0 || holder.scholasticSeat) {
    rows.push({ id: 'workspace', name: 'Workspace', line: 'Your LCA work, in one place.', href: '/workspace' })
  }

  // The Scholastic Director's events are in the Workspace, which the Workspace row above reaches; a view-only role has
  // the Admin row instead, so it gets a row of its own. An LCA admin makes them in Admin.
  if (holder.scholasticSeat && role !== 'lca_admin' && canAccessAdmin(role)) {
    rows.push({ id: 'scholastic-events', name: 'Scholastic events', line: 'Create and run LCA scholastic events. Free events for now.', href: '/workspace?tab=events' })
  }

  if (isLcaSender(holder, features)) {
    rows.push({ id: 'email', name: 'Email', line: 'Write the newsletter, a letter to chosen people, or a tournament advertisement.', href: EMAIL_HREF })
  }

  // A seat holder whose role Admin does not let in reaches these two parts of it, which the Email page's row does not
  // name: News posts and site banners for the media manager, and the annual meeting's details for them and the President.
  if (!canAccessAdmin(role) && features.mailTools && holder.mediaManager) {
    rows.push({ id: 'news-posts', name: 'News posts and banners', line: 'Write the News posts and the site banners.', href: '/admin/news' })
  }
  if (!canAccessAdmin(role) && (holder.president || (features.mailTools && holder.mediaManager))) {
    rows.push({ id: 'meeting', name: 'Annual meeting details', line: 'The date and the way to join, shown on the Annual meeting page.', href: '/admin/meeting' })
  }

  // Board documents are changed on their own pages: the President and the Secretary - Treasurer.
  if (role !== 'lca_admin' && (holder.president || holder.treasurerSeat)) {
    rows.push({ id: 'documents', name: 'Minutes and reports', line: features.recordsPage ? 'Post minutes, treasurer’s reports, bylaws and amendments.' : 'Post minutes and treasurer’s reports. Bylaws are on the Bylaws page.', href: features.recordsPage ? '/about/records#manage' : '/about/minutes' })
  }

  // The mail archive (mailArchive): an LCA admin, and the holders of the President and Secretary-Treasurer seats whatever their role.
  if (features.mailArchive && (role === 'lca_admin' || holder.archiveSeat)) {
    rows.push({ id: 'mail-archive', name: 'Mail archive', line: 'Read the mail sent to LCA addresses, kept for the years ahead.', href: MAIL_ARCHIVE_HREF })
  }

  // The sponsors (sponsors): an LCA admin, and the holders of the President and Media manager seats whatever their role.
  if (features.sponsors && (role === 'lca_admin' || holder.sponsorSeat)) {
    rows.push({ id: 'sponsors', name: 'Sponsors', line: 'Add or change the sponsors shown on the home page, and the sponsorship package link.', href: SPONSORS_HREF })
  }

  // Site photos (sitePhotos): an LCA admin, and the holders of the President and Media manager seats whatever their role.
  if (features.sitePhotos && features.siteSettings && (role === 'lca_admin' || holder.photosSeat)) {
    rows.push({ id: 'site-photos', name: 'Site photos', line: 'Choose the photos the site shows at the top of its pages.', href: SITE_PHOTOS_HREF })
  }

  // The member list and its download: the Secretary - Treasurer, whatever their role. An LCA admin has them in Admin.
  if (role !== 'lca_admin' && holder.treasurerSeat) {
    rows.push({ id: 'member-list', name: 'Member list', line: 'Look up members and download the list.', href: '/board/members' })
  }

  // Not a role check: a current seat, as the navigation bar's Board inbox link reads it.
  if (holder.isBoardMember) {
    rows.push({ id: 'board-inbox', name: 'Board inbox', line: 'Messages sent to the board, and the answers.', href: '/board/inbox' })
  }

  // Money: an LCA admin, and the holders of the President and Secretary-Treasurer seats whatever their role.
  if (role === 'lca_admin' || holder.moneySeat) {
    rows.push({ id: 'money', name: 'Money', line: 'Payments and donations, with totals and a download.', href: MONEY_HREF })
  }

  if (role === 'club_rep' && holder.clubId) {
    rows.push({ id: 'club-page', name: 'Your club’s page', line: 'Edit what people see about your club.', href: features.clubKeepers ? `/my/club/${holder.clubId}` : `/admin/clubs/${holder.clubId}` })
  }

  // My region opens for anyone its guard lets in, which is the dashboard's own
  // rule for "Open My region": clubKeepers on and not a guest account. Anyone
  // else is pointed at the club list further down the page.
  if (role !== 'lca_admin' && (holder.managedClubs > 0 || (features.clubKeepers && holder.regionalSeat && holder.accountRole !== 'guest'))) {
    const regionOpen = features.clubKeepers && holder.accountRole !== 'guest'
    rows.push(
      regionOpen
        ? { id: 'my-region', name: 'My region’s clubs', line: 'Check and update the clubs in your region.', href: '/workspace/region' }
        : { id: 'my-region', name: 'My region’s clubs', line: 'The clubs in your region, listed further down this page.', href: `#${REGION_CARD_ID}` },
    )
  }

  // As the dashboard's tools card has it: an LCA admin manages every event from Admin.
  if (role !== 'lca_admin') {
    for (const t of holder.directedTournaments) {
      const when = t.date ? eventDateWords(t.date, today) : ''
      rows.push({
        id: `event-${t.id}`,
        name: `Manage ${t.name}`,
        line: when ? `${when}. Entries, sections and the event’s details.` : 'Entries, sections and the event’s details.',
        href: `/admin/tournaments/${t.id}`,
      })
    }
  }

  // The asker's rows, "Ask LCA to announce" one per event a club rep or organizer can announce, are askerRows below:
  // they need the server's answer, so My LCA adds them once it has it.
  return rows
}

/** One event the person runs, as the server's read of their requests gives it (GET announce-requests?mine=1). */
export interface AskableEvent {
  readonly eventId: string
  readonly eventName: string
  /** The first day, "YYYY-MM-DD". */
  readonly startDate: string
  readonly state: RequestState
  readonly askedAt: string | null
  readonly sentCount: number | null
  readonly sentAt: string | null
  readonly canAsk: boolean
  /** The event is marked completed, which can be on its last day, before it counts as past. */
  readonly finished?: boolean
}

/**
 * Whether My LCA asks the server for the person's events to announce: while mailOnePage and mailAsk are on, for a club
 * rep of a club or a director of an event, and never an LCA admin, who sends rather than asks.
 */
export function mayAsk(holder: ToolsHolder, features: Features = FEATURES): boolean {
  if (!features.mailOnePage || !features.mailAsk || holder.role === 'lca_admin') return false
  return (holder.role === 'club_rep' && !!holder.clubId) || holder.directedTournaments.length > 0
}

/** Where an event's asker row goes: the asker's view of the one Email page. */
export const askHref = (eventId: string) => `/admin/tournaments/${encodeURIComponent(eventId)}/announce`

/**
 * The asker's rows of Your tools (part D of the one mail page, choice 8): one for each event the person runs that may
 * be announced or already has a request, in the server's order, each with the request's state in the words the event
 * pages use ("Asked on Mon, Dec 7, 2026", "Being written", "Sent to 412 people on ..."), or, before any request, the
 * event's date and what the row is for. Only while mailOnePage and mailAsk are on.
 */
export function askerRows(events: readonly AskableEvent[], features: Features = FEATURES, today: Date = new Date()): ToolRow[] {
  if (!features.mailOnePage || !features.mailAsk) return []
  return events
    .filter((e) => e.canAsk || e.state !== 'none')
    .map((e) => {
      const state = requestStateWords({ state: e.state, askedAt: e.askedAt, sentCount: e.sentCount, sentAt: e.sentAt })
      const line = state ? `${state}.`.replace(/\.\.$/, '.') : `${eventDateWords(e.startDate, today)}. Write the email you would like LCA to send about it.`
      return { id: `ask-${e.eventId}`, name: `Ask LCA to announce ${e.eventName}`, line, href: askHref(e.eventId) }
    })
}
