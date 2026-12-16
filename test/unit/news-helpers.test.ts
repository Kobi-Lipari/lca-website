// The News rebuild's pure helpers (WS10): the filters read from an address, the
// month headings, the dates of an event, a club's dot, and the winners line.
import { describe, expect, it } from 'vitest'
import { dotColour } from '../../domain/news/clubDot'
import { NEWS_CATEGORIES, parseCategory, parseSource, parseYear } from '../../domain/news/categories'
import { eventDates } from '../../domain/news/dates'
import { monthHeading } from '../../domain/news/months'
import { sectionWinners, winnersLine } from '../../domain/news/winners'

describe('reading an address', () => {
  it('takes a category, a source and a year, and reads anything else as none', () => {
    expect(NEWS_CATEGORIES).toEqual(['results', 'announcements', 'clubs', 'scholastic', 'board'])
    expect(parseCategory('clubs')).toBe('clubs')
    expect(parseCategory('weather')).toBeNull()
    expect(parseCategory(null)).toBeNull()
    expect(parseSource('facebook')).toBe('facebook')
    expect(parseSource('lca')).toBe('lca')
    expect(parseSource('twitter')).toBe('all')
    expect(parseSource(undefined)).toBe('all')
    expect(parseYear('2026')).toBe(2026)
    expect(parseYear('26')).toBeNull()
    expect(parseYear('1800')).toBeNull()
    expect(parseYear('2026; DROP')).toBeNull()
  })
})

describe('month headings', () => {
  it('write the month and year, and give back what is not a date', () => {
    expect(monthHeading('2026-10-01')).toBe('October 2026')
    expect(monthHeading('2025-01-31')).toBe('January 2025')
    expect(monthHeading('2026-13-01')).toBe('2026-13-01')
    expect(monthHeading('soon')).toBe('soon')
  })
})

describe('an event\'s days', () => {
  it('carry their weekday, and a range names the year once at its end', () => {
    expect(eventDates('2026-06-13', null)).toBe('Sat, Jun 13, 2026')
    expect(eventDates('2026-06-13', '2026-06-13')).toBe('Sat, Jun 13, 2026')
    expect(eventDates('2026-06-13', '2026-06-14')).toBe('Sat, Jun 13 – Sun, Jun 14, 2026')
  })
})

describe('a club\'s dot', () => {
  it('is the club\'s own colour, and navy where it has none or still the default gold', () => {
    expect(dotColour('#1F4E79')).toBe('#1f4e79')
    expect(dotColour(null)).toBe('#1a2744')
    expect(dotColour('#c8a94a')).toBe('#1a2744')
    expect(dotColour('#C8A94A')).toBe('#1a2744')
    expect(dotColour('blue')).toBe('#1a2744')
  })
})

describe('the winners line', () => {
  const standing = (section: string, place: number, score: number, full_name: string) => ({ section, place, score, full_name })
  it('names each section\'s first place, full names, in the order the sections appear', () => {
    const winners = sectionWinners([
      standing('Open', 1, 3, 'Avery Sample'), standing('Open', 2, 2, 'Riley Example'),
      standing('Under 1200', 1, 2.5, 'Casey Sample'),
    ])
    expect(winnersLine(winners)).toBe('Open: Avery Sample · Under 1200: Casey Sample')
  })
  it('names a small tie, counts a large one, and leaves out a section nobody scored in', () => {
    expect(winnersLine(sectionWinners([standing('Open', 1, 2, 'A One'), standing('Open', 1, 2, 'B Two')]))).toBe('Open: A One and B Two')
    expect(winnersLine(sectionWinners([standing('Open', 1, 2, 'A One'), standing('Open', 1, 2, 'B Two'), standing('Open', 1, 2, 'C Three')]))).toBe('Open: A One, B Two and C Three')
    expect(winnersLine(sectionWinners(['A', 'B', 'C', 'D'].map((n) => standing('Open', 1, 2, `${n} Player`))))).toBe('Open: 4 players tied for first')
    expect(sectionWinners([standing('Open', 1, 0, 'A One')])).toEqual([])
    expect(winnersLine([])).toBe('')
  })
})
