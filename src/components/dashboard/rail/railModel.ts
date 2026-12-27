// src/components/dashboard/rail/railModel.ts
//
// The rail of My LCA (decision 126): its groups and items, who has each, and
// the count each carries. Plain data and pure functions of the tabs' own
// holder (src/components/dashboard/dashboardTabs.ts), a few facts and the
// answers My LCA already has; no switch is read here and nothing is drawn.
//
// Groups, in order: Me, then a group for each role the person holds in the
// order the page uses today (Admin, Board, Region, Tournaments, My club,
// Mail), then Account. A role's group is there under the very rule the roles
// tab's part of that name has (roleTabs), so no one gains a role's items they
// did not have a part for. Every page an item links to keeps its own guard,
// and the server its own checks.
//
// A count means only what waits on this person. None is drawn for 0, and one
// whose answer failed, or that is not asked of the person, is left out
// (null), never drawn as 0.
import { roleTabs, type RoleSection, type TabsHolder } from '@/components/dashboard/dashboardTabs'
import type { RailItemId } from '@/components/dashboard/rail/railAddress'
import {
  announceAllowed,
  centralToday,
  dayOf,
  entriesOwing,
  membershipState,
  todoRows,
  type TodoFacts,
} from '@/components/dashboard/rail/todoRules'

export const RAIL_GROUP_IDS = ['me', 'admin', 'board', 'region', 'tournaments', 'club', 'mail', 'account'] as const
export type RailGroupId = (typeof RAIL_GROUP_IDS)[number]

export const RAIL_GROUP_LABELS: Record<RailGroupId, string> = {
  me: 'Me',
  admin: 'Admin',
  board: 'Board',
  region: 'Region',
  tournaments: 'Tournaments',
  club: 'My club',
  mail: 'Mail',
  account: 'Account',
}

export const RAIL_ITEM_LABELS: Record<RailItemId, string> = {
  home: 'Home',
  registrations: 'Registrations',
  membership: 'Membership',
  family: 'Family',
  club: 'My club',
  announce: 'Announce an event',
  events: 'Events you direct',
  review: 'Review queue',
  clubs: 'Clubs in your region',
  inbox: 'Board inbox',
  entry: 'Board page entry',
  admin: 'Waiting for an admin',
  email: 'Email',
  mail: 'Mail tools',
  profile: 'Profile',
  security: 'Security',
  payments: 'Payments',
  support: 'Support',
}

/** What the rail needs to know about the person, beyond the tabs' holder. */
export interface RailPerson extends TabsHolder {
  /** A child account: a row with a guardian. Children do not have the Family item. */
  readonly childAccount: boolean
  /** Who sends the LCA newsletter (an LCA admin, the President seat's holder, the Media manager), with its page on. */
  readonly sendsNewsletter: boolean
  /** The mailAsk switch: clubs and directors may ask LCA to announce an event. */
  readonly mailAsk: boolean
  /** The mailOnePage switch: the one Email page the requests go to. Announce an event needs both it and mailAsk. */
  readonly mailOnePage: boolean
  /** The memberPayments switch: the Payments item, what the person has paid with its receipts. Left out, there is none. */
  readonly payments?: boolean
}

export interface RailItem {
  readonly id: RailItemId
  readonly label: string
}

export interface RailGroup {
  readonly id: RailGroupId
  readonly label: string
  readonly items: ReadonlyArray<RailItem>
}

/** The rule of mayAsk (yourTools.ts) over the rail's person: switches on, and a club rep with a club or a director of an event. */
export function mayAskAnnounce(person: RailPerson): boolean {
  if (!announceAllowed(person) || person.role === 'lca_admin') return false
  return (person.role === 'club_rep' && !!person.clubId) || person.directedTournaments > 0
}

const item = (id: RailItemId): RailItem => ({ id, label: RAIL_ITEM_LABELS[id] })

/**
 * The rail's groups for a person, in order, each with its items in order. A
 * group with no item is left out.
 * - Me: Home, Registrations, Membership always; Family for an adult who is
 *   not a guest and not a child account.
 * - Admin: Waiting for an admin; Email for an LCA admin.
 * - Board: Board inbox; Board page entry for a seat holder; Email for the
 *   President who is no admin and not the Media manager.
 * - Region: Review queue and Clubs in your region.
 * - Tournaments: Events you direct (and Announce an event for a director who
 *   is no club rep).
 * - My club: My club, and Announce an event.
 * - Mail: Mail tools, and Email for the Media manager.
 * - Account: Profile, Security, Support; Payments before Support with the memberPayments switch on.
 */
export function railGroups(person: RailPerson): RailGroup[] {
  const sections = roleTabs(person)
  const has = (section: RoleSection) => sections.includes(section)
  const items: Record<RailGroupId, RailItemId[]> = { me: [], admin: [], board: [], region: [], tournaments: [], club: [], mail: [], account: [] }

  items.me.push('home', 'registrations', 'membership')
  if (person.accountRole !== 'guest' && !person.childAccount) items.me.push('family')

  if (has('admin')) items.admin.push('admin')
  if (has('board')) {
    items.board.push('inbox')
    if (person.seats > 0) items.board.push('entry')
  }
  if (has('region')) items.region.push('review', 'clubs')
  if (has('tournaments')) items.tournaments.push('events')
  if (has('club')) items.club.push('club')
  if (has('mail')) items.mail.push('mail')

  // Announce an event: a club rep's, or else a director's; one item, in the first group that is the person's. Only for
  // someone the server is asked about (mayAsk): a club rep with a club or a director of an event, never an LCA admin, so
  // a standing director with no event has none.
  if (mayAskAnnounce(person)) {
    if (has('club')) items.club.push('announce')
    else if (has('tournaments')) items.tournaments.push('announce')
  }

  // Email: one item, in the part of whoever sends the newsletter that holds its card: the Media manager's Mail, an LCA admin's Admin, the President's Board.
  if (person.sendsNewsletter) {
    const home: RailGroupId = person.mediaManager && has('mail') ? 'mail' : person.role === 'lca_admin' ? 'admin' : 'board'
    if (items[home].length > 0) items[home].push('email')
  }

  items.account.push('profile', 'security')
  if (person.payments) items.account.push('payments')
  items.account.push('support')

  return RAIL_GROUP_IDS.filter((id) => items[id].length > 0).map((id) => ({ id, label: RAIL_GROUP_LABELS[id], items: items[id].map(item) }))
}

/** Every item the person has, in the rail's order. */
export function railItemIds(person: RailPerson): RailItemId[] {
  return railGroups(person).flatMap((group) => group.items.map((i) => i.id))
}

/** A count, or null for none to draw: 0 and a count that could not be had are both null. */
const shown = (n: number | null): number | null => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null)

const sumKnown = (...parts: Array<number | null>): number | null => {
  const known = parts.filter((p): p is number => typeof p === 'number')
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0)
}

/**
 * What waits on the person, by item. Only items the person has appear; an
 * item with nothing waiting, or whose answer is not known, is null.
 * - Home: the rows of To do.
 * - Registrations: entries with a payment pending for an event not past, their children's included.
 * - Membership: 1 when the LCA membership is expired.
 * - Waiting for an admin (an LCA admin): club requests and events in review. Review queue (a regional seat): club
 *   requests, since only an LCA admin approves an event.
 * - Board page entry: 1 when the photo or bio is missing.
 * - Email: announce requests waiting and addresses not delivered, as its panel lists them.
 * - Mail tools: addresses not delivered, for a person with no Email item.
 * - Announce an event: own events that can be announced and have no request yet, not past.
 * - Events you direct: the ones still to come.
 * - Support: tickets answered and waiting on the person.
 * Nothing waits on Family, My club, Clubs in your region, Board inbox (the code holds no unread count), Profile, Security or Payments.
 */
export function railCounts(person: RailPerson, facts: TodoFacts, now: Date, directed: ReadonlyArray<{ readonly date: string; readonly status: string }> = []): Partial<Record<RailItemId, number | null>> {
  const have = new Set(railItemIds(person))
  const today = centralToday(now)
  const out: Partial<Record<RailItemId, number | null>> = {}
  const set = (id: RailItemId, n: number | null) => {
    if (have.has(id)) out[id] = shown(n)
  }

  set('home', todoRows(facts, now).length)
  set('registrations', facts.registrations ? entriesOwing(facts.registrations, now).length : null)
  // Only a membership that ended waits to be renewed: someone who never joined has nothing to renew.
  set('membership', facts.member ? (membershipState(facts.member, today) === 'expired' ? 1 : 0) : null)
  const queue = sumKnown(facts.clubRequests, facts.eventsInReview)
  set('admin', person.role === 'lca_admin' ? queue : null)
  set('review', facts.reviewItem === 'review' ? facts.clubRequests : null)
  set('entry', facts.boardEntryMissing === null ? null : facts.boardEntryMissing ? 1 : 0)
  // The Email panel lists the announce requests and the addresses not delivered, so the Email count is both; Mail tools
  // has none of its own then. Without an Email item, Mail tools keeps the not delivered count.
  set('email', sumKnown(facts.announceRequests, facts.notDelivered))
  set('mail', have.has('email') ? null : facts.notDelivered)
  set('announce', facts.announceOn && facts.announceEvents ? facts.announceEvents.filter((e) => e.canAnnounce && !e.hasRequest && (dayOf(e.date) ?? '') >= today).length : null)
  set('events', directed.filter((e) => e.status === 'upcoming' && (dayOf(e.date) ?? '') >= today).length)
  set('support', facts.answeredTickets ? facts.answeredTickets.length : null)
  for (const id of have) if (!(id in out)) out[id] = null
  return out
}

/** What a phone's tab shows for a group: the sum of its items' counts, or null for none. */
export function groupCount(group: RailGroup, counts: Partial<Record<RailItemId, number | null>>): number | null {
  const known = group.items.map((i) => counts[i.id]).filter((n): n is number => typeof n === 'number')
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0)
}

/**
 * The spoken name of an item: its label, and when a count waits, what it
 * means ("Review queue, 4 waiting"), so the count is never only in a pill.
 */
export function itemSpokenName(item: RailItem, count: number | null): string {
  return count === null ? item.label : `${item.label}, ${count.toLocaleString('en-US')} waiting`
}

