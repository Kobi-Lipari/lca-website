// WS03: the four registration-state rules the home hero's primary action
// follows, and the event's end through eventEndMs, one case per clause
// (functions/utils/events/registrationState.ts). Every name is made up.
import { describe, expect, it } from 'vitest'
import { eventEndMs } from '../../domain/events/eventMode'
import { isAnnounced, isClosedOnline, isFull, isOpen, type RegistrationFacts } from '../../functions/utils/events/registrationState'

/** Friday, Oct 9, 2026, noon in Louisiana. */
const NOW = Date.parse('2026-10-09T17:00:00Z')

function facts(o: Partial<RegistrationFacts> = {}): RegistrationFacts {
  return {
    date: '2026-10-24', end_date: null, status: 'upcoming', registration_status: 'open', registration_opens_at: null,
    registration_closes_at: null, registration_url: null, max_players: null, registered: 0, ...o,
  }
}

const states = (t: RegistrationFacts, now = NOW) => ({ open: isOpen(t, now), full: isFull(t, now), closed: isClosedOnline(t, now), announced: isAnnounced(t, now) })

describe('isOpen', () => {
  it('is true when entries are taken and a place is left', () => {
    expect(states(facts())).toEqual({ open: true, full: false, closed: false, announced: false })
    expect(isOpen(facts({ max_players: 10, registered: 9 }), NOW)).toBe(true)
  })
  it('treats an unset or zero cap as never full', () => {
    expect(isFull(facts({ max_players: null, registered: 500 }), NOW)).toBe(false)
    expect(isFull(facts({ max_players: 0, registered: 5 }), NOW)).toBe(false)
  })
  it('waits for the opening time, and ends at the closing time', () => {
    expect(isOpen(facts({ registration_opens_at: '2026-10-09 18:00' }), NOW)).toBe(false)
    expect(isOpen(facts({ registration_opens_at: '2026-10-09 11:00' }), NOW)).toBe(true)
    expect(isOpen(facts({ registration_closes_at: '2026-10-09 11:00' }), NOW)).toBe(false)
    expect(isOpen(facts({ registration_closes_at: '2026-10-09 13:00' }), NOW)).toBe(true)
  })
  it('is false once the event has started or been completed', () => {
    expect(isOpen(facts({ date: '2026-10-09' }), NOW)).toBe(false)
    expect(isOpen(facts({ status: 'completed' }), NOW)).toBe(false)
  })
  it('is false for an event that registers on the organizer\'s site', () => {
    expect(isOpen(facts({ registration_url: 'https://example.test/enter' }), NOW)).toBe(false)
  })
})

describe('isFull', () => {
  it('is true at the cap and above it, and only while entry is taken', () => {
    expect(states(facts({ max_players: 10, registered: 10 }))).toEqual({ open: false, full: true, closed: false, announced: false })
    expect(isFull(facts({ max_players: 10, registered: 12 }), NOW)).toBe(true)
    expect(isFull(facts({ max_players: 10, registered: 10, registration_status: 'closed' }), NOW)).toBe(false)
  })
})

describe('isClosedOnline', () => {
  it('is true when the switch is closed, the closing time has passed, or the organizer\'s site takes entries', () => {
    expect(isClosedOnline(facts({ registration_status: 'closed' }), NOW)).toBe(true)
    expect(isClosedOnline(facts({ registration_closes_at: '2026-10-09 11:00' }), NOW)).toBe(true)
    expect(isClosedOnline(facts({ registration_url: 'https://example.test/enter' }), NOW)).toBe(true)
  })
  it('is false for an event not yet taking entries, one that is open, and one already begun', () => {
    expect(isClosedOnline(facts({ registration_status: 'draft' }), NOW)).toBe(false)
    expect(isClosedOnline(facts(), NOW)).toBe(false)
    expect(isClosedOnline(facts({ registration_status: 'closed', date: '2026-10-09' }), NOW)).toBe(false)
  })
})

describe('isAnnounced', () => {
  it('is true for a draft, and for an open switch whose opening time is ahead', () => {
    expect(isAnnounced(facts({ registration_status: 'draft' }), NOW)).toBe(true)
    expect(isAnnounced(facts({ registration_opens_at: '2026-10-10 09:00' }), NOW)).toBe(true)
  })
  it('is false once entries are taken, closed, or the event is on the organizer\'s site', () => {
    expect(isAnnounced(facts(), NOW)).toBe(false)
    expect(isAnnounced(facts({ registration_status: 'closed' }), NOW)).toBe(false)
    expect(isAnnounced(facts({ registration_status: 'draft', registration_url: 'https://example.test/enter' }), NOW)).toBe(false)
  })
  it('is exactly one of the four for an event not yet begun', () => {
    for (const t of [facts(), facts({ max_players: 1, registered: 1 }), facts({ registration_status: 'closed' }), facts({ registration_status: 'draft' })]) {
      expect(Object.values(states(t)).filter(Boolean)).toHaveLength(1)
    }
  })
})

describe('the event\'s end', () => {
  it('is 11:59 PM Louisiana time on end_date, else on date (eventEndMs, never a second copy)', () => {
    expect(eventEndMs({ date: '2026-10-24', endDate: null })).toBe(Date.parse('2026-10-25T04:59:00Z'))
    expect(eventEndMs({ date: '2026-10-24', endDate: '2026-10-25' })).toBe(Date.parse('2026-10-26T04:59:00Z'))
    // After the November clock change the same clock time is an hour later in UTC.
    expect(eventEndMs({ date: '2026-11-01', endDate: null })).toBe(Date.parse('2026-11-02T05:59:00Z'))
  })
})
