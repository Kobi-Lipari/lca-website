// src/components/dashboard/rail/todoRules.ts
//
// What is on the To do list of Home, with the rail on (decision 126): the
// twelve ranks, as pure functions of the answers My LCA already has and the
// day it is, in Central time. Nothing here asks the server for anything,
// reads a switch or draws a thing.
//
// The first row is the hero; at most two more show, and the rest sit behind
// "Show n more" (splitTodo). Rows are in rank order; two rows of one rank go
// by the soonest date, then the oldest request. Never on the list: an entry
// on the waitlist (its status only), a checked in entry, a past event, and a
// waiver, which the code has none of.
//
//  1 payment pending, the event within 7 days     Pay for (name)'s entry in (event)   Pay now
//  2 payment pending, the event later             the same
//  3 no LCA membership, or it ended               Join LCA, or Renew membership
//  4 role queues with a count                     Review (n) club requests, then events
//  5 announce requests waiting                    Open requests
//  6 own event within 30 days, can be announced   Ask LCA to announce
//  7 Board entry without a photo or bio           Add photo and bio
//  8 addresses on the Not delivered list          Review
//  9 a support ticket answered                    Open ticket
// 10 US Chess ID missing with an entry in a rated event, or its expiry before the event
// 11 LCA membership ends within 30 days           Renew early
// 12 family membership, no children added         Add your children
import type { ApiMember } from '@/areas/membership/api'
import type { ApiRegistration } from '@/areas/registration/api'
import { longDate, todayCentral } from '@/areas/households/childPageWords'
import type { RailItemId } from '@/components/dashboard/rail/railAddress'
import type { AskableEvent } from '@/components/dashboard/yourTools'
import { isCancelled } from '@domain/events/cancelled'

/** The days before an event that a payment still owing comes first. */
export const PAY_SOON_DAYS = 7
/** The days before an own event that Ask LCA to announce is offered, and before the membership's end that Renew early is. */
export const WINDOW_DAYS = 30

/** What a row's button does: pay an entry, open a page, or open an item of the rail. */
export type TodoAction =
  | { readonly kind: 'pay'; readonly registrationId: string }
  | { readonly kind: 'link'; readonly href: string }
  | { readonly kind: 'item'; readonly item: RailItemId; /** A parameter to keep in the address, such as family=setup. */ readonly search?: string }

export type TodoRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12

export interface TodoRow {
  /** Stable and unique: a key, and a test's handle. */
  readonly id: string
  readonly rank: TodoRank
  readonly words: string
  /** The button's words. */
  readonly button: string
  readonly action: TodoAction
  /** The event's or membership's day, "YYYY-MM-DD", for a tie between two rows of one rank; null for none. */
  readonly date: string | null
  /** When it was asked, for a tie on the date: the entry's, the ticket's; null for none. */
  readonly requestedAt: string | null
}

/** An event the person can ask LCA to announce. */
export interface AnnounceEvent {
  readonly id: string
  readonly name: string
  /** The event's first day, "YYYY-MM-DD". */
  readonly date: string
  /** The announcement's rules let a request be made for it. */
  readonly canAnnounce: boolean
  /** A request for it is already made. */
  readonly hasRequest: boolean
}

/** An event of the server's answer as the list reads it: a finished one asks nothing more, though it may still be asked for until its day is over. */
export function announceEventOf(e: AskableEvent): AnnounceEvent {
  return { id: e.eventId, name: e.eventName, date: e.startDate, canAnnounce: e.canAsk && !e.finished, hasRequest: e.state !== 'none' }
}

export type TodoMember = Pick<ApiMember, 'membership_status' | 'membership_expiry' | 'membership_type' | 'uscf_id' | 'uscf_expiration'>

/**
 * What the list is worked out from. A fact that is null is one that could not
 * be had (the answer failed, or the person is not one it is asked of), and
 * adds no row and no count: nothing is guessed, and a failed count is never 0.
 */
export interface TodoFacts {
  readonly member: TodoMember | null
  /** GET /api/me's entries, the person's own and their children's. */
  readonly registrations: ReadonlyArray<ApiRegistration> | null
  /** How many children are on the account. */
  readonly childCount: number | null
  /** A child on the account holds a membership today: the parent's own is then theirs to choose. */
  readonly childIsMember?: boolean
  /** Where a renewal is made; the guided renew path unless the page says otherwise (joinPath off). */
  readonly renewPath?: string
  /** An adult, not a guest, not a child account: who the Family item is for. */
  readonly canAddChildren: boolean
  /** The tickets the LCA team answered, each with when. */
  readonly answeredTickets: ReadonlyArray<{ readonly id: string; readonly answeredAt: string | null }> | null
  readonly clubRequests: number | null
  readonly eventsInReview: number | null
  /** The item the review queue is on for this person: Waiting for an admin, or the Review queue. */
  readonly reviewItem: 'admin' | 'review' | null
  /** Clubs' requests to announce an event waiting, for a sender. */
  readonly announceRequests: number | null
  readonly announceHref: string
  /** Whether the person may ask LCA to announce an event (announceAllowed): the row and the count need it. */
  readonly announceOn: boolean
  /** The events the person runs that an announcement can be asked for; null when they cannot ask. */
  readonly announceEvents: ReadonlyArray<AnnounceEvent> | null
  /** True when the Board entry has no photo or no bio. */
  readonly boardEntryMissing: boolean | null
  readonly notDelivered: number | null
  /** How many items Needs attention holds, for who has the Admin panel. */
  readonly needsAttention?: number | null
}

/** Nothing known: the facts of a page that has not loaded. */
export const NO_FACTS: TodoFacts = {
  member: null,
  registrations: null,
  childCount: null,
  canAddChildren: false,
  answeredTickets: null,
  clubRequests: null,
  eventsInReview: null,
  reviewItem: null,
  announceRequests: null,
  announceHref: '/admin/newsletter',
  announceOn: false,
  announceEvents: null,
  boardEntryMissing: null,
  notDelivered: null,
}

// ---- Days, in Central time -------------------------------------------------

/** Today in Central time, "YYYY-MM-DD". */
export function centralToday(now: Date): string {
  return todayCentral(now.getTime())
}

/** A stored day's first ten characters, "YYYY-MM-DD", or null when it has none. */
export function dayOf(value: string | null | undefined): string | null {
  const m = value ? /^(\d{4}-\d{2}-\d{2})/.exec(value) : null
  return m ? m[1] : null
}

/** The whole days from one "YYYY-MM-DD" to another: 0 for the same day, negative when `to` is before `from`. */
export function daysBetween(from: string, to: string): number {
  const at = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
  return Math.round((at(to) - at(from)) / 86_400_000)
}

/** An entry's event's first and last day; the last is the first for a one day event. */
function eventDays(reg: Pick<ApiRegistration, 'tournament_date' | 'tournament_end_date'>): { first: string; last: string } | null {
  const first = dayOf(reg.tournament_date)
  if (!first) return null
  const end = dayOf(reg.tournament_end_date)
  return { first, last: end && end >= first ? end : first }
}

/** Whether the entry is for an event that is not over: its last day is today or later in Central time. */
export function isUpcoming(reg: ApiRegistration, now: Date): boolean {
  const days = eventDays(reg)
  return !!days && days.last >= centralToday(now)
}

/** An entry that is on: not withdrawn, not waiting on the waitlist and not refunded. */
function isOn(reg: ApiRegistration): boolean {
  return !reg.withdrawn_at && !reg.waitlisted_at && reg.payment_status !== 'refunded' && !isCancelled(reg.cancelled_at)
}

/** An entry that can still ask something of the person: on, and not yet checked in. */
function isOpen(reg: ApiRegistration): boolean {
  return isOn(reg) && !reg.checked_in_at
}

/** Whether the person may ask LCA to announce an event: both mailAsk and mailOnePage are on. */
export function announceAllowed(switches: { readonly mailAsk: boolean; readonly mailOnePage: boolean }): boolean {
  return switches.mailAsk && switches.mailOnePage
}

/**
 * An entry that still has a payment to make: on, pending, for an event not
 * over, and not a free one (a payment row of $0 has nothing to pay).
 */
export function owesPayment(reg: ApiRegistration, now: Date): boolean {
  return isOpen(reg) && reg.payment_status === 'pending' && reg.payment_amount !== 0 && isUpcoming(reg, now)
}

/** The entries that owe a payment: what the Registrations item counts. */
export function entriesOwing(registrations: ReadonlyArray<ApiRegistration>, now: Date): ApiRegistration[] {
  return registrations.filter((reg) => owesPayment(reg, now))
}

/**
 * The person's next event: of their entries and their children's, those that
 * are on (paid or awaiting payment) for an event whose last day has not passed
 * in Central time, the soonest by its first day, then by when the entry was
 * made; null for none. A day ends at midnight Central, so an event dated
 * today is still next until then.
 */
export function nextEntry(registrations: ReadonlyArray<ApiRegistration> | null, now: Date): ApiRegistration | null {
  if (!registrations) return null
  let best: { reg: ApiRegistration; first: string } | null = null
  for (const reg of registrations) {
    if (!isOn(reg) || (reg.payment_status !== 'paid' && reg.payment_status !== 'pending')) continue
    if (!isUpcoming(reg, now)) continue
    const first = eventDays(reg)!.first
    if (!best || first < best.first || (first === best.first && reg.registered_at < best.reg.registered_at)) best = { reg, first }
  }
  return best ? best.reg : null
}

// ---- Membership -------------------------------------------------------------

export type MembershipState = 'active' | 'expired' | 'none'

/** Where the LCA membership stands today: an active one whose end has passed is expired. */
export function membershipState(member: Pick<ApiMember, 'membership_status' | 'membership_expiry'>, today: string): MembershipState {
  if (member.membership_status === 'none') return 'none'
  if (member.membership_status === 'expired') return 'expired'
  const end = dayOf(member.membership_expiry)
  return end && end < today ? 'expired' : 'active'
}

// ---- The rows ----------------------------------------------------------------

const many = (n: number, one: string, other: string) => (n === 1 ? `1 ${one}` : `${n.toLocaleString('en-US')} ${other}`)

const eventName = (reg: ApiRegistration) => reg.tournament_name?.trim() || 'your tournament'

/**
 * Every row of the To do list, in the order it is shown: rank, then the
 * soonest date, then the oldest request. The first is the hero.
 */
export function todoRows(facts: TodoFacts, now: Date): TodoRow[] {
  const today = centralToday(now)
  const rows: TodoRow[] = []
  const add = (row: TodoRow) => rows.push(row)
  const regs = facts.registrations
  const member = facts.member

  // 1 and 2: a payment to make, one row for each entry.
  if (regs) {
    for (const reg of entriesOwing(regs, now)) {
      const days = eventDays(reg)!
      const soon = daysBetween(today, days.first) <= PAY_SOON_DAYS
      const name = reg.player_name?.trim()
      add({
        id: `pay:${reg.id}`,
        rank: soon ? 1 : 2,
        words: `Pay for ${reg.is_child_entry && name ? `${name}’s` : 'your'} entry in ${eventName(reg)}`,
        button: 'Pay now',
        action: { kind: 'pay', registrationId: reg.id },
        date: days.first,
        requestedAt: reg.registered_at || null,
      })
    }
  }

  // 3 and 11: the LCA membership.
  if (member) {
    const renewPath = facts.renewPath ?? '/renew'
    const state = membershipState(member, today)
    if ((state === 'none' && !facts.childIsMember) || state === 'expired') {
      const ended = dayOf(member.membership_expiry)
      add({
        id: 'membership',
        rank: 3,
        words: state === 'none' ? 'You are not an LCA member yet' : ended ? `Your LCA membership ended ${longDate(ended)}` : 'Your LCA membership ended',
        button: state === 'none' ? 'Join LCA' : 'Renew membership',
        action: { kind: 'link', href: state === 'none' ? '/membership' : renewPath },
        date: null,
        requestedAt: null,
      })
    }
    const end = dayOf(member.membership_expiry)
    if (state === 'active' && end && daysBetween(today, end) <= WINDOW_DAYS) {
      add({
        id: 'membership-ends',
        rank: 11,
        words: `Your LCA membership ends ${longDate(end)}`,
        button: 'Renew early',
        action: { kind: 'link', href: renewPath },
        date: end,
        requestedAt: null,
      })
    }
  }

  // 4: the queues of a role.
  if (facts.reviewItem) {
    const item = facts.reviewItem
    if (typeof facts.clubRequests === 'number' && facts.clubRequests > 0) {
      add({ id: 'club-requests', rank: 4, words: `Review ${many(facts.clubRequests, 'club request', 'club requests')}`, button: 'Review', action: { kind: 'item', item }, date: null, requestedAt: null })
    }
    // Only an LCA admin can approve an event: for a regional seat it is waiting on LCA, not a to-do.
    if (item === 'admin' && typeof facts.eventsInReview === 'number' && facts.eventsInReview > 0) {
      add({ id: 'events-in-review', rank: 4, words: `${many(facts.eventsInReview, 'event is', 'events are')} waiting for approval`, button: 'Review', action: { kind: 'item', item }, date: null, requestedAt: null })
    }
  }

  // 4 as well: everything Needs attention holds, so an officer is not told they are caught up while it holds something.
  if (typeof facts.needsAttention === 'number' && facts.needsAttention > 0) {
    add({ id: 'needs-attention', rank: 4, words: `${many(facts.needsAttention, 'item', 'items')} in Needs attention`, button: 'Open', action: { kind: 'link', href: '/admin/needs-attention' }, date: null, requestedAt: null })
  }

  // 5: requests to announce an event, waiting for a sender.
  if (typeof facts.announceRequests === 'number' && facts.announceRequests > 0) {
    add({
      id: 'announce-requests',
      rank: 5,
      words: `${many(facts.announceRequests, 'request', 'requests')} to announce an event waiting`,
      button: 'Open requests',
      action: { kind: 'link', href: facts.announceHref },
      date: null,
      requestedAt: null,
    })
  }

  // 6: an own event within 30 days that can be announced and has no request.
  if (facts.announceOn && facts.announceEvents) {
    for (const event of facts.announceEvents) {
      const first = dayOf(event.date)
      if (!first || !event.canAnnounce || event.hasRequest) continue
      const away = daysBetween(today, first)
      if (away < 0 || away > WINDOW_DAYS) continue
      add({
        id: `announce:${event.id}`,
        rank: 6,
        words: `Ask LCA to announce ${event.name}`,
        button: 'Ask LCA to announce',
        action: { kind: 'link', href: `/admin/tournaments/${event.id}/announce` },
        date: first,
        requestedAt: null,
      })
    }
  }

  // 7: the Board entry.
  if (facts.boardEntryMissing) {
    add({ id: 'board-entry', rank: 7, words: 'Your Board page entry needs a photo or a bio', button: 'Add photo and bio', action: { kind: 'item', item: 'entry' }, date: null, requestedAt: null })
  }

  // 8: addresses mail no longer goes to.
  if (typeof facts.notDelivered === 'number' && facts.notDelivered > 0) {
    add({ id: 'not-delivered', rank: 8, words: `${many(facts.notDelivered, 'address', 'addresses')} on the Not delivered list`, button: 'Review', action: { kind: 'link', href: '/admin/email' }, date: null, requestedAt: null })
  }

  // 9: a support ticket answered.
  if (facts.answeredTickets && facts.answeredTickets.length > 0) {
    const n = facts.answeredTickets.length
    const oldest = facts.answeredTickets.map((t) => t.answeredAt).filter((t): t is string => !!t).sort()[0] ?? null
    add({
      id: 'tickets-answered',
      rank: 9,
      words: n === 1 ? 'LCA answered your support ticket' : `LCA answered ${n} of your support tickets`,
      button: n === 1 ? 'Open ticket' : 'Open tickets',
      action: { kind: 'item', item: 'support' },
      date: null,
      requestedAt: oldest,
    })
  }

  // 10: the US Chess ID, for a rated event the person is entered in.
  if (member && regs) {
    const own = regs.filter((reg) => !reg.is_child_entry && isOpen(reg) && isUpcoming(reg, now) && !!reg.tournament_is_rated)
    const soonest = [...own].sort((a, b) => eventDays(a)!.first.localeCompare(eventDays(b)!.first))
    if (!member.uscf_id && soonest.length > 0) {
      const reg = soonest[0]
      add({ id: 'uscf-id', rank: 10, words: `Add your US Chess ID for ${eventName(reg)}`, button: 'Add US Chess ID', action: { kind: 'item', item: 'profile' }, date: eventDays(reg)!.first, requestedAt: null })
    } else if (member.uscf_id && member.uscf_expiration) {
      const expires = dayOf(member.uscf_expiration)
      const reg = expires ? soonest.find((r) => expires < eventDays(r)!.first) : undefined
      if (reg) {
        add({ id: 'uscf-expires', rank: 10, words: `Your US Chess membership ends before ${eventName(reg)}`, button: 'Open profile', action: { kind: 'item', item: 'profile' }, date: eventDays(reg)!.first, requestedAt: null })
      }
    }
  }

  // 12: a family membership with no children yet.
  if (member && facts.canAddChildren && facts.childCount === 0 && member.membership_type === 'family' && membershipState(member, today) === 'active') {
    add({ id: 'add-children', rank: 12, words: 'Add your children to your family membership', button: 'Add your children', action: { kind: 'item', item: 'family', search: 'family=setup' }, date: null, requestedAt: null })
  }

  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => a.row.rank - b.row.rank || compareLast(a.row.date, b.row.date) || compareLast(a.row.requestedAt, b.row.requestedAt) || a.index - b.index)
    .map(({ row }) => row)
}

/** Earlier first, and a missing value after every present one. */
function compareLast(a: string | null, b: string | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a < b ? -1 : 1
}

/** How many rows show below the hero before "Show n more". */
export const MORE_SHOWN = 2

/** The list as it is drawn: the hero, at most two more, and the rest behind "Show n more". */
export function splitTodo(rows: ReadonlyArray<TodoRow>): { hero: TodoRow | null; more: TodoRow[]; later: TodoRow[] } {
  return { hero: rows[0] ?? null, more: rows.slice(1, 1 + MORE_SHOWN), later: rows.slice(1 + MORE_SHOWN) }
}
