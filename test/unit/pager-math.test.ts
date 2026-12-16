// test/unit/pager-math.test.ts
// The arithmetic of numbered pages (src/lib/pager.ts): how many pages a count fills, which numbers the links show with
// long runs shortened, the count line, and the page kept in the address as ?page=N.
import { describe, expect, it } from 'vitest'
import { clampPage, countLine, pageCount, pageItems, readPage, withPage } from '@/lib/pager'

/** The links' numbers as they read on screen. */
const shown = (current: number, count: number) => pageItems(current, count).map((i) => (i === 'gap' ? '…' : String(i))).join(' ')

describe('pageCount', () => {
  it('fills whole pages, with a last page for what is left, and one page for none', () => {
    expect(pageCount(0, 50)).toBe(1)
    expect(pageCount(1, 50)).toBe(1)
    expect(pageCount(50, 50)).toBe(1)
    expect(pageCount(51, 50)).toBe(2)
    expect(pageCount(100, 50)).toBe(2)
    expect(pageCount(1203, 50)).toBe(25)
  })

  it('takes a size of nothing or less as one page, never a division by zero', () => {
    expect(pageCount(10, 0)).toBe(1)
    expect(pageCount(10, -5)).toBe(1)
    expect(pageCount(-3, 50)).toBe(1)
  })
})

describe('clampPage', () => {
  it('keeps a page within 1 and the last', () => {
    expect(clampPage(0, 5)).toBe(1)
    expect(clampPage(-2, 5)).toBe(1)
    expect(clampPage(3, 5)).toBe(3)
    expect(clampPage(9, 5)).toBe(5)
    expect(clampPage(Number.NaN, 5)).toBe(1)
    expect(clampPage(2.7, 5)).toBe(2)
  })
})

describe('pageItems: long runs shortened', () => {
  it('shows 1 … 4 5 6 … 25 for page 5 of 25', () => {
    expect(shown(5, 25)).toBe('1 … 4 5 6 … 25')
  })

  it('shows every page when there are seven or fewer', () => {
    for (let count = 1; count <= 7; count++) {
      for (let page = 1; page <= count; page++) {
        expect(shown(page, count), `page ${page} of ${count}`).toBe(Array.from({ length: count }, (_, i) => i + 1).join(' '))
      }
    }
  })

  it('holds the same number of links near either end', () => {
    expect(shown(1, 25)).toBe('1 2 3 4 … 25')
    expect(shown(2, 25)).toBe('1 2 3 4 … 25')
    expect(shown(3, 25)).toBe('1 2 3 4 … 25')
    expect(shown(4, 25)).toBe('1 2 3 4 5 … 25')
    expect(shown(22, 25)).toBe('1 … 21 22 23 24 25')
    expect(shown(23, 25)).toBe('1 … 22 23 24 25')
    expect(shown(25, 25)).toBe('1 … 22 23 24 25')
  })

  it('shows a run of one page as its number, never a gap in its place', () => {
    // From 1 to 3 there is only 2 to skip, and from 5 to 7 only 6.
    expect(shown(4, 7)).toBe('1 2 3 4 5 6 7')
    expect(shown(4, 8)).toBe('1 2 3 4 5 … 8')
    expect(shown(5, 8)).toBe('1 … 4 5 6 7 8')
  })

  it('always holds the first, the last and the current page, once each, in order, for every page of up to 60', () => {
    for (let count = 1; count <= 60; count++) {
      for (let page = 1; page <= count; page++) {
        const items = pageItems(page, count)
        const numbers = items.filter((i): i is number => i !== 'gap')
        expect(numbers[0]).toBe(1)
        expect(numbers[numbers.length - 1]).toBe(count)
        expect(numbers).toContain(page)
        expect([...numbers].sort((a, b) => a - b)).toEqual(numbers)
        expect(new Set(numbers).size).toBe(numbers.length)
        // A gap stands for two pages or more, and never two gaps side by side.
        items.forEach((item, i) => {
          if (item !== 'gap') return
          const before = items[i - 1] as number
          const after = items[i + 1] as number
          expect(after - before, `page ${page} of ${count}`).toBeGreaterThan(2)
        })
        expect(items.length, `page ${page} of ${count}`).toBeLessThanOrEqual(7)
      }
    }
  })

  it('takes a page past either end as the end', () => {
    expect(shown(0, 25)).toBe(shown(1, 25))
    expect(shown(99, 25)).toBe(shown(25, 25))
  })
})

describe('countLine', () => {
  it('says which rows the page shows, of how many, with thousands marked', () => {
    expect(countLine(2, 50, 1203, 'members', 'member')).toBe('Showing 51 to 100 of 1,203 members')
    expect(countLine(1, 50, 1203, 'members', 'member')).toBe('Showing 1 to 50 of 1,203 members')
    expect(countLine(25, 50, 1203, 'members', 'member')).toBe('Showing 1,201 to 1,203 of 1,203 members')
  })

  it('says the singular for one row, and "No members match." for none', () => {
    expect(countLine(1, 50, 1, 'members', 'member')).toBe('Showing 1 to 1 of 1 member')
    expect(countLine(1, 50, 0, 'members', 'member')).toBe('No members match.')
  })

  it('counts a page past the last as the last', () => {
    expect(countLine(9, 50, 120, 'members')).toBe('Showing 101 to 120 of 120 members')
  })
})

describe('the page in the address', () => {
  it('reads ?page=N, and page 1 for none, nothing whole, or less than 1', () => {
    expect(readPage(new URLSearchParams('page=3'))).toBe(3)
    expect(readPage(new URLSearchParams(''))).toBe(1)
    for (const raw of ['0', '-2', '2.5', 'abc', '', '1e3', '99999999999999999999']) {
      expect(readPage(new URLSearchParams({ page: raw })), raw).toBe(1)
    }
  })

  it('writes the page with the search and filters kept, and page 1 as no page at all', () => {
    const now = new URLSearchParams('q=sample&filter=all')
    expect(withPage(now, 3).toString()).toBe('q=sample&filter=all&page=3')
    expect(withPage(new URLSearchParams('q=sample&page=4'), 1).toString()).toBe('q=sample')
    // The query it is given is not changed.
    expect(now.toString()).toBe('q=sample&filter=all')
  })
})
