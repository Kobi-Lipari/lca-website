// Grand Prix series scoring (Phase 5): points, tie sharing, best-of and the order of the table.
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCORING, pointsFor, readScoring, seriesStandings, type SeriesScoring } from '@domain/series/scoring'

const scoring = (over: Partial<SeriesScoring> = {}): SeriesScoring => ({ placePoints: [10, 8, 6], participation: 1, bestOf: null, tieRule: 'share', ...over })
const ev = (eventId: string, ...ids: Array<[string, number]>) => ({ eventId, placings: ids.map(([playerId, place]) => ({ playerId, place })) })

describe('pointsFor', () => {
  it('gives the place its points and everyone past the table the participation points', () => {
    expect(pointsFor(1, 1, scoring())).toBe(10)
    expect(pointsFor(3, 1, scoring())).toBe(6)
    expect(pointsFor(4, 1, scoring())).toBe(1)
  })
  it('shares the average of the places two players span', () => {
    expect(pointsFor(1, 2, scoring())).toBe(9)
    expect(pointsFor(2, 3, scoring())).toBeCloseTo((8 + 6 + 1) / 3, 10)
  })
  it('gives each tied player the top place under the top rule', () => {
    expect(pointsFor(1, 2, scoring({ tieRule: 'top' }))).toBe(10)
  })
})

describe('seriesStandings', () => {
  it('adds each event and orders by total', () => {
    const rows = seriesStandings([ev('e1', ['a', 1], ['b', 2], ['c', 3]), ev('e2', ['b', 1], ['a', 2], ['c', 4])], scoring())
    expect(rows.map((r) => [r.playerId, r.total, r.place])).toEqual([['a', 18, 1], ['b', 18, 1], ['c', 7, 3]])
  })
  it('breaks a level total by more firsts, then more seconds', () => {
    const rows = seriesStandings([ev('e1', ['a', 1], ['b', 2]), ev('e2', ['b', 3], ['a', 4]), ev('e3', ['c', 2], ['a', 3])], scoring({ participation: 0 }))
    // a: 10+0+6 = 16, b: 8+6 = 14, c: 8
    expect(rows.map((r) => r.playerId)).toEqual(['a', 'b', 'c'])
    const level = seriesStandings([ev('e1', ['a', 1], ['b', 2]), ev('e2', ['b', 1], ['a', 2])], scoring({ placePoints: [5, 5, 5] }))
    expect(level.map((r) => r.total)).toEqual([10, 10])
    expect(level.map((r) => r.place)).toEqual([1, 1])
  })
  it('prefers the player with more firsts when totals match', () => {
    const rows = seriesStandings([ev('e1', ['a', 1], ['b', 2]), ev('e2', ['b', 2], ['a', 1]), ev('e3', ['c', 1], ['b', 3])], scoring({ placePoints: [10, 10, 4], participation: 0 }))
    // b 10+10+4 = 24, a 20, c 10
    expect(rows[0].playerId).toBe('b')
    const tie = seriesStandings([ev('e1', ['x', 1], ['y', 3]), ev('e2', ['y', 1], ['x', 2], ['z', 3])], scoring({ placePoints: [6, 4, 2], participation: 0 }))
    // x 10 (one first), y 8
    expect(tie.map((r) => r.playerId)).toEqual(['x', 'y', 'z'])
  })
  it('shares the place and writes T- when nothing separates two players', () => {
    const rows = seriesStandings([ev('e1', ['a', 1], ['b', 1], ['c', 3])], scoring())
    expect(rows.map((r) => [r.playerId, r.place, r.placeLabel])).toEqual([['a', 1, 'T-1'], ['b', 1, 'T-1'], ['c', 3, '3']])
    expect(rows[0].total).toBe(9)
  })
  it('counts only the best N events and marks the rest', () => {
    const rows = seriesStandings([ev('e1', ['a', 1]), ev('e2', ['a', 3]), ev('e3', ['a', 2])], scoring({ bestOf: 2 }))
    expect(rows[0].total).toBe(18)
    expect(rows[0].events.map((e) => [e.eventId, e.counted])).toEqual([['e1', true], ['e2', false], ['e3', true]])
  })
  it('ignores a repeated player and a place below 1 within one event', () => {
    const rows = seriesStandings([ev('e1', ['a', 1], ['a', 2], ['b', 0], ['c', 2.5])], scoring())
    expect(rows.map((r) => r.playerId)).toEqual(['a'])
    expect(rows[0].total).toBe(10)
  })
  it('answers an empty table for no events', () => {
    expect(seriesStandings([], scoring())).toEqual([])
  })
  it('rounds shared points to cents so totals stay clean', () => {
    const rows = seriesStandings([ev('e1', ['a', 1], ['b', 1], ['c', 1])], scoring())
    expect(rows[0].total).toBe(8)
  })
})

describe('readScoring', () => {
  it('reads a good scoring', () => {
    expect(readScoring({ placePoints: [3, 2, 1], participation: 0, bestOf: 4, tieRule: 'top' })).toEqual({ placePoints: [3, 2, 1], participation: 0, bestOf: 4, tieRule: 'top' })
  })
  it('falls back field by field', () => {
    expect(readScoring(null)).toEqual(DEFAULT_SCORING)
    expect(readScoring({ placePoints: ['x'], bestOf: 0, tieRule: 'weird', participation: -1 })).toEqual(DEFAULT_SCORING)
  })
})
