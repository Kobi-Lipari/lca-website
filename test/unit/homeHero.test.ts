// test/unit/homeHero.test.ts
//
// The homepage hero ladder, domain/events/homeHero.ts: every rung, the window
// edges, ties, Central time at midnight, and the rules that keep partner and
// out-of-state events off the registration rungs.
import { describe, expect, it } from 'vitest'
import { selectHomeHero, centralDayNumber, type HeroCandidate } from '../../domain/events/homeHero'

// Wed, Dec 9, 2026, noon Central
const NOW = new Date('2026-12-09T18:00:00Z')

function ev(id: string, start: string, extra: Partial<HeroCandidate> = {}): HeroCandidate {
  return { id, source: 'lca', start_date: start, state: 'LA', status: 'upcoming', registration_status: 'open', ...extra }
}

describe('selectHomeHero', () => {
  it('picks event day for an LCA event being played today, across a multi-day span', () => {
    expect(selectHomeHero([ev('a', '2026-12-08', { end_date: '2026-12-10' })], NOW).mode).toBe('eventDay')
    expect(selectHomeHero([ev('a', '2026-12-09')], NOW).mode).toBe('eventDay')
  })
  it('picks last call at 14 days and register from 15 to 30 days', () => {
    expect(selectHomeHero([ev('a', '2026-12-23')], NOW).mode).toBe('lastCall')
    expect(selectHomeHero([ev('a', '2026-12-24')], NOW).mode).toBe('register')
    expect(selectHomeHero([ev('a', '2027-01-08')], NOW).mode).toBe('register')
    expect(selectHomeHero([ev('a', '2027-01-09')], NOW).mode).not.toBe('register')
  })
  it('a full event is still a registration rung, and says full', () => {
    const pick = selectHomeHero([ev('a', '2026-12-15', { max_players: 10, registered_count: 10 })], NOW)
    expect(pick.mode).toBe('lastCall')
    expect(pick.registration).toBe('full')
  })
  it('picks announced for an LCA event not taking entries, to 60 days', () => {
    expect(selectHomeHero([ev('a', '2027-01-20', { registration_status: 'draft' })], NOW).mode).toBe('announced')
    expect(selectHomeHero([ev('a', '2027-02-07', { registration_status: 'draft' })], NOW).mode).toBe('announced')
    expect(selectHomeHero([ev('a', '2027-02-08', { registration_status: 'draft' })], NOW).mode).toBe('quiet')
  })
  it('never gives a partner event a registration rung', () => {
    const pick = selectHomeHero([ev('p', '2026-12-12', { source: 'clearinghouse', registration_status: null })], NOW)
    expect(pick.mode).toBe('nearby')
    expect(pick.registration).toBeNull()
  })
  it('never gives an out-of-state event the hero', () => {
    expect(selectHomeHero([ev('p', '2026-12-12', { source: 'clearinghouse', state: 'TX' })], NOW).mode).toBe('clubs')
    expect(selectHomeHero([ev('a', '2026-12-12', { state: 'TX' })], NOW).mode).toBe('clubs')
  })
  it('falls to quiet when events are listed but none is close, and to clubs when nothing is', () => {
    expect(selectHomeHero([ev('p', '2027-03-01', { source: 'clearinghouse' })], NOW).mode).toBe('quiet')
    expect(selectHomeHero([], NOW).mode).toBe('clubs')
    expect(selectHomeHero(null, NOW).mode).toBe('clubs')
  })
  it('ignores completed events, past events and unreadable dates', () => {
    const rows = [ev('a', '2026-12-09', { status: 'completed' }), ev('b', '2026-12-01'), ev('c', 'soon')]
    expect(selectHomeHero(rows, NOW).mode).toBe('clubs')
  })
  it('breaks ties by the earlier date, then the lower id, whatever the feed order', () => {
    const rows = [ev('z', '2026-12-20'), ev('b', '2026-12-20'), ev('c', '2026-12-18')]
    expect(selectHomeHero(rows, NOW).event?.id).toBe('c')
    expect(selectHomeHero([rows[0], rows[1]], NOW).event?.id).toBe('b')
    expect(selectHomeHero([rows[1], rows[0]], NOW).event?.id).toBe('b')
  })
  it('reads today in Central time: 11:30 PM on the 8th is still the 8th, across daylight saving', () => {
    expect(selectHomeHero([ev('a', '2026-12-09')], new Date('2026-12-09T05:30:00Z')).mode).toBe('lastCall')
    expect(selectHomeHero([ev('a', '2026-12-09')], new Date('2026-12-09T06:30:00Z')).mode).toBe('eventDay')
    // Sunday, Mar 14, 2027: the clocks move forward at 2 AM Central
    expect(centralDayNumber(new Date('2027-03-14T07:30:00Z'))).toBe(centralDayNumber(new Date('2027-03-14T20:00:00Z')))
  })
})
