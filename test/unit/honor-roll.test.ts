// The Champions tab's honor roll as data (src/areas/events/honorRoll.ts):
// grouping by title with co-champions sharing a year, the filters, the years
// with no champion on record said as ranges, and a person's wins.
import { describe, expect, it } from 'vitest'
import type { ApiChampion } from '@/lib/api'
import { applyFilter, decadeOf, decadesOf, groupByTitle, missingRanges, rangesInWords, titleSlug, winsOf } from '@/areas/events/honorRoll'

const row = (year: number, champion: string, title = 'State Champion', kind: ApiChampion['kind'] = 'state'): ApiChampion => ({
  id: `${kind}-${title}-${year}-${champion}`, year, title, champion, notes: null, tournament_id: null, tournament_name: null, kind, photo_url: null,
})

const ROWS = [
  row(2020, 'Player Two'), row(2019, 'Player One'), row(2019, 'Player Three'), row(2015, 'Player One'), row(2012, 'Player Two'), row(2011, 'Player Two'),
  row(2020, 'Player Five', 'Blitz Champion'),
  row(2022, 'Kid One', 'K-5', 'scholastic'),
]

describe('groupByTitle', () => {
  it('groups one list by title, the most awarded first, years newest first', () => {
    const titles = groupByTitle(ROWS, 'state')
    expect(titles.map((t) => t.slug)).toEqual(['state-champion', 'blitz-champion'])
    expect(titles[0].years.map((y) => y.year)).toEqual([2020, 2019, 2015, 2012, 2011])
  })
  it('puts co-champions in one row, in name order', () => {
    const y2019 = groupByTitle(ROWS, 'state')[0].years.find((y) => y.year === 2019)!
    expect(y2019.champions.map((c) => c.champion)).toEqual(['Player One', 'Player Three'])
  })
  it('keeps the lists apart', () => {
    expect(groupByTitle(ROWS, 'scholastic').map((t) => t.title)).toEqual(['K-5'])
  })
})

describe('applyFilter', () => {
  const titles = groupByTitle(ROWS, 'state')
  it('filters by title, decade and name, and drops a title with nothing left', () => {
    expect(applyFilter(titles, { title: 'blitz-champion', decade: '', query: '' })).toHaveLength(1)
    const tens = applyFilter(titles, { title: '', decade: '2010', query: '' })
    expect(tens).toHaveLength(1)
    expect(tens[0].years.map((y) => y.year)).toEqual([2019, 2015, 2012, 2011])
    const one = applyFilter(titles, { title: '', decade: '', query: ' player one ' })
    expect(one[0].years.map((y) => y.year)).toEqual([2019, 2015])
    expect(one[0].years[0].champions.map((c) => c.champion)).toEqual(['Player One'])
  })
  it('ignores case and accents in a name', () => {
    const t = groupByTitle([row(2001, 'René Phillips')], 'state')
    expect(applyFilter(t, { title: '', decade: '', query: 'rene' })).toHaveLength(1)
  })
  it('lists the decades newest first', () => {
    expect(decadesOf(titles)).toEqual([2020, 2010])
    expect(decadeOf(1987)).toBe(1980)
  })
})

describe('missing years', () => {
  it('reads the gaps between a title\'s first and last year as ranges, in words', () => {
    const t = groupByTitle([row(1940, 'A'), row(1943, 'B'), row(1944, 'C'), row(1950, 'D'), row(1952, 'E')], 'state')[0]
    expect(missingRanges(t)).toEqual([[1941, 1942], [1945, 1949], [1951, 1951]])
    expect(rangesInWords(missingRanges(t))).toBe('1941 to 1942, 1945 to 1949 and 1951')
    expect(rangesInWords([[1951, 1951]])).toBe('1951')
    expect(missingRanges(groupByTitle([row(1940, 'A'), row(1941, 'B')], 'state')[0])).toEqual([])
  })
})

describe('slugs and wins', () => {
  it('writes a title as a slug and finds a person\'s wins newest first', () => {
    expect(titleSlug('Lower Elementary')).toBe('lower-elementary')
    expect(winsOf(ROWS, 'state', 'player one').map((w) => w.year)).toEqual([2019, 2015])
  })
})
