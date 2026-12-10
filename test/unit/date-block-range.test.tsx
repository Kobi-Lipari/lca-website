// @vitest-environment jsdom
//
// DateBlock with an end date (WS03): an event of more than one day is one
// tile with both weekdays and both days, the words of both dates from
// formatDate, and a <time> for each date. An end that is not after the start,
// or cannot be read, leaves the one-date tile.
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DateBlock } from '@/components/DateBlock'

afterEach(cleanup)

function tile(start: string, end: string | null | undefined, year = false) {
  cleanup()
  const { container } = render(<DateBlock value={start} endValue={end} year={year} />)
  const root = container.firstElementChild as HTMLElement | null
  return {
    root,
    times: [...container.querySelectorAll('time')],
    heard: container.querySelector('.sr-only')?.textContent ?? null,
    seen: [...container.querySelectorAll('[aria-hidden="true"]')].map((s) => s.textContent ?? ''),
  }
}

describe('DateBlock with an end date', () => {
  it('draws one tile with both weekdays and both days for a weekend', () => {
    const t = tile('2026-10-24', '2026-10-25')
    expect(t.root?.getAttribute('data-slot')).toBe('date-block')
    // The dash between the two parts is drawn by CSS, so the text holds the parts side by side.
    expect(t.seen).toEqual(['SatSun', '2425', 'Oct'])
  })

  it('says both dates, with their weekdays, once, each in a <time> of its own', () => {
    const t = tile('2026-10-24', '2026-10-25')
    expect(t.heard).toBe('Sat, Oct 24 to Sun, Oct 25')
    expect(t.times.map((x) => x.getAttribute('datetime'))).toEqual(['2026-10-24', '2026-10-25'])
    expect(t.times.map((x) => x.textContent)).toEqual(['Sat, Oct 24', 'Sun, Oct 25'])
  })

  it('names both months when the event crosses a month', () => {
    const t = tile('2026-10-31', '2026-11-01')
    expect(t.seen).toEqual(['SatSun', '311', 'OctNov'])
    expect(t.heard).toBe('Sat, Oct 31 to Sun, Nov 1')
  })

  it('puts the year under the tile when asked, and in the words of the end date', () => {
    const t = tile('2026-12-31', '2027-01-02', true)
    expect(t.heard).toBe('Thu, Dec 31, 2026 to Sat, Jan 2, 2027')
    expect(t.seen.at(-1)).toBe('2027')
  })

  it.each([
    ['the same day', '2026-10-24'],
    ['a day before the start', '2026-10-23'],
    ['text that is not a date', 'soon'],
    ['an empty string', ''],
    ['null', null],
    ['nothing', undefined],
  ])('keeps the one-date tile when the end is %s', (_what, end) => {
    const t = tile('2026-10-24', end)
    expect(t.root?.tagName).toBe('TIME')
    expect(t.times).toHaveLength(1)
    expect(t.heard).toBe('Sat, Oct 24')
    expect(t.seen).toEqual(['Sat', '24', 'Oct'])
  })

  it('leaves the one-date tile as it was when no end is passed', () => {
    cleanup()
    const { container } = render(<DateBlock value="2026-10-24" />)
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-24')
    expect(container.querySelector('[data-range]')).toBeNull()
  })
})
