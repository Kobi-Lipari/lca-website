// test/unit/round-alerts-domain.test.ts
// The pure rules of the round-ready emails: grouping per address, the subject, the dedupe key, quiet hours and the
// retry bound. Every name and address here is made up.
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ROUND_START,
  NOTIFICATION_KEEP_DAYS,
  ROUND_ALERT_MAX_ATTEMPTS,
  centralHour,
  cleanupDue,
  inQuietHours,
  isQuietHour,
  mayRetry,
  organizedByLine,
  planAlerts,
  roundAlertKey,
  roundStartWall,
  roundSubject,
  type CandidateLine,
} from '../../domain/live/roundAlerts'
import { lcaTimeToMs } from '../../domain/format/centralTime'

const line = (over: Partial<CandidateLine>): CandidateLine => ({ address: 'parent@sample.test.lca', name: 'Maya', text: 'Open, board 4', reason: 'guardian', memberId: 'g1', sectionId: 'sec-open', ...over })

describe('planAlerts', () => {
  it('makes one email for a parent of two, lines in order', () => {
    const plans = planAlerts([line({}), line({ name: 'Leo', text: 'U1000, board 9' })])
    expect(plans).toHaveLength(1)
    expect(plans[0].lines.map((l) => l.name)).toEqual(['Maya', 'Leo'])
    expect(plans[0].keyMemberId).toBe('g1')
  })

  it('treats two spellings of one address as one, and keeps every member behind it sorted', () => {
    const plans = planAlerts([line({ memberId: 'z9' }), line({ address: ' Parent@Sample.Test.LCA ', name: 'Leo', memberId: 'a1' })])
    expect(plans).toHaveLength(1)
    expect(plans[0].memberIds).toEqual(['a1', 'z9'])
    expect(plans[0].keyMemberId).toBe('a1')
  })

  it('lists a repeated line once and drops a line with no address', () => {
    const plans = planAlerts([line({}), line({}), line({ address: '  ' })])
    expect(plans).toHaveLength(1)
    expect(plans[0].lines).toHaveLength(1)
  })

  it('keeps separate addresses apart, in a fixed order', () => {
    const plans = planAlerts([line({ address: 'b@sample.test.lca' }), line({ address: 'a@sample.test.lca' })])
    expect(plans.map((p) => p.address)).toEqual(['a@sample.test.lca', 'b@sample.test.lca'])
  })
})

describe('roundSubject and the key', () => {
  it('names the round and each child once', () => {
    expect(roundSubject(3, ['Maya', 'Leo'])).toBe('Round 3 pairings: Maya, Leo')
    expect(roundSubject(3, ['Maya', 'Maya', ' '])).toBe('Round 3 pairings: Maya')
    expect(roundSubject(2, [])).toBe('Round 2 pairings')
  })

  it('writes round:{id}:{n}:{sections}:{member}, the sections sorted and each once, and "all" for none', () => {
    expect(roundAlertKey('t1', 3, ['sec-b', 'sec-a', 'sec-b'], 'm9')).toBe('round:t1:3:sec-a+sec-b:m9')
    expect(roundAlertKey('t1', 3, ['sec-a'], 'm9')).toBe('round:t1:3:sec-a:m9')
    expect(roundAlertKey('t1', 3, [], 'm9')).toBe('round:t1:3:all:m9')
    // Two sections published apart are two keys, so a parent with a child in each gets both emails.
    expect(roundAlertKey('t1', 3, ['sec-a'], 'm9')).not.toBe(roundAlertKey('t1', 3, ['sec-b'], 'm9'))
  })

  it('collects the sections an email covers, sorted, leaving out an event line\'s none', () => {
    const plans = planAlerts([line({ sectionId: 'sec-u1200' }), line({ name: 'Leo', sectionId: 'sec-open' }), line({ name: 'Sample Open', reason: 'follower', sectionId: null })])
    expect(plans[0].sectionIds).toEqual(['sec-open', 'sec-u1200'])
  })

  it('writes the organizer line of a member-created event', () => {
    expect(organizedByLine('Sample Club')).toBe('Organized by Sample Club. Not an LCA event.')
  })
})

describe('quiet hours (Central, 9 PM to 7 AM)', () => {
  // December: Central is UTC-6.
  const at = (h: number, m = 0) => Date.UTC(2026, 11, 12, h + 6, m)
  it('reads the Central hour', () => {
    expect(centralHour(at(8))).toBe(8)
    expect(centralHour(at(0))).toBe(0)
    expect(centralHour(at(23))).toBe(23)
  })

  it('holds the night and frees the day', () => {
    expect(inQuietHours(at(21))).toBe(true)
    expect(inQuietHours(at(23, 59))).toBe(true)
    expect(inQuietHours(at(3))).toBe(true)
    expect(inQuietHours(at(6, 59))).toBe(true)
    expect(inQuietHours(at(7))).toBe(false)
    expect(inQuietHours(at(20, 59))).toBe(false)
  })

  it('lets through a round that starts within the hour or has started, at any hour', () => {
    expect(inQuietHours(at(6, 30), at(7, 15))).toBe(false)
    expect(inQuietHours(at(6, 30), at(6, 0))).toBe(false)
    expect(inQuietHours(at(6, 30), at(9, 0))).toBe(true)
    expect(inQuietHours(at(6, 30), null)).toBe(true)
  })
})

describe('mayRetry', () => {
  it('allows three tries in all', () => {
    expect(ROUND_ALERT_MAX_ATTEMPTS).toBe(3)
    expect([0, 1, 2, 3].map(mayRetry)).toEqual([true, true, true, false])
  })
})

describe('a round with a date and no time', () => {
  it('starts at the round\'s own time, else the schedule\'s first time, else nine in the morning', () => {
    expect(roundStartWall('2026-12-13', '14:30', '10:00')).toBe('2026-12-13T14:30')
    expect(roundStartWall('2026-12-13', null, '10:00')).toBe('2026-12-13T10:00')
    expect(roundStartWall('2026-12-13', '', null)).toBe(`2026-12-13T${DEFAULT_ROUND_START}`)
    expect(DEFAULT_ROUND_START).toBe('09:00')
  })

  it('is nine Central on either side of both daylight saving changes, never midnight', () => {
    const at = (date: string) => lcaTimeToMs(roundStartWall(date, null, null))
    expect(at('2026-03-07')).toBe(Date.UTC(2026, 2, 7, 15, 0)) // CST
    expect(at('2026-03-08')).toBe(Date.UTC(2026, 2, 8, 14, 0)) // CDT from 2 AM
    expect(at('2026-07-04')).toBe(Date.UTC(2026, 6, 4, 14, 0)) // CDT
    expect(at('2026-10-31')).toBe(Date.UTC(2026, 9, 31, 14, 0)) // CDT
    expect(at('2026-11-01')).toBe(Date.UTC(2026, 10, 1, 15, 0)) // CST from 2 AM
    expect(centralHour(at('2026-03-08'))).toBe(9)
    expect(centralHour(at('2026-11-01'))).toBe(9)
  })
})

describe('isQuietHour and the cleanup hour', () => {
  const at = (h: number, m = 0) => Date.UTC(2026, 11, 12, h + 6, m)
  it('is 9 PM to 7 AM Central', () => {
    expect([6, 7, 12, 20, 21, 23, 0].map((h) => isQuietHour(at(h)))).toEqual([true, false, false, false, true, true, true])
  })
  it('clears old outbox rows once a day, in the first run of 3 AM Central, and keeps 60 days', () => {
    expect(cleanupDue(at(3, 0))).toBe(true)
    expect(cleanupDue(at(3, 4))).toBe(true)
    expect(cleanupDue(at(3, 5))).toBe(false)
    expect(cleanupDue(at(2, 59))).toBe(false)
    expect(cleanupDue(at(15, 0))).toBe(false)
    expect(NOTIFICATION_KEEP_DAYS).toBe(60)
  })
})
