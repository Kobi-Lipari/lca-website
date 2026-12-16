// The series list an admin keeps: what is accepted, what is refused and in what words.
import { describe, expect, it } from 'vitest'
import { cleanSeriesList, parsePlacePoints, SERIES_LIMITS } from '@domain/series/list'

const scoring = { placePoints: [10, 8, 6], participation: 1, bestOf: null, tieRule: 'share' as const }
const entry = (over: Record<string, unknown> = {}) => ({ name: 'Sample Grand Prix', season: '2026-27', scoring, events: ['t1', 't2'], ...over })

describe('cleanSeriesList', () => {
  it('accepts a list, trims text and gives new entries the next free id', () => {
    const r = cleanSeriesList([entry({ id: 4, name: '  Sample Grand Prix ' }), entry({ name: 'Second', season: ' 2027-28 ' })])
    expect(r.error).toBeNull()
    expect(r.list?.map((s) => [s.id, s.name, s.season])).toEqual([[4, 'Sample Grand Prix', '2026-27'], [5, 'Second', '2027-28']])
  })
  it('accepts an empty list (no series)', () => {
    expect(cleanSeriesList([])).toEqual({ error: null, list: [] })
  })
  it('refuses what is not a list, and too many series', () => {
    expect(cleanSeriesList(null).error).toMatch(/missing/)
    expect(cleanSeriesList(Array.from({ length: SERIES_LIMITS.series + 1 }, (_, i) => entry({ name: `S${i}` }))).error).toMatch(/at most 20/)
  })
  it('refuses a missing or long name, a missing season and a repeat', () => {
    expect(cleanSeriesList([entry({ name: ' ' })]).error).toBe('Series 1 needs a name.')
    expect(cleanSeriesList([entry({ name: 'x'.repeat(81) })]).error).toMatch(/over 80/)
    expect(cleanSeriesList([entry({ season: '' })]).error).toMatch(/needs a season/)
    expect(cleanSeriesList([entry(), entry({ name: 'sample grand prix' })]).error).toMatch(/listed twice/)
    expect(cleanSeriesList([entry({ id: 2 }), entry({ id: 2, name: 'B' })]).error).toBe('Two series share one id.')
  })
  it('refuses unusable scoring in plain words', () => {
    expect(cleanSeriesList([entry({ scoring: { ...scoring, placePoints: [] } })]).error).toMatch(/points for each place/)
    expect(cleanSeriesList([entry({ scoring: { ...scoring, placePoints: [10, -1] } })]).error).toMatch(/points for each place/)
    expect(cleanSeriesList([entry({ scoring: { ...scoring, participation: 'x' } })]).error).toMatch(/points for playing/)
    expect(cleanSeriesList([entry({ scoring: { ...scoring, bestOf: 0 } })]).error).toMatch(/best events counted/)
    expect(cleanSeriesList([entry({ scoring: { ...scoring, tieRule: 'weird' } })]).error).toMatch(/tied players/)
  })
  it('keeps a blank best-of as all events', () => {
    expect(cleanSeriesList([entry({ scoring: { ...scoring, bestOf: undefined } })]).list?.[0].scoring.bestOf).toBeNull()
  })
  it('refuses event lists that are missing, repeat an event or are unreadable', () => {
    expect(cleanSeriesList([entry({ events: 'x' })]).error).toMatch(/events are missing/)
    expect(cleanSeriesList([entry({ events: ['a', 'a'] })]).error).toMatch(/twice/)
    expect(cleanSeriesList([entry({ events: ['a', 5] })]).error).toMatch(/not readable/)
    expect(cleanSeriesList([entry({ events: Array.from({ length: 61 }, (_, i) => `t${i}`) })]).error).toMatch(/at most 60/)
  })
})

describe('parsePlacePoints', () => {
  it('reads commas and spaces', () => {
    expect(parsePlacePoints('10, 8 6,5')).toEqual([10, 8, 6, 5])
  })
  it('refuses a part that is not a number, a negative one and nothing', () => {
    expect(parsePlacePoints('10, x')).toBeNull()
    expect(parsePlacePoints('10, -2')).toBeNull()
    expect(parsePlacePoints('  ')).toBeNull()
  })
})
