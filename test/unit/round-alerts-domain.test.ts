// test/unit/round-alerts-domain.test.ts
// The pure rules of the round-ready emails: grouping per address, the subject, the dedupe key, quiet hours and the
// retry bound. Every name and address here is made up.
import { describe, expect, it } from 'vitest'
import {
  ROUND_ALERT_MAX_ATTEMPTS,
  centralHour,
  inQuietHours,
  mayRetry,
  organizedByLine,
  planAlerts,
  roundAlertKey,
  roundSubject,
  type CandidateLine,
} from '../../domain/live/roundAlerts'

const line = (over: Partial<CandidateLine>): CandidateLine => ({ address: 'parent@sample.test.lca', name: 'Maya', text: 'Open, board 4', reason: 'guardian', memberId: 'g1', ...over })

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

  it('writes round:{id}:{n}:{member}', () => {
    expect(roundAlertKey('t1', 3, 'm9')).toBe('round:t1:3:m9')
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
