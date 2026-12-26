// test/unit/rail-todo-rules.test.ts
//
// The To do list of Home with the rail on (decision 126), rule by rule:
// src/components/dashboard/rail/todoRules.ts as pure functions. Each of the
// twelve ranks, their order and the ties between two rows of one rank; what
// is never on the list (the waitlist, a checked in entry, a past event, a
// waiver); the hero and the two rows after it; and the day maths in Central
// time, on the day boundary, in winter and in summer. The people are the
// made-up ones of test/unit/fixtures/railPersonas.ts, and the day is fixed:
// Wednesday, December 9, 2026, noon Central time.
import { describe, expect, it } from 'vitest'
import {
  MORE_SHOWN,
  announceAllowed,
  NO_FACTS,
  centralToday,
  daysBetween,
  entriesOwing,
  isUpcoming,
  membershipState,
  nextEntry,
  owesPayment,
  splitTodo,
  todoRows,
  type TodoFacts,
  type TodoRow,
} from '@/components/dashboard/rail/todoRules'
import { NOW, RAIL_PERSONA_KEYS, railCase, reg } from './fixtures/railPersonas'

const member = (over: Partial<NonNullable<TodoFacts['member']>> = {}): NonNullable<TodoFacts['member']> => ({
  membership_status: 'active',
  membership_expiry: '2027-09-01',
  membership_type: 'adult',
  uscf_id: '12345678',
  uscf_expiration: null,
  ...over,
})
const facts = (over: Partial<TodoFacts> = {}): TodoFacts => ({ ...NO_FACTS, member: member(), registrations: [], childCount: 1, answeredTickets: [], ...over })
const ids = (rows: TodoRow[]) => rows.map((r) => r.id)
const ranks = (rows: TodoRow[]) => rows.map((r) => r.rank)

const owing = (id: string, date: string, over: Partial<Parameters<typeof reg>[0]> = {}) =>
  reg({ id, tournamentName: `Event ${id}`, date, playerName: 'Riley Fixture', memberId: 'm-1', paid: false, amount: 30, ...over })

describe('day maths, in Central time', () => {
  it('knows today in Central time, not in UTC: at 11:59 pm Central it is still the same day, at midnight the next', () => {
    expect(centralToday(new Date('2026-12-10T05:59:59Z'))).toBe('2026-12-09')
    expect(centralToday(new Date('2026-12-10T06:00:00Z'))).toBe('2026-12-10')
    // Summer time: Central is five hours behind UTC.
    expect(centralToday(new Date('2026-10-24T04:59:59Z'))).toBe('2026-10-23')
    expect(centralToday(new Date('2026-10-24T05:00:00Z'))).toBe('2026-10-24')
  })

  it('counts whole days between two calendar days, across the end of summer time and the new year', () => {
    expect(daysBetween('2026-12-09', '2026-12-09')).toBe(0)
    expect(daysBetween('2026-12-09', '2026-12-16')).toBe(7)
    expect(daysBetween('2026-12-09', '2026-12-08')).toBe(-1)
    expect(daysBetween('2026-10-30', '2026-11-02')).toBe(3) // the clocks go back on Sunday, November 1, 2026
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  })

  it('has the next event stay the next event until midnight Central on its day, in winter', () => {
    const entry = reg({ id: 'r1', tournamentName: 'Fixture Open', date: '2026-12-09', playerName: 'Riley Fixture', memberId: 'm-1', paid: true })
    expect(nextEntry([entry], new Date('2026-12-10T05:59:59Z'))?.id).toBe('r1')
    expect(nextEntry([entry], new Date('2026-12-10T06:00:00Z'))).toBeNull()
  })

  it('has the same boundary in summer time, an hour earlier in UTC', () => {
    const entry = reg({ id: 'r1', tournamentName: 'Fixture Open', date: '2026-10-23', playerName: 'Riley Fixture', memberId: 'm-1', paid: true })
    expect(nextEntry([entry], new Date('2026-10-24T04:59:59Z'))?.id).toBe('r1')
    expect(nextEntry([entry], new Date('2026-10-24T05:00:00Z'))).toBeNull()
  })

  it('keeps a two day event on until its last day is over, and a one day event with a stray end date before its start on its start', () => {
    const two = reg({ id: 'r2', tournamentName: 'Two days', date: '2026-12-08', endDate: '2026-12-09', playerName: 'Riley Fixture', memberId: 'm-1', paid: true })
    expect(isUpcoming(two, NOW)).toBe(true)
    expect(isUpcoming(two, new Date('2026-12-10T06:00:00Z'))).toBe(false)
    const odd = reg({ id: 'r3', tournamentName: 'Odd', date: '2026-12-09', endDate: '2026-12-01', playerName: 'Riley Fixture', memberId: 'm-1', paid: true })
    expect(isUpcoming(odd, NOW)).toBe(true)
  })

  it('moves a payment from rank 2 to rank 1 at the midnight that brings the event within 7 days', () => {
    const entries = [owing('r1', '2026-12-17')]
    expect(ranks(todoRows(facts({ registrations: entries }), new Date('2026-12-10T05:59:59Z')))).toEqual([2]) // December 9: 8 days away
    expect(ranks(todoRows(facts({ registrations: entries }), new Date('2026-12-10T06:00:00Z')))).toEqual([1]) // December 10: 7 days away
  })

  it('picks the next event by its day and then by when the entry was made, whatever order the entries come in', () => {
    const later = reg({ id: 'later', tournamentName: 'Later', date: '2026-12-20', playerName: 'Riley Fixture', memberId: 'm-1', paid: true })
    const earlyB = reg({ id: 'early-b', tournamentName: 'Early', date: '2026-12-12', playerName: 'Riley Fixture', memberId: 'm-1', paid: true, registeredAt: '2026-12-02 10:00:00' })
    const earlyA = reg({ id: 'early-a', tournamentName: 'Early', date: '2026-12-12', playerName: 'Robin Fixture', memberId: 'm-2', child: true, paid: false, registeredAt: '2026-12-01 10:00:00' })
    expect(nextEntry([later, earlyB, earlyA], NOW)?.id).toBe('early-a')
    expect(nextEntry([earlyA, later, earlyB], NOW)?.id).toBe('early-a')
  })

  it('has no next event from no entries, a failed answer, or entries that are withdrawn, waitlisted, refunded or past', () => {
    expect(nextEntry(null, NOW)).toBeNull()
    expect(nextEntry([], NOW)).toBeNull()
    const base = { tournamentName: 'E', date: '2026-12-12', playerName: 'Riley Fixture', memberId: 'm-1' }
    expect(nextEntry([
      reg({ id: 'w', ...base, paid: true, withdrawn: true }),
      reg({ id: 'l', ...base, paid: true, waitlisted: true }),
      reg({ id: 'p', ...base, paid: true, date: '2026-12-08' }),
      { ...reg({ id: 'f', ...base, paid: true }), payment_status: 'refunded' },
    ], NOW)).toBeNull()
  })
})

describe('membershipState', () => {
  it('reads none, expired and active, and an active one whose end has passed as expired', () => {
    expect(membershipState({ membership_status: 'none', membership_expiry: null }, '2026-12-09')).toBe('none')
    expect(membershipState({ membership_status: 'expired', membership_expiry: '2026-11-01' }, '2026-12-09')).toBe('expired')
    expect(membershipState({ membership_status: 'active', membership_expiry: '2026-12-09' }, '2026-12-09')).toBe('active')
    expect(membershipState({ membership_status: 'active', membership_expiry: '2026-12-08' }, '2026-12-09')).toBe('expired')
    expect(membershipState({ membership_status: 'active', membership_expiry: null }, '2026-12-09')).toBe('active')
  })
})

describe('ranks 1 and 2: a payment pending', () => {
  it('words an own entry "your" and a child\'s by the child\'s name', () => {
    const rows = todoRows(facts({ registrations: [owing('own', '2026-12-12'), owing('kid', '2026-12-12', { child: true, playerName: 'Robin Fixture', memberId: 'm-2' })] }), NOW)
    expect(rows.map((r) => r.words).sort()).toEqual(['Pay for Robin Fixture’s entry in Event kid', 'Pay for your entry in Event own'])
  })

  it('words it for the player and a button that pays, rank 1 for an event within 7 days and rank 2 for one later', () => {
    const rows = todoRows(facts({ registrations: [owing('near', '2026-12-16', { playerName: 'Robin Fixture', child: true }), owing('far', '2026-12-17')] }), NOW)
    expect(rows.map((r) => [r.id, r.rank, r.words, r.button, r.action])).toEqual([
      ['pay:near', 1, 'Pay for Robin Fixture’s entry in Event near', 'Pay now', { kind: 'pay', registrationId: 'near' }],
      ['pay:far', 2, 'Pay for your entry in Event far', 'Pay now', { kind: 'pay', registrationId: 'far' }],
    ])
  })

  it('counts the day itself and an event already begun as within 7 days', () => {
    const rows = todoRows(facts({ registrations: [owing('today', '2026-12-09'), owing('begun', '2026-12-08', { endDate: '2026-12-10' })] }), NOW)
    expect(ranks(rows)).toEqual([1, 1])
  })

  it('never makes a Pay now row of a checked in entry or a refunded one, though it is pending and for a day to come', () => {
    const refunded = { ...owing('refunded', '2026-12-12'), payment_status: 'refunded' as const }
    expect(todoRows(facts({ registrations: [owing('checked', '2026-12-12', { checkedIn: true }), refunded] }), NOW)).toEqual([])
    expect(owesPayment(owing('checked', '2026-12-12', { checkedIn: true }), NOW)).toBe(false)
  })

  it('leaves out an entry that is paid, withdrawn, waitlisted, for a past event or free, and says "your" when the entry has no name', () => {
    const rows = todoRows(facts({ registrations: [
      owing('paid', '2026-12-12', { paid: true }),
      owing('withdrawn', '2026-12-12', { withdrawn: true }),
      owing('waitlisted', '2026-12-12', { waitlisted: true }),
      owing('past', '2026-12-08'),
      owing('free', '2026-12-12', { amount: 0 }),
      { ...owing('nameless', '2026-12-12'), player_name: undefined },
      owing('unknown-amount', '2026-12-13', { amount: null }),
    ] }), NOW)
    expect(rows.map((r) => [r.id, r.words])).toEqual([
      ['pay:nameless', 'Pay for your entry in Event nameless'],
      ['pay:unknown-amount', 'Pay for your entry in Event unknown-amount'],
    ])
  })

  it('has entriesOwing and owesPayment agree, children\'s entries included', () => {
    const all = [owing('a', '2026-12-12'), owing('b', '2026-12-12', { child: true, memberId: 'm-2' }), owing('c', '2026-12-12', { paid: true })]
    expect(entriesOwing(all, NOW).map((r) => r.id)).toEqual(['a', 'b'])
    expect(all.map((r) => owesPayment(r, NOW))).toEqual([true, true, false])
  })

  it('breaks a tie of one rank by the soonest event, then the oldest entry', () => {
    const rows = todoRows(facts({ registrations: [
      owing('c', '2026-12-14', { registeredAt: '2026-12-05 10:00:00' }),
      owing('b', '2026-12-12', { registeredAt: '2026-12-06 10:00:00' }),
      owing('a', '2026-12-12', { registeredAt: '2026-12-04 10:00:00' }),
    ] }), NOW)
    expect(ids(rows)).toEqual(['pay:a', 'pay:b', 'pay:c'])
  })
})

describe('rank 3: no LCA membership, or it ended', () => {
  it('asks a member who has none to join, with an entry or none', () => {
    const rows = todoRows(facts({ member: member({ membership_status: 'none', membership_expiry: null }) }), NOW)
    expect(rows.map((r) => [r.id, r.rank, r.words, r.button, r.action])).toEqual([['membership', 3, 'You are not an LCA member yet', 'Join LCA', { kind: 'link', href: '/membership' }]])
  })

  it('asks a member whose membership ended to renew, only while they are entered in an event to come', () => {
    const ended = member({ membership_status: 'expired', membership_expiry: '2026-11-19' })
    expect(todoRows(facts({ member: ended }), NOW)).toEqual([])
    const entered = todoRows(facts({ member: ended, registrations: [owing('r', '2026-12-20', { paid: true })] }), NOW)
    expect(entered.map((r) => [r.id, r.words, r.button])).toEqual([['membership', 'Your LCA membership ended Thursday, November 19, 2026', 'Renew membership']])
  })

  it('does not count a child\'s entry, a waitlisted one or a past one as an event to come for the parent', () => {
    const ended = member({ membership_status: 'expired', membership_expiry: '2026-11-19' })
    const rows = todoRows(facts({ member: ended, registrations: [
      owing('child', '2026-12-20', { paid: true, child: true, memberId: 'm-2' }),
      owing('wait', '2026-12-20', { paid: true, waitlisted: true }),
      owing('past', '2026-12-01', { paid: true }),
    ] }), NOW)
    expect(rows).toEqual([])
  })

  it('does not count a checked in or a refunded entry as an event to come', () => {
    const ended = member({ membership_status: 'expired', membership_expiry: '2026-11-19' })
    const refunded = { ...owing('r', '2026-12-20', { paid: true }), payment_status: 'refunded' as const }
    expect(todoRows(facts({ member: ended, registrations: [owing('c', '2026-12-20', { paid: true, checkedIn: true }), refunded] }), NOW)).toEqual([])
  })

  it('treats an active membership whose end date has passed as ended', () => {
    const rows = todoRows(facts({ member: member({ membership_expiry: '2026-12-08' }), registrations: [owing('r', '2026-12-20', { paid: true })] }), NOW)
    expect(ids(rows)).toEqual(['membership'])
  })
})

describe('rank 4: role queues with a count', () => {
  it('lists club requests and then events in review, each to the item the queue is on', () => {
    const rows = todoRows(facts({ clubRequests: 3, eventsInReview: 1, reviewItem: 'review' }), NOW)
    expect(rows.map((r) => [r.id, r.rank, r.words, r.button, r.action])).toEqual([
      ['club-requests', 4, 'Review 3 club requests', 'Review', { kind: 'item', item: 'review' }],
      ['events-in-review', 4, '1 event is waiting for approval', 'Review', { kind: 'item', item: 'review' }],
    ])
    expect(todoRows(facts({ clubRequests: 1, eventsInReview: 2, reviewItem: 'admin' }), NOW).map((r) => [r.words, r.action])).toEqual([
      ['Review 1 club request', { kind: 'item', item: 'admin' }],
      ['2 events are waiting for approval', { kind: 'item', item: 'admin' }],
    ])
  })

  it('adds nothing for a count of none, a count that failed, or a person with no queue', () => {
    expect(todoRows(facts({ clubRequests: 0, eventsInReview: null, reviewItem: 'review' }), NOW)).toEqual([])
    expect(todoRows(facts({ clubRequests: 5, eventsInReview: 5, reviewItem: null }), NOW)).toEqual([])
  })
})

describe('rank 5: announce requests waiting', () => {
  it('opens the requests where the person sends from', () => {
    const rows = todoRows(facts({ announceRequests: 2, announceHref: '/admin/mail?tab=requests' }), NOW)
    expect(rows.map((r) => [r.id, r.rank, r.words, r.button, r.action])).toEqual([['announce-requests', 5, '2 requests to announce an event waiting', 'Open requests', { kind: 'link', href: '/admin/mail?tab=requests' }]])
    expect(todoRows(facts({ announceRequests: 1 }), NOW)[0].words).toBe('1 request to announce an event waiting')
    expect(todoRows(facts({ announceRequests: 0 }), NOW)).toEqual([])
    expect(todoRows(facts({ announceRequests: null }), NOW)).toEqual([])
  })
})

describe('rank 6: an own event within 30 days that can be announced and has no request', () => {
  const event = (id: string, date: string, over: Record<string, unknown> = {}) => ({ id, name: `Event ${id}`, date, canAnnounce: true, hasRequest: false, ...over })

  it('asks for the soonest first, from today through the 30th day', () => {
    const rows = todoRows(facts({ announceOn: true, announceEvents: [event('c', '2027-01-08'), event('a', '2026-12-09'), event('b', '2026-12-20'), event('d', '2027-01-09')] }), NOW)
    expect(rows.map((r) => [r.id, r.words, r.button, r.action])).toEqual([
      ['announce:a', 'Ask LCA to announce Event a', 'Ask LCA to announce', { kind: 'link', href: '/admin/tournaments/a/announce' }],
      ['announce:b', 'Ask LCA to announce Event b', 'Ask LCA to announce', { kind: 'link', href: '/admin/tournaments/b/announce' }],
      ['announce:c', 'Ask LCA to announce Event c', 'Ask LCA to announce', { kind: 'link', href: '/admin/tournaments/c/announce' }],
    ]) // d is 31 days away
  })

  it('leaves out an event past, one that cannot be announced, one already asked, and everything for a person who may not ask', () => {
    const rows = todoRows(facts({ announceOn: true, announceEvents: [event('past', '2026-12-08'), event('no', '2026-12-20', { canAnnounce: false }), event('asked', '2026-12-20', { hasRequest: true })] }), NOW)
    expect(rows).toEqual([])
    expect(todoRows(facts({ announceOn: true, announceEvents: null }), NOW)).toEqual([])
    // Both mailAsk and mailOnePage must be on: announceAllowed is their both.
    expect(announceAllowed({ mailAsk: true, mailOnePage: true })).toBe(true)
    expect(announceAllowed({ mailAsk: true, mailOnePage: false })).toBe(false)
    expect(announceAllowed({ mailAsk: false, mailOnePage: true })).toBe(false)
    expect(todoRows(facts({ announceOn: false, announceEvents: [event('a', '2026-12-20')] }), NOW)).toEqual([])
  })
})

describe('ranks 7, 8 and 9: the Board entry, the Not delivered list and an answered ticket', () => {
  it('asks for the photo and bio, and only when one is missing', () => {
    expect(todoRows(facts({ boardEntryMissing: true }), NOW).map((r) => [r.id, r.rank, r.words, r.button, r.action])).toEqual([
      ['board-entry', 7, 'Your Board page entry needs a photo or a bio', 'Add photo and bio', { kind: 'item', item: 'entry' }],
    ])
    expect(todoRows(facts({ boardEntryMissing: false }), NOW)).toEqual([])
    expect(todoRows(facts({ boardEntryMissing: null }), NOW)).toEqual([])
  })

  it('lists the addresses on the Not delivered list, for review', () => {
    expect(todoRows(facts({ notDelivered: 1 }), NOW).map((r) => [r.id, r.rank, r.words, r.button, r.action])).toEqual([
      ['not-delivered', 8, '1 address on the Not delivered list', 'Review', { kind: 'link', href: '/admin/email' }],
    ])
    expect(todoRows(facts({ notDelivered: 12 }), NOW)[0].words).toBe('12 addresses on the Not delivered list')
    expect(todoRows(facts({ notDelivered: 0 }), NOW)).toEqual([])
  })

  it('has one row for the answered tickets, with the oldest answer as its date of request', () => {
    const one = todoRows(facts({ answeredTickets: [{ id: 't1', answeredAt: '2026-12-08 15:00:00' }] }), NOW)
    expect(one.map((r) => [r.id, r.rank, r.words, r.button, r.action, r.requestedAt])).toEqual([
      ['tickets-answered', 9, 'LCA answered your support ticket', 'Open ticket', { kind: 'item', item: 'support' }, '2026-12-08 15:00:00'],
    ])
    const two = todoRows(facts({ answeredTickets: [{ id: 't1', answeredAt: '2026-12-08 15:00:00' }, { id: 't2', answeredAt: '2026-12-02 15:00:00' }] }), NOW)
    expect(two[0].words).toBe('LCA answered 2 of your support tickets')
    expect(two[0].button).toBe('Open tickets')
    expect(two[0].requestedAt).toBe('2026-12-02 15:00:00')
    expect(todoRows(facts({ answeredTickets: [] }), NOW)).toEqual([])
  })
})

describe('rank 10: the US Chess ID', () => {
  it('asks for one of a member with an entry to come and none, for the soonest event', () => {
    const rows = todoRows(facts({ member: member({ uscf_id: null }), registrations: [owing('b', '2026-12-30', { paid: true }), owing('a', '2026-12-20', { paid: true })] }), NOW)
    expect(rows.map((r) => [r.id, r.rank, r.words, r.button, r.action, r.date])).toEqual([
      ['uscf-id', 10, 'Add your US Chess ID for Event a', 'Add US Chess ID', { kind: 'item', item: 'profile' }, '2026-12-20'],
    ])
  })

  it('asks for none of a member with no entry, a child\'s entry only, a past one or a waitlisted one', () => {
    const none = member({ uscf_id: null })
    expect(todoRows(facts({ member: none }), NOW)).toEqual([])
    expect(todoRows(facts({ member: none, registrations: [owing('c', '2026-12-20', { paid: true, child: true })] }), NOW)).toEqual([])
    expect(todoRows(facts({ member: none, registrations: [owing('p', '2026-12-01', { paid: true }), owing('w', '2026-12-20', { paid: true, waitlisted: true })] }), NOW)).toEqual([])
  })

  it('asks only for a rated event: never for an unrated one, a checked in entry or a refunded one', () => {
    const none = member({ uscf_id: null })
    expect(todoRows(facts({ member: none, registrations: [owing('u', '2026-12-20', { paid: true, rated: false })] }), NOW)).toEqual([])
    expect(todoRows(facts({ member: none, registrations: [owing('c', '2026-12-20', { paid: true, checkedIn: true })] }), NOW)).toEqual([])
    const refunded = { ...owing('r', '2026-12-20', { paid: true }), payment_status: 'refunded' as const }
    expect(todoRows(facts({ member: none, registrations: [refunded] }), NOW)).toEqual([])
    const rows = todoRows(facts({ member: none, registrations: [owing('u', '2026-12-12', { paid: true, rated: false }), owing('v', '2026-12-20', { paid: true })] }), NOW)
    expect(rows.map((r) => r.words)).toEqual(['Add your US Chess ID for Event v'])
    const expires = member({ uscf_expiration: '2026-12-19' })
    expect(todoRows(facts({ member: expires, registrations: [owing('u', '2026-12-20', { paid: true, rated: false })] }), NOW)).toEqual([])
  })

  it('says so when the US Chess membership ends before an event, and not when it ends on its first day or later', () => {
    const entry = owing('r', '2026-12-20', { paid: true })
    const before = todoRows(facts({ member: member({ uscf_expiration: '2026-12-19' }), registrations: [entry] }), NOW)
    expect(before.map((r) => [r.id, r.words, r.button, r.action])).toEqual([['uscf-expires', 'Your US Chess membership ends before Event r', 'Open profile', { kind: 'item', item: 'profile' }]])
    expect(todoRows(facts({ member: member({ uscf_expiration: '2026-12-20' }), registrations: [entry] }), NOW)).toEqual([])
    expect(todoRows(facts({ member: member({ uscf_expiration: null }), registrations: [entry] }), NOW)).toEqual([])
  })
})

describe('rank 11: the LCA membership ends within 30 days', () => {
  it('offers Renew early from 30 days before the end through its last day, with the weekday', () => {
    const at = (end: string) => todoRows(facts({ member: member({ membership_expiry: end }) }), NOW)
    expect(at('2027-01-08').map((r) => [r.id, r.rank, r.words, r.button, r.action])).toEqual([
      ['membership-ends', 11, 'Your LCA membership ends Friday, January 8, 2027', 'Renew early', { kind: 'link', href: '/membership' }],
    ])
    expect(at('2026-12-09')).toHaveLength(1)
    expect(at('2027-01-09')).toEqual([])
  })
})

describe('rank 12: a family membership with no children', () => {
  it('asks a family member who may add children and has none to add them, with the form open', () => {
    const family = member({ membership_type: 'family' })
    expect(todoRows(facts({ member: family, canAddChildren: true, childCount: 0 }), NOW).map((r) => [r.id, r.rank, r.button, r.action])).toEqual([
      ['add-children', 12, 'Add your children', { kind: 'item', item: 'family', search: 'family=setup' }],
    ])
    expect(todoRows(facts({ member: family, canAddChildren: true, childCount: 2 }), NOW)).toEqual([])
    expect(todoRows(facts({ member: family, canAddChildren: false, childCount: 0 }), NOW)).toEqual([])
    expect(todoRows(facts({ member: family, canAddChildren: true, childCount: null }), NOW)).toEqual([])
    expect(todoRows(facts({ member: member({ membership_type: 'adult' }), canAddChildren: true, childCount: 0 }), NOW)).toEqual([])
    expect(todoRows(facts({ member: member({ membership_type: 'family', membership_status: 'expired', membership_expiry: '2026-11-01' }), canAddChildren: true, childCount: 0 }), NOW)).toEqual([])
  })
})

describe('the order of the list and the hero', () => {
  it('puts the twelve ranks in their order, whatever order the facts come in', () => {
    const everything = facts({
      member: member({ uscf_id: null, membership_type: 'family', membership_expiry: '2026-12-30' }),
      childCount: 0,
      canAddChildren: true,
      registrations: [owing('far', '2027-02-01', { paid: false }), owing('near', '2026-12-12', { paid: false }), owing('entered', '2026-12-20', { paid: true })],
      answeredTickets: [{ id: 't', answeredAt: '2026-12-08 10:00:00' }],
      notDelivered: 2,
      boardEntryMissing: true,
      announceOn: true,
      announceEvents: [{ id: 'e', name: 'Event e', date: '2026-12-25', canAnnounce: true, hasRequest: false }],
      announceRequests: 1,
      clubRequests: 1,
      eventsInReview: 1,
      reviewItem: 'admin',
    })
    // Rank 3 is missing here: the membership has not ended. Ranks 11 and 12 can both stand: it ends within 30 days and no child is added.
    expect(ids(todoRows(everything, NOW))).toEqual([
      'pay:near', 'pay:far', 'club-requests', 'events-in-review', 'announce-requests', 'announce:e', 'board-entry', 'not-delivered', 'tickets-answered', 'uscf-id', 'membership-ends', 'add-children',
    ])
    expect(ranks(todoRows(everything, NOW))).toEqual([1, 2, 4, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })

  it('puts rank 3 between the payments and the queues', () => {
    const rows = todoRows(facts({ member: member({ membership_status: 'none', membership_expiry: null }), registrations: [owing('r', '2026-12-12')], clubRequests: 1, reviewItem: 'review' }), NOW)
    expect(ranks(rows)).toEqual([1, 3, 4])
  })

  it('shows the hero, two more and the rest behind "Show n more"', () => {
    const rows = todoRows(facts({ notDelivered: 1, boardEntryMissing: true, announceRequests: 1, clubRequests: 1, eventsInReview: 1, reviewItem: 'review' }), NOW)
    expect(rows).toHaveLength(5)
    const split = splitTodo(rows)
    expect(MORE_SHOWN).toBe(2)
    expect(split.hero).toBe(rows[0])
    expect(split.more).toEqual(rows.slice(1, 3))
    expect(split.later).toEqual(rows.slice(3))
    expect(splitTodo([])).toEqual({ hero: null, more: [], later: [] })
    expect(splitTodo(rows.slice(0, 2))).toEqual({ hero: rows[0], more: [rows[1]], later: [] })
  })

  it('has no rows from facts that are all unknown', () => {
    expect(todoRows(NO_FACTS, NOW)).toEqual([])
  })
})

describe('never on the list', () => {
  it('leaves out a waitlisted entry, a checked in entry\'s event once past, a past event and anything about a waiver', () => {
    const rows = todoRows(facts({ registrations: [
      owing('waitlisted', '2026-12-12', { waitlisted: true }),
      owing('checked-in', '2026-12-12', { checkedIn: true }),
      owing('past', '2026-12-01'),
    ] }), NOW)
    expect(rows).toEqual([])
    const words = RAIL_PERSONA_KEYS.flatMap((key) => todoRows(railCase(key).facts, NOW).map((r) => r.words.toLowerCase()))
    expect(words.filter((w) => w.includes('waiver'))).toEqual([])
  })
})

describe('the people', () => {
  const WHAT = {
    member: [],
    'parent-pending': ['pay:r-p1', 'pay:r-p2', 'tickets-answered'],
    'new-member': ['membership'],
    'adult-player': ['uscf-expires'],
    'club-rep': ['announce:fx-t-club-1'],
    'regional-rep': ['club-requests', 'events-in-review'],
    'tournament-director': ['announce:fx-t-open'],
    'board-member': ['board-entry'],
    officer: [],
    admin: ['club-requests', 'events-in-review', 'announce-requests', 'not-delivered'],
    'media-manager': ['announce-requests', 'board-entry', 'not-delivered'],
    president: ['announce-requests'],
    'three-roles': ['club-requests', 'announce:fx-t-quads', 'board-entry'],
  } as const

  it('has thirteen people, each with the list it should', () => {
    expect(RAIL_PERSONA_KEYS).toHaveLength(13)
    for (const key of RAIL_PERSONA_KEYS) expect(ids(todoRows(railCase(key).facts, NOW)), key).toEqual(WHAT[key])
  })

  it('gives the parent a hero that pays for the child whose event is within the week', () => {
    const rows = todoRows(railCase('parent-pending').facts, NOW)
    expect(rows[0]).toMatchObject({ rank: 1, words: 'Pay for Robin Fixture’s entry in Fixture Fall Open', button: 'Pay now', action: { kind: 'pay', registrationId: 'r-p1' } })
    expect(rows[1]).toMatchObject({ rank: 2, words: 'Pay for Quinn Fixture’s entry in Fixture Winter Swiss' })
  })
})
