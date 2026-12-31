// The History page's computed dates are worked out from the champion rows.
import { describe, expect, it } from 'vitest'
import { historyItems, unbrokenRun, type HistoryRow } from '@/areas/governance/aboutHistory'

const state = (years: number[]): HistoryRow[] => years.map((year) => ({ year, kind: 'state' as const }))
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

describe('unbrokenRun', () => {
  it('counts back from the latest year while every year is present', () => {
    expect(unbrokenRun(new Set([1915, 1923, ...range(1946, 2026)]))).toEqual({ from: 1946, to: 2026, count: 81 })
  })
  it('is null with no years', () => {
    expect(unbrokenRun(new Set())).toBeNull()
  })
})

describe('historyItems', () => {
  const rows: HistoryRow[] = [
    ...state([1915, 1923, 1930, ...range(1946, 2026)]),
    { year: 2009, kind: 'scholastic' },
    { year: 2021, kind: 'scholastic' },
  ]
  it('gives the four dated items, in order, with the figures computed', () => {
    expect(historyItems(rows)).toEqual([
      { year: 1915, text: 'The first state champion on file is from 1915.' },
      { year: 1946, text: 'From here on every year has a champion on file, 81 years in a row.' },
      { year: 2009, text: 'Young players join the honor roll: scholastic champions are kept from this year.' },
      { year: 2026, text: 'And the honor roll is still growing: the 2026 state champion is the newest.' },
    ])
  })
  it('says the story starts in the founding year only when a champion on file is from that year', () => {
    expect(historyItems(state([1909, 2026]))[0]).toEqual({ year: 1909, text: 'Our story starts in 1909, the year of the first state champion on file.' })
  })
  it('follows the rows: a newer year moves the last item and the count', () => {
    const items = historyItems([...rows, ...state([2027])])
    expect(items.at(-1)).toEqual({ year: 2027, text: 'And the honor roll is still growing: the 2027 state champion is the newest.' })
    expect(items.find((i) => i.year === 1946)?.text).toContain('82 years in a row')
  })
  it('leaves out an item the rows cannot show, and says nothing negative', () => {
    expect(historyItems(state([2026]))).toEqual([{ year: 2026, text: 'The first state champion on file is from 2026.' }])
    expect(historyItems(null)).toEqual([])
    expect(historyItems([{ year: 2009, kind: 'scholastic' }])).toEqual([])
    const all = historyItems(rows).map((i) => i.text).join(' ')
    expect(all).not.toMatch(/\bno\b|not every|missing|gap|unrecorded|1918/i)
  })
})
