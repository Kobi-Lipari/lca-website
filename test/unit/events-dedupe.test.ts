import { describe, expect, it } from 'vitest'
import { dedupeEvents, groupEvents, normalizeTitle, pairKey, daysBetween, type DedupeEvent } from '../../domain/events/dedupe'

const ev = (id: string, name: string, start_date: string, origin: DedupeEvent['origin'] = 'feed'): DedupeEvent => ({ id, name, start_date, origin })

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
  it('merges the same title 80 days apart and keeps the feed record', () => {
    const out = dedupeEvents([ev('m', 'Spring Open', '2026-03-01', 'manual'), ev('f', 'Spring Open 2026', '2026-05-20')])
    expect(out.map((e) => e.id)).toEqual(['f'])
  })
  it('merges exactly 90 days apart, not 91', () => {
    expect(dedupeEvents([ev('a', 'Open', '2026-01-01'), ev('b', 'Open', '2026-04-01')])).toHaveLength(1)
    expect(dedupeEvents([ev('a', 'Open', '2026-01-01'), ev('b', 'Open', '2026-04-02')])).toHaveLength(2)
  })
  it('keeps the same title a year apart as two events', () => {
    expect(dedupeEvents([ev('a', 'Fall Open 2025', '2025-10-10'), ev('b', 'Fall Open 2026', '2026-10-09')])).toHaveLength(2)
  })
  it('does not merge different titles', () => {
    expect(dedupeEvents([ev('a', 'Fall Open', '2026-10-10'), ev('b', 'Fall Classic', '2026-10-10')])).toHaveLength(2)
  })
  it('merges near-duplicates that differ in punctuation, case and filler', () => {
    expect(dedupeEvents([ev('a', 'ANNUAL  Gulf-Coast Open', '2026-06-01'), ev('b', 'gulf coast open 2026', '2026-06-02', 'manual')])).toHaveLength(1)
  })
  it('falls back to the manual record when no feed record exists', () => {
    const out = dedupeEvents([ev('m1', 'Open', '2026-06-01', 'manual'), ev('m2', 'Open', '2026-06-03', 'manual')])
    expect(out.map((e) => e.id)).toEqual(['m1'])
  })
  it('breaks ties by the order read, stably', () => {
    const a = [ev('f1', 'Open', '2026-06-01'), ev('f2', 'Open', '2026-06-02')]
    expect(dedupeEvents(a).map((e) => e.id)).toEqual(['f1'])
    expect(dedupeEvents([...a].reverse()).map((e) => e.id)).toEqual(['f2'])
    expect(dedupeEvents(a)).toEqual(dedupeEvents(a))
  })
  it('never merges or hides an LCA event', () => {
    const out = dedupeEvents([ev('l', 'Spring Open', '2026-05-01', 'lca'), ev('f', 'Spring Open', '2026-05-01')])
    expect(out.map((e) => e.id)).toEqual(['l', 'f'])
  })
  it('never groups an event whose title normalizes to nothing', () => {
    expect(dedupeEvents([ev('a', '2026', '2026-05-01'), ev('b', '2026', '2026-05-01')])).toHaveLength(2)
  })
  it('honors a "not the same" override in either order', () => {
    const notSame = new Set([pairKey('b', 'a')])
    expect(dedupeEvents([ev('a', 'Open', '2026-06-01'), ev('b', 'Open', '2026-06-02')], notSame)).toHaveLength(2)
  })
  it('keeps the order of first records', () => {
    const out = dedupeEvents([ev('x', 'Alpha', '2026-01-01'), ev('y', 'Beta', '2026-01-02'), ev('z', 'Alpha', '2026-01-03', 'manual')])
    expect(out.map((e) => e.id)).toEqual(['x', 'y'])
  })
  it('does not chain: a group needs every member within the window', () => {
    const out = dedupeEvents([ev('a', 'Open', '2026-01-01'), ev('b', 'Open', '2026-03-15'), ev('c', 'Open', '2026-05-28')])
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
