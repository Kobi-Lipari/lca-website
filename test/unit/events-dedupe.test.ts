import { describe, expect, it } from 'vitest'
import { dedupeEvents, groupEvents, normalizeTitle, pairKey, daysBetween, possibleDuplicates, type DedupeEvent } from '../../domain/events/dedupe'

const ev = (id: string, name: string, start_date: string, origin: DedupeEvent['origin'] = 'feed', more: Partial<DedupeEvent> = {}): DedupeEvent => ({
  id, name, start_date, origin, state: 'LA', city: 'Houma', created_by: origin === 'manual' ? 'u1' : null, created_at: '2026-01-01 00:00:00', ...more,
})

describe('normalizeTitle', () => {
  it('lowercases, strips punctuation, collapses spaces, drops years and filler', () => {
    expect(normalizeTitle('The 2026  Annual Baton-Rouge Open!')).toBe('baton rouge open')
    expect(normalizeTitle("Baton Rouge Open '26")).toBe('baton rouge open')
    expect(normalizeTitle('Kids & Parents Open')).toBe('kids parents open')
  })
  it('keeps numbers that are not years', () => {
    expect(normalizeTitle('Round 3 Open')).toBe('round 3 open')
  })
  it('is empty for a title of only filler', () => {
    expect(normalizeTitle('The Annual 2026')).toBe('')
  })
})

describe('dedupeEvents', () => {
  it('merges a feed and a manual record of the same title 80 days apart, keeping the feed record', () => {
    const out = dedupeEvents([ev('m', 'Spring Open', '2026-03-01', 'manual'), ev('f', 'Spring Open 2026', '2026-05-20')])
    expect(out.map((e) => e.id)).toEqual(['f'])
  })
  it('merges exactly 90 days apart, not 91', () => {
    expect(dedupeEvents([ev('a', 'Open', '2026-01-01'), ev('b', 'Open', '2026-04-01', 'manual')])).toHaveLength(1)
    expect(dedupeEvents([ev('a', 'Open', '2026-01-01'), ev('b', 'Open', '2026-04-02', 'manual')])).toHaveLength(2)
  })
  it('keeps the same title a year apart as two events', () => {
    expect(dedupeEvents([ev('a', 'Fall Open 2025', '2025-10-10'), ev('b', 'Fall Open 2026', '2026-10-09', 'manual')])).toHaveLength(2)
  })
  it('handles a monthly event: one person\'s entries inside the window are one card, a later month is its own, and the feed months all stay', () => {
    const monthly = [
      ev('m1', 'Monthly Quad', '2026-01-10', 'manual'), ev('m2', 'Monthly Quad', '2026-02-10', 'manual'),
      ev('m3', 'Monthly Quad', '2026-03-10', 'manual'), ev('m4', 'Monthly Quad', '2026-04-12', 'manual'),
    ]
    // One person's own entries within 90 days of each other all merge into one group only while every pair is in the window.
    const out = dedupeEvents(monthly)
    expect(out.map((e) => e.id)).toEqual(['m1', 'm4'])
    // From the feed, which never merges with itself, every month keeps its own card.
    const feed = monthly.map((e, i) => ev(`f${i}`, e.name, e.start_date))
    expect(dedupeEvents(feed)).toHaveLength(4)
  })
  it('does not merge different titles', () => {
    expect(dedupeEvents([ev('a', 'Fall Open', '2026-10-10'), ev('b', 'Fall Classic', '2026-10-10', 'manual')])).toHaveLength(2)
  })
  it('merges near-duplicates that differ in punctuation, case and filler', () => {
    expect(dedupeEvents([ev('a', 'ANNUAL  Gulf-Coast Open', '2026-06-01'), ev('b', 'gulf coast open 2026', '2026-06-02', 'manual')])).toHaveLength(1)
  })
  it('never merges the feed with the feed', () => {
    const out = dedupeEvents([ev('f1', 'Open', '2026-06-01'), ev('f2', 'Open', '2026-06-02')])
    expect(out.map((e) => e.id)).toEqual(['f1', 'f2'])
  })
  it('does not let a manual entry hide a feed event in another state or another city (the hijack)', () => {
    expect(dedupeEvents([ev('f', 'Gulf Coast Open', '2026-06-01'), ev('m', 'Gulf Coast Open', '2026-06-02', 'manual', { state: 'TX' })])).toHaveLength(2)
    expect(dedupeEvents([ev('f', 'Gulf Coast Open', '2026-06-01'), ev('m', 'Gulf Coast Open', '2026-06-02', 'manual', { city: 'Baton Rouge' })])).toHaveLength(2)
    expect(dedupeEvents([ev('f', 'Gulf Coast Open', '2026-06-01'), ev('m', 'Gulf Coast Open', '2026-06-02', 'manual', { state: null })])).toHaveLength(2)
  })
  it('merges across a missing or differently written city when the state matches', () => {
    expect(dedupeEvents([ev('f', 'Open', '2026-06-01', 'feed', { city: null }), ev('m', 'Open', '2026-06-02', 'manual')])).toHaveLength(1)
    expect(dedupeEvents([ev('f', 'Open', '2026-06-01', 'feed', { city: 'New  Orleans.' }), ev('m', 'Open', '2026-06-02', 'manual', { city: 'new orleans' })])).toHaveLength(1)
  })
  it('merges manual entries only when the same person made them, keeping the earlier created_at', () => {
    const mine = [ev('a', 'Open', '2026-06-05', 'manual', { created_at: '2026-02-02 00:00:00' }), ev('b', 'Open', '2026-06-01', 'manual', { created_at: '2026-02-01 00:00:00' })]
    expect(dedupeEvents(mine).map((e) => e.id)).toEqual(['b'])
    const two = [ev('a', 'Open', '2026-06-05', 'manual', { created_by: 'u1' }), ev('b', 'Open', '2026-06-01', 'manual', { created_by: 'u2' })]
    expect(dedupeEvents(two).map((e) => e.id)).toEqual(['a', 'b'])
    expect(dedupeEvents([ev('a', 'Open', '2026-06-05', 'manual', { created_by: null }), ev('b', 'Open', '2026-06-01', 'manual', { created_by: null })])).toHaveLength(2)
  })
  it('breaks ties by the order read, stably', () => {
    const a = [ev('m1', 'Open', '2026-06-01', 'manual'), ev('m2', 'Open', '2026-06-02', 'manual')]
    expect(dedupeEvents(a).map((e) => e.id)).toEqual(['m1'])
    expect(dedupeEvents([...a].reverse()).map((e) => e.id)).toEqual(['m2'])
    expect(dedupeEvents(a)).toEqual(dedupeEvents(a))
  })
  it('never merges or hides an LCA event', () => {
    const out = dedupeEvents([ev('l', 'Spring Open', '2026-05-01', 'lca'), ev('f', 'Spring Open', '2026-05-01'), ev('m', 'Spring Open', '2026-05-01', 'manual')])
    expect(out.map((e) => e.id)).toEqual(['l', 'f'])
  })
  it('never groups an event whose title normalizes to nothing', () => {
    expect(dedupeEvents([ev('a', '2026', '2026-05-01'), ev('b', '2026', '2026-05-01', 'manual')])).toHaveLength(2)
  })
  it('honors a "not the same" override in either order', () => {
    const notSame = new Set([pairKey('b', 'a')])
    expect(dedupeEvents([ev('a', 'Open', '2026-06-01'), ev('b', 'Open', '2026-06-02', 'manual')], notSame)).toHaveLength(2)
  })
  it('keeps the order of first records', () => {
    const out = dedupeEvents([ev('x', 'Alpha', '2026-01-01'), ev('y', 'Beta', '2026-01-02'), ev('z', 'Alpha', '2026-01-03', 'manual')])
    expect(out.map((e) => e.id)).toEqual(['x', 'y'])
  })
  it('does not chain: a group needs every member within the window', () => {
    const out = dedupeEvents([ev('a', 'Open', '2026-01-01', 'manual'), ev('b', 'Open', '2026-03-15', 'manual'), ev('c', 'Open', '2026-05-28', 'manual')])
    expect(out.map((e) => e.id)).toEqual(['a', 'c'])
  })
})

describe('groupEvents', () => {
  it('lists what each card stands for', () => {
    const g = groupEvents([ev('m', 'Open', '2026-06-01', 'manual'), ev('f', 'Open', '2026-06-02')])
    expect(g).toHaveLength(1)
    expect(g[0].kept.id).toBe('f')
    expect(g[0].merged.map((e) => e.id)).toEqual(['m'])
  })
  it('daysBetween is NaN for a bad date', () => {
    expect(daysBetween('x', '2026-01-01')).toBeNaN()
  })
})

describe('possibleDuplicates', () => {
  it('lists two people\'s manual entries and a feed event with a manual one elsewhere, not merged pairs or answered ones', () => {
    const events = [
      ev('a', 'Open', '2026-06-01', 'manual', { created_by: 'u1' }), ev('b', 'Open', '2026-06-02', 'manual', { created_by: 'u2' }),
      ev('f', 'Cup', '2026-07-01'), ev('m', 'Cup', '2026-07-02', 'manual', { state: 'TX' }),
      ev('f2', 'Rapid', '2026-08-01'), ev('m2', 'Rapid', '2026-08-02', 'manual'),
      ev('f3', 'Blitz', '2026-09-01'), ev('f4', 'Blitz', '2026-09-02'),
    ]
    expect(possibleDuplicates(events).map(([x, y]) => `${x.id}+${y.id}`)).toEqual(['a+b', 'f+m'])
    expect(possibleDuplicates(events, new Set([pairKey('a', 'b')])).map(([x, y]) => `${x.id}+${y.id}`)).toEqual(['f+m'])
  })
})
