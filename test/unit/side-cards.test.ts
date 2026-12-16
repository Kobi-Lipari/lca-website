// test/unit/side-cards.test.ts
//
// pickSideCards (build spec 5.4): the order of the homepage's side cards, how many show at each width, and the one
// rotating card chosen by the day of the year in Central time.
import { describe, expect, it } from 'vitest'
import { ROTATING_POOL, centralDayOfYear, pickSideCards, rotatingCard, sideCardCount } from '@domain/events/sideCards'

const NOON = (iso: string) => new Date(`${iso}T18:00:00Z`) // noon in Louisiana in winter, 1 PM in summer

describe('sideCardCount', () => {
  it.each([
    [320, 1], [390, 1], [600, 1],
    [601, 2], [820, 2], [1099, 2],
    [1100, 3], [1200, 3], [1399, 3],
    [1400, 4], [1440, 4], [2560, 4],
  ])('a page %i pixels wide shows %i cards', (width, count) => {
    expect(sideCardCount(width)).toBe(count)
  })

  it('shows one card for a width that is not a number', () => {
    expect(sideCardCount(Number.NaN)).toBe(1)
  })
})

describe('centralDayOfYear', () => {
  it('counts January 1 as 1 and December 31 as 365, or 366 in a leap year', () => {
    expect(centralDayOfYear(NOON('2026-01-01'))).toBe(1)
    expect(centralDayOfYear(NOON('2026-12-31'))).toBe(365)
    expect(centralDayOfYear(NOON('2028-12-31'))).toBe(366)
  })

  it('turns over at midnight in Louisiana, not at midnight UTC', () => {
    // Dec 12, 2026 at 11:59 PM CST is 05:59Z on Dec 13; one minute later it is Dec 13 in Louisiana.
    expect(centralDayOfYear(new Date('2026-12-13T05:59:00Z'))).toBe(346)
    expect(centralDayOfYear(new Date('2026-12-13T06:00:00Z'))).toBe(347)
    // 1 AM UTC on Dec 13 is still the evening of Dec 12 in Louisiana.
    expect(centralDayOfYear(new Date('2026-12-13T01:00:00Z'))).toBe(346)
  })

  it('turns over at 5:00Z in summer, when Central time is UTC minus 5', () => {
    expect(centralDayOfYear(new Date('2026-07-01T04:59:00Z'))).toBe(181)
    expect(centralDayOfYear(new Date('2026-07-01T05:00:00Z'))).toBe(182)
  })

  it('is the same all through a Central day', () => {
    const days = ['2026-12-12T06:00:00Z', '2026-12-12T12:00:00Z', '2026-12-13T05:59:59Z'].map((t) => centralDayOfYear(new Date(t)))
    expect(new Set(days).size).toBe(1)
  })
})

describe('rotatingCard', () => {
  const both = { scholastic: true, champion: true }

  it('the pool is the scholastic card and the champion card, and the newsletter and results are not in it', () => {
    expect(ROTATING_POOL).toEqual(['scholastic', 'champion'])
  })

  it('alternates by the day of the year with both available', () => {
    // Dec 11, 2026 is day 345 (odd): index 1, the champion. Dec 12 is 346: the scholastic card.
    expect(rotatingCard(NOON('2026-12-11'), both)).toBe('champion')
    expect(rotatingCard(NOON('2026-12-12'), both)).toBe('scholastic')
    expect(rotatingCard(NOON('2026-12-13'), both)).toBe('champion')
  })

  it('changes at midnight Central and not before', () => {
    expect(rotatingCard(new Date('2026-12-12T05:59:00Z'), both)).toBe('champion')
    expect(rotatingCard(new Date('2026-12-12T06:00:00Z'), both)).toBe('scholastic')
  })

  it('is the only card in the pool when the other has nothing to show', () => {
    for (const d of ['2026-12-11', '2026-12-12', '2026-12-13']) {
      expect(rotatingCard(NOON(d), { scholastic: true })).toBe('scholastic')
      expect(rotatingCard(NOON(d), { champion: true })).toBe('champion')
    }
  })

  it('is none when nothing is available', () => {
    expect(rotatingCard(NOON('2026-12-11'), {})).toBeNull()
    expect(rotatingCard(NOON('2026-12-11'), { scholastic: false, champion: false })).toBeNull()
  })

  it('ignores the closing flag, which is not a rotating card', () => {
    expect(rotatingCard(NOON('2026-12-11'), { closing: true })).toBeNull()
  })
})

describe('pickSideCards', () => {
  const fri = NOON('2026-12-11') // day 345
  const sat = NOON('2026-12-12') // day 346

  it('Friday at 1440: weekend, the champion, the calendar and the organizers', () => {
    expect(pickSideCards(1440, fri, { scholastic: true, champion: true })).toEqual(['weekend', 'champion', 'subscribe', 'organizers'])
  })

  it('Saturday at 1200: three cards, and the rotating card has changed', () => {
    expect(pickSideCards(1200, sat, { scholastic: true, champion: true })).toEqual(['weekend', 'scholastic', 'subscribe'])
    expect(pickSideCards(1200, fri, { scholastic: true, champion: true })).toEqual(['weekend', 'champion', 'subscribe'])
  })

  it('a busy week puts Entries close soon second and pushes the rest down', () => {
    const available = { closing: true, scholastic: true, champion: true }
    expect(pickSideCards(1440, sat, available)).toEqual(['weekend', 'closing', 'scholastic', 'subscribe'])
    expect(pickSideCards(1200, sat, available)).toEqual(['weekend', 'closing', 'scholastic'])
    expect(pickSideCards(820, sat, available)).toEqual(['weekend', 'closing'])
    expect(pickSideCards(390, sat, available)).toEqual(['weekend'])
  })

  it('on a tablet two cards show side by side, on a phone one', () => {
    expect(pickSideCards(820, fri, { scholastic: true, champion: true })).toEqual(['weekend', 'champion'])
    expect(pickSideCards(390, fri, { scholastic: true, champion: true })).toEqual(['weekend'])
  })

  it('this weekend is always first, whatever else is available', () => {
    for (const width of [390, 820, 1200, 1440]) {
      expect(pickSideCards(width, fri, { closing: true, scholastic: true, champion: true })[0]).toBe('weekend')
      expect(pickSideCards(width, fri, {})[0]).toBe('weekend')
    }
  })

  it('with nothing optional to show, the calendar and the organizers fill in', () => {
    expect(pickSideCards(1440, fri, {})).toEqual(['weekend', 'subscribe', 'organizers'])
    expect(pickSideCards(1200, fri, {})).toEqual(['weekend', 'subscribe', 'organizers'])
    expect(pickSideCards(820, fri, {})).toEqual(['weekend', 'subscribe'])
  })

  it('never repeats a card and never names the newsletter or results cards', () => {
    for (const width of [390, 700, 1100, 1400]) {
      for (const day of ['2026-12-11', '2026-12-12', '2027-03-01']) {
        const cards = pickSideCards(width, NOON(day), { closing: true, scholastic: true, champion: true })
        expect(new Set(cards).size).toBe(cards.length)
        expect(cards).not.toContain('newsletter' as never)
        expect(cards).not.toContain('results' as never)
      }
    }
  })

  it('is stable within a Central day and the same for the same moment', () => {
    const a = pickSideCards(1440, new Date('2026-12-12T06:00:00Z'), { scholastic: true, champion: true })
    const b = pickSideCards(1440, new Date('2026-12-13T05:59:59Z'), { scholastic: true, champion: true })
    expect(a).toEqual(b)
  })

  it('cuts the order at the width boundaries', () => {
    const available = { closing: true, scholastic: true, champion: true }
    expect(pickSideCards(1399, sat, available)).toHaveLength(3)
    expect(pickSideCards(1400, sat, available)).toHaveLength(4)
    expect(pickSideCards(1099, sat, available)).toHaveLength(2)
    expect(pickSideCards(1100, sat, available)).toHaveLength(3)
    expect(pickSideCards(600, sat, available)).toHaveLength(1)
    expect(pickSideCards(601, sat, available)).toHaveLength(2)
  })
})
