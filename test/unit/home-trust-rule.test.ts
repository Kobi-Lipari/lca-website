// The right half of the home hero's trust strip: which of four contents it says (src/components/home/trustRule.ts).
// Every name is made up. "Now" is Friday, Dec 11, 2026, noon in Louisiana, so today is 2026-12-11.
import { describe, expect, it } from 'vitest'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { chooseTrustRight, latestResults, monthCount, soonOthers, type FinishedEvent } from '@/components/home/trustRule'
import { sampleInput } from '@/components/home/trustRuleSamples'

const NOW = Date.parse('2026-12-11T18:00:00Z')
const TODAY = '2026-12-11'

function made(id: string, start: string, over: Partial<UnifiedTournament> = {}): UnifiedTournament {
  return {
    id, name: `Event ${id}`, start_date: start, end_date: null, organizer: null, city: 'New Orleans', state: 'LA', venue: null, rating_system: null,
    eligibility: null, contact: null, link: null, is_lca: 1, source: 'lca', sections: [], ...over,
  }
}
const lca = (id: string, start: string, over: Partial<UnifiedTournament> = {}) => made(id, start, over)
const partner = (id: string, start: string, over: Partial<UnifiedTournament> = {}) => made(id, start, { is_lca: 0, source: 'clearinghouse', link: 'https://example.org/x', ...over })
const done = (id: string, date: string, end: string | null = null, name = `Finished ${id}`): FinishedEvent => ({ id, name, date, end_date: end })
const many = (n: number, day = '2026-12-20') => Array.from({ length: n }, (_, i) => lca(`m${i}`, day))
const pick = (over: Partial<Parameters<typeof chooseTrustRight>[0]>) => chooseTrustRight({ events: [], featured: null, results: null, now: NOW, ...over })

describe('rule 1: more than 10 upcoming LCA events this month', () => {
  it('says the count for 11, and not for exactly 10', () => {
    expect(pick({ events: many(11) })).toEqual({ rule: 1, count: 11 })
    expect(pick({ events: many(10) }).rule).not.toBe(1)
    expect(monthCount(many(10), TODAY)).toBe(10)
  })
  it('counts from today to the end of the month: today yes, yesterday no, the 31st yes, January no', () => {
    expect(monthCount([lca('a', '2026-12-11'), lca('b', '2026-12-10'), lca('c', '2026-12-31'), lca('d', '2027-01-01')], TODAY)).toBe(2)
  })
  it('counts LCA events only: partner and manual events do not count', () => {
    expect(monthCount([...many(8), ...Array.from({ length: 5 }, (_, i) => partner(`p${i}`, '2026-12-20'))], TODAY)).toBe(8)
    expect(pick({ events: [...many(8), ...Array.from({ length: 5 }, (_, i) => partner(`p${i}`, '2026-12-20'))] }).rule).not.toBe(1)
  })
  it('leaves out an event with no name or no real day, so the next rule applies', () => {
    const events = [...many(10), lca('x', '2026-12-20', { name: '  ' }), lca('y', 'soon')]
    expect(monthCount(events, TODAY)).toBe(10)
  })
  it('beats every later rule', () => {
    expect(pick({ events: many(11), results: [done('r', '2026-12-09')], featured: many(1)[0] }).rule).toBe(1)
  })
})

describe('rule 2: results posted for an LCA event in the last 14 days', () => {
  it('uses the last day: today and exactly 14 days back count, 15 days back does not, tomorrow does not', () => {
    expect(latestResults([done('a', '2026-12-11')], TODAY)?.event.id).toBe('a')
    expect(latestResults([done('b', '2026-11-27')], TODAY)?.event.id).toBe('b')
    expect(latestResults([done('c', '2026-11-26')], TODAY)).toBeNull()
    expect(latestResults([done('d', '2026-12-12')], TODAY)).toBeNull()
  })
  it('reads a multi day event by its end date', () => {
    expect(latestResults([done('a', '2026-11-20', '2026-11-29')], TODAY)?.day).toBe('2026-11-29')
    expect(latestResults([done('b', '2026-11-20', '2026-11-22')], TODAY)).toBeNull()
  })
  it('takes the latest finished event, ties by later start and then name', () => {
    expect(latestResults([done('a', '2026-12-01', '2026-12-03'), done('b', '2026-12-05'), done('c', '2026-12-04', '2026-12-05')], TODAY)?.event.id).toBe('b')
    expect(latestResults([done('a', '2026-12-05', null, 'Zed'), done('b', '2026-12-05', null, 'Alpha')], TODAY)?.event.id).toBe('b')
  })
  it('is chosen when rule 1 does not hold, and needs results that arrived', () => {
    expect(pick({ results: [done('a', '2026-12-08')] })).toMatchObject({ rule: 2, day: '2026-12-08' })
    expect(pick({ results: null }).rule).toBe(4)
    expect(pick({ results: [] }).rule).toBe(4)
  })
  it('leaves out a finished event with no name, so the next rule applies', () => {
    expect(pick({ results: [{ ...done('a', '2026-12-08'), name: '' }] }).rule).toBe(4)
  })
})

describe('rule 3: other events within 14 days', () => {
  const featured = lca('f', '2026-12-13')
  it('needs one event besides the featured one; the featured one alone is not enough', () => {
    expect(pick({ events: [featured], featured }).rule).toBe(4)
    expect(pick({ events: [featured, partner('p', '2026-12-18')], featured })).toMatchObject({ rule: 3 })
  })
  it('skips the featured event in the rows', () => {
    const c = pick({ events: [featured, lca('a', '2026-12-14'), partner('b', '2026-12-15')], featured })
    expect(c).toMatchObject({ rule: 3 })
    expect(c.rule === 3 && c.rows.map((r) => r.id)).toEqual(['a', 'b'])
  })
  it('counts exactly 14 days ahead, not 15, and not yesterday; today counts', () => {
    expect(soonOthers([lca('a', '2026-12-25'), lca('b', '2026-12-26'), lca('c', '2026-12-10'), lca('d', '2026-12-11')], null, TODAY).map((e) => e.id)).toEqual(['d', 'a'])
  })
  it('shows at most three rows, soonest first, ties by name', () => {
    const events = [lca('e', '2026-12-20'), lca('b', '2026-12-12', { name: 'Beta' }), lca('a', '2026-12-12', { name: 'Alpha' }), lca('c', '2026-12-15')]
    const c = pick({ events, featured: null })
    expect(c.rule === 3 && c.rows.map((r) => r.id)).toEqual(['a', 'b', 'c'])
  })
  it('works with no featured event, and counts partner events', () => {
    expect(pick({ events: [partner('p', '2026-12-14')], featured: null })).toMatchObject({ rule: 3 })
  })
  it('does not apply to an event further out, so a quiet fortnight falls to rule 4', () => {
    expect(pick({ events: [featured, lca('a', '2027-01-20')], featured }).rule).toBe(4)
  })
  it('comes after rule 2', () => {
    expect(pick({ events: [featured, lca('a', '2026-12-14')], featured, results: [done('r', '2026-12-10')] }).rule).toBe(2)
  })
})

describe('rule 4 and the month boundary', () => {
  it('falls to the join line with an empty or still loading calendar', () => {
    expect(pick({ events: undefined }).rule).toBe(4)
    expect(pick({ events: [] }).rule).toBe(4)
  })
  it('reads the month in Louisiana time: just after midnight UTC on the 1st is still the 30th in Louisiana', () => {
    const lateNov = Date.parse('2026-12-01T03:00:00Z')
    const events = [...many(11, '2026-11-30'), ...many(11, '2026-12-05')]
    expect(chooseTrustRight({ events, featured: null, results: null, now: lateNov })).toEqual({ rule: 1, count: 11 })
  })
})

describe('the stand-ins for looking at each rule give that rule', () => {
  it.each([1, 2, 3, 4] as const)('?trustRule=%i', (rule) => {
    const featured = lca('f', '2026-12-13')
    expect(chooseTrustRight(sampleInput(rule, featured, NOW)).rule).toBe(rule)
    expect(chooseTrustRight(sampleInput(rule, null, NOW)).rule).toBe(rule)
  })
  it('keeps rule 1 on the last day of a month', () => {
    const lastDay = Date.parse('2026-12-31T18:00:00Z')
    expect(chooseTrustRight(sampleInput(1, null, lastDay)).rule).toBe(1)
  })
})
