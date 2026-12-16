// test/unit/fixtures/railPersonas.ts
//
// The people the rail's tests draw (decision 126): thirteen, each with what
// the rail needs to know of them (RailPerson), the facts To do and the counts
// are worked out from (TodoFacts) and the events they direct. They are built
// on test/unit/fixtures/navPersonas.ts, whose people, seats, clubs and
// children they reuse, and add the ones that file has none of: a parent with a
// payment pending, a brand new member, an adult player whose US Chess
// membership ends before an event, a board member who is nothing else, the
// Media manager, and a person who holds three roles.
//
// Every person, address, club and event here is made up. The day is fixed:
// NOW is Wednesday, December 9, 2026 at noon in Central time, so each date
// below is written out, and no test depends on the day it runs.
import type { ApiRegistration } from '@/areas/registration/api'
import type { RailPerson } from '@/components/dashboard/rail/railModel'
import { NO_FACTS, type TodoFacts } from '@/components/dashboard/rail/todoRules'
import { navPersona, type PersonaKey } from './navPersonas'

/** Wednesday, December 9, 2026, noon Central time (18:00 UTC). */
export const NOW = new Date('2026-12-09T18:00:00Z')

export const RAIL_PERSONA_KEYS = [
  'member',
  'parent-pending',
  'new-member',
  'adult-player',
  'club-rep',
  'regional-rep',
  'tournament-director',
  'board-member',
  'officer',
  'admin',
  'media-manager',
  'president',
  'three-roles',
] as const

export type RailPersonaKey = (typeof RAIL_PERSONA_KEYS)[number]

export interface RailCase {
  readonly key: RailPersonaKey
  readonly title: string
  readonly person: RailPerson
  readonly facts: TodoFacts
  /** The events the person directs, as GET /api/me lists them. */
  readonly directed: ReadonlyArray<{ readonly id: string; readonly date: string; readonly status: string }>
}

interface EntryFacts {
  id: string
  tournamentName: string
  /** The event's first day, "YYYY-MM-DD". */
  date: string
  endDate?: string | null
  playerName: string
  memberId: string
  child?: boolean
  paid: boolean
  amount?: number | null
  rated?: boolean
  checkedIn?: boolean
  registeredAt?: string
  withdrawn?: boolean
  waitlisted?: boolean
}

/** An entry as GET /api/me lists it, with the four fields of decision 126. */
export function reg(f: EntryFacts): ApiRegistration {
  return {
    id: f.id,
    tournament_id: `t-${f.id}`,
    member_id: f.memberId,
    section: 'Open',
    payment_status: f.paid ? 'paid' : 'pending',
    registered_at: f.registeredAt ?? '2026-12-01 10:00:00',
    tournament_name: f.tournamentName,
    tournament_date: f.date,
    tournament_location: 'Baton Rouge, LA',
    player_name: f.playerName,
    is_child_entry: f.child ? 1 : 0,
    withdrawn_at: f.withdrawn ? '2026-12-02 10:00:00' : null,
    waitlisted_at: f.waitlisted ? '2026-12-02 10:00:00' : null,
    payment_amount: f.amount === undefined ? 25 : f.amount,
    registration_closes_at: null,
    tournament_end_date: f.endDate ?? null,
    tournament_is_rated: f.rated === false ? 0 : 1,
    checked_in_at: f.checkedIn ? '2026-12-09 09:00:00' : null,
    first_round_at: null,
  }
}

/** The person as the rail reads them, from a navPersonas person and what is not in its answers. */
function personOf(key: PersonaKey, extra: Partial<RailPerson> = {}, mediaManager = false): RailPerson {
  const p = navPersona(key, NOW)
  const answers = p.answers!
  return {
    role: answers.me.member.role as RailPerson['role'],
    accountRole: answers.me.member.role,
    clubId: answers.me.member.club_id,
    seats: answers.mySeats.seats.length,
    mediaManager,
    directedTournaments: answers.me.directedTournaments.length,
    managedClubs: answers.mySeats.managedClubs.length,
    childAccount: false,
    sendsNewsletter: false,
    mailAsk: false,
    mailOnePage: false,
    boardEntryOn: true,
    ...extra,
  }
}

function baseFacts(key: PersonaKey, extra: Partial<TodoFacts> = {}): TodoFacts {
  const answers = navPersona(key, NOW).answers!
  return {
    ...NO_FACTS,
    member: { ...answers.me.member, uscf_id: answers.me.member.uscf_id ?? '12345678', uscf_expiration: answers.me.member.uscf_expiration ?? null },
    registrations: [],
    childCount: answers.me.children.length,
    canAddChildren: true,
    answeredTickets: [],
    ...extra,
  }
}

const directedOf = (key: PersonaKey) =>
  navPersona(key, NOW).answers!.me.directedTournaments.map((d) => ({ id: d.id, date: d.date, status: d.status }))

/** The thirteen people. */
export function railCases(): RailCase[] {
  const out: RailCase[] = []
  const add = (key: RailPersonaKey, title: string, person: RailPerson, facts: TodoFacts, directed: RailCase['directed'] = []) => out.push({ key, title, person, facts, directed })

  // A plain member with one past entry, nothing owing and nothing waiting.
  add('member', 'a member with nothing waiting', personOf('active-member'), baseFacts('active-member', {
    registrations: [reg({ id: 'r-m1', tournamentName: 'Fixture Summer Championship', date: '2026-11-09', playerName: 'Riley Fixture', memberId: 'fx-m-p5', paid: true })],
  }))

  // A parent of two: Robin's entry owes a payment for an event in 5 days, Quinn's for one in 3 weeks; a ticket was answered.
  add('parent-pending', 'a member with two children and a payment pending', personOf('parent'), baseFacts('parent', {
    registrations: [
      reg({ id: 'r-p1', tournamentName: 'Fixture Fall Open', date: '2026-12-14', endDate: '2026-12-15', playerName: 'Robin Fixture', memberId: 'fx-m-child-1', child: true, paid: false, amount: 20, registeredAt: '2026-12-03 09:00:00' }),
      reg({ id: 'r-p2', tournamentName: 'Fixture Winter Swiss', date: '2026-12-30', playerName: 'Quinn Fixture', memberId: 'fx-m-child-2', child: true, paid: false, amount: 20, registeredAt: '2026-12-04 09:00:00' }),
    ],
    answeredTickets: [{ id: 'ticket-1', answeredAt: '2026-12-08 15:00:00' }],
  }))

  // Someone who signed up today: no membership, no entry.
  const brandNew = baseFacts('active-member', { registrations: [], childCount: 0 })
  add('new-member', 'a brand new member', personOf('active-member'), {
    ...brandNew,
    member: { ...brandNew.member!, membership_status: 'none', membership_expiry: null, membership_type: null, uscf_id: null },
  })

  // An adult player: a USCF ID whose US Chess membership ends before the event they are entered in.
  const player = baseFacts('active-member', {
    registrations: [reg({ id: 'r-a1', tournamentName: 'Fixture Fall Open', date: '2026-12-19', endDate: '2026-12-20', playerName: 'Riley Fixture', memberId: 'fx-m-p5', paid: true })],
  })
  add('adult-player', 'an adult player whose US Chess membership ends before an event', personOf('active-member'), {
    ...player,
    member: { ...player.member!, uscf_id: '12345678', uscf_expiration: '2026-12-15' },
  })

  // A club rep with two events of their own that can be announced: one in 3 weeks, one in 7.
  add('club-rep', 'a club rep who can ask LCA to announce an event', personOf('club-rep', { mailAsk: true, mailOnePage: true }), baseFacts('club-rep', {
    announceOn: true,
    announceEvents: [
      { id: 'fx-t-club-1', name: 'Fixture Capital Quads', date: '2026-12-30', canAnnounce: true, hasRequest: false },
      { id: 'fx-t-club-2', name: 'Fixture Capital Open', date: '2027-01-30', canAnnounce: true, hasRequest: false },
      { id: 'fx-t-club-3', name: 'Fixture Capital Blitz', date: '2026-12-20', canAnnounce: true, hasRequest: true },
    ],
  }))

  // A regional representative with club requests and an event in review waiting.
  add('regional-rep', 'a regional representative with a review queue', personOf('regional-rep'), baseFacts('regional-rep', {
    clubRequests: 3,
    eventsInReview: 1,
    reviewItem: 'review',
  }))

  // The director of one event, who may also ask LCA to announce it.
  add('tournament-director', 'the director of one event', personOf('director', { mailAsk: true, mailOnePage: true }), baseFacts('director', {
    announceOn: true,
    announceEvents: [{ id: 'fx-t-open', name: 'Fixture Fall Open', date: '2026-12-26', canAnnounce: true, hasRequest: false }],
  }), directedOf('director').map((d) => ({ ...d, date: '2026-12-26' })))

  // A board member who is nothing else: a seat, an entry with no photo yet.
  add('board-member', 'a board member with no photo on their Board page entry', personOf('officer', { role: 'member', accountRole: 'member' }), baseFacts('officer', {
    boardEntryMissing: true,
  }))

  // An officer, who may look at Admin and has a seat.
  add('officer', 'an officer or observer who may only look at Admin', personOf('officer'), baseFacts('officer', { boardEntryMissing: false }))

  // An LCA admin: the queues, announce requests and the Not delivered list, and Email.
  add('admin', 'an LCA admin with everything waiting', personOf('admin', { sendsNewsletter: true }), baseFacts('admin', {
    clubRequests: 2,
    eventsInReview: 1,
    reviewItem: 'admin',
    announceRequests: 2,
    announceHref: '/admin/mail?tab=requests',
    notDelivered: 3,
  }))

  // The Media manager: a seat, the Mail part and the newsletter.
  add('media-manager', 'the Media manager', personOf('officer', { role: 'member', accountRole: 'member', sendsNewsletter: true }, true), baseFacts('officer', {
    announceRequests: 1,
    notDelivered: 4,
    boardEntryMissing: true,
  }))

  // The President, who sends the newsletter and holds a seat.
  add('president', 'the president', personOf('president', { sendsNewsletter: true }), baseFacts('president', {
    announceRequests: 3,
    boardEntryMissing: false,
  }))

  // A club rep who also directs an event and holds a regional seat: Board, Region, Tournaments and My club.
  add('three-roles', 'a club rep who also directs an event and holds a regional seat', personOf('regional-rep', {
    role: 'club_rep',
    accountRole: 'club_rep',
    clubId: 'fx-club-north',
    directedTournaments: 1,
    mailAsk: true,
    mailOnePage: true,
  }), baseFacts('regional-rep', {
    clubRequests: 1,
    eventsInReview: 0,
    reviewItem: 'review',
    boardEntryMissing: true,
    announceOn: true,
    announceEvents: [{ id: 'fx-t-quads', name: 'Fixture Saturday Quads', date: '2027-01-02', canAnnounce: true, hasRequest: false }],
  }), [{ id: 'fx-t-quads', date: '2027-01-02', status: 'upcoming' }])

  return out
}

export function railCase(key: RailPersonaKey): RailCase {
  const found = railCases().find((c) => c.key === key)
  if (!found) throw new Error(`No rail person named ${key}`)
  return found
}
