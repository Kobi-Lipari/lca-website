// The household rule (WS12): the cheapest valid combination of memberships,
// priced from the one list in domain/membership/tiers.ts. Pure logic; no
// payment service is touched.
import { describe, expect, it } from 'vitest'
import { MEMBERSHIP_TIER_PRICES as P } from '@domain/membership/tiers'
import { FAMILY_MEMBERSHIP_CHILDREN } from '@domain/households/family'
import {
  FAMILY_COVERED_CHILDREN,
  MAX_HOUSEHOLD_CHILDREN,
  isValidChildCount,
  optimizeHousehold,
} from '@domain/membership/household'

const withKids = (children: number, senior = false) => optimizeHousehold({ who: 'adult_and_children', children, senior })

describe('household optimizer prices', () => {
  it('uses the tier price list', () => {
    expect(P).toEqual({ adult: 15, scholastic: 5, family: 25, senior: 10 })
    expect(FAMILY_COVERED_CHILDREN).toBe(FAMILY_MEMBERSHIP_CHILDREN)
  })

  it('prices a lone adult at Adult, or Senior at 65', () => {
    const adult = optimizeHousehold({ who: 'adult', children: 0, senior: false })!
    expect(adult.recommended.total).toBe(15)
    expect(adult.options).toHaveLength(1)
    const senior = optimizeHousehold({ who: 'adult', children: 0, senior: true })!
    expect(senior.recommended.total).toBe(10)
    expect(senior.recommended.lines).toEqual([{ tier: 'senior', count: 1, amount: 10 }])
  })

  it('ignores a child count given with "just me"', () => {
    expect(optimizeHousehold({ who: 'adult', children: 4, senior: false })!.recommended.total).toBe(15)
  })

  // Adult and children, not senior: separate = 15 + 5n; Family = 25 + 5 * max(0, n - 3). A tie goes to Family.
  it.each([
    [1, 20, 'separate'],
    [2, 25, 'family'],
    [3, 25, 'family'],
    [4, 30, 'family'],
    [5, 35, 'family'],
  ])('adult with %i children costs %i, plan %s', (n, total, kind) => {
    const r = withKids(n)!
    expect(r.recommended.total).toBe(total)
    expect(r.recommended.kind).toBe(kind)
  })

  it('goes to Family on a tie (2 children), as one membership for everyone', () => {
    const r = withKids(2)!
    expect(r.options.map((o) => o.total)).toEqual([25, 25])
    expect(r.recommended.kind).toBe('family')
    expect(r.savings).toBe(0)
    expect(r.explanation).toBe('Family is $25; Adult + 2 Scholastic is $25. It is a tie, so we suggest Family: one membership covers everyone.')
  })

  it('shows Family saving $5 with 3 children', () => {
    const r = withKids(3)!
    expect(r.savings).toBe(5)
    expect(r.explanation).toBe('Family is $25; Adult + 3 Scholastic is $30. Family saves $5 with 3 children.')
  })

  it('says Family does not save with 1 child', () => {
    expect(withKids(1)!.explanation).toBe('Adult + Scholastic is $20; Family is $25. Family does not save money with 1 child.')
  })

  it('for 4 or more children says Family covers 3 and each extra child is a $5 Scholastic membership', () => {
    for (const n of [4, 5, 9]) {
      for (const senior of [false, true]) {
        const r = withKids(n, senior)!
        expect(r.recommended.kind).toBe('family')
        expect(r.explanation).toBe('Family is $25 and covers you and up to 3 children; each extra child is a $5 Scholastic membership.')
        expect(r.recommended.lines).toEqual([
          { tier: 'family', count: 1, amount: 25 },
          { tier: 'scholastic', count: n - 3, amount: 5 * (n - 3) },
        ])
      }
    }
  })

  // Senior: separate = 10 + 5n, Family = 25 + 5 * max(0, n - 3): Family from 3 children on (a tie), never dearer.
  it.each([
    [1, 15, 'separate'],
    [2, 20, 'separate'],
    [3, 25, 'family'],
    [4, 30, 'family'],
    [5, 35, 'family'],
  ])('senior with %i children costs %i, plan %s', (n, total, kind) => {
    const r = withKids(n, true)!
    expect(r.recommended.total).toBe(total)
    expect(r.recommended.kind).toBe(kind)
    for (const o of r.options) expect(o.total).toBeGreaterThanOrEqual(total)
  })

  it('prices children only at Scholastic each, with no Family option', () => {
    for (let n = 1; n <= 5; n++) {
      const r = optimizeHousehold({ who: 'children_only', children: n, senior: true })!
      expect(r.recommended.total).toBe(5 * n)
      expect(r.recommended.kind).toBe('children_only')
      expect(r.options).toHaveLength(1)
    }
  })

  it('the recommended plan is never dearer than any other valid plan, 0 to 12 children', () => {
    for (const senior of [false, true]) {
      for (let n = 1; n <= MAX_HOUSEHOLD_CHILDREN; n++) {
        const r = withKids(n, senior)!
        for (const o of r.options) expect(r.recommended.total).toBeLessThanOrEqual(o.total)
        expect(r.options[0]).toBe(r.recommended)
        // Each line's amount is its count times its price.
        for (const o of r.options) for (const l of o.lines) expect(l.amount).toBe(l.count * P[l.tier])
        for (const o of r.options) expect(o.total).toBe(o.lines.reduce((s, l) => s + l.amount, 0))
      }
    }
  })

  it('refuses answers that do not describe a household', () => {
    expect(optimizeHousehold({ who: 'adult_and_children', children: 0, senior: false })).toBeNull()
    expect(optimizeHousehold({ who: 'children_only', children: 0, senior: false })).toBeNull()
    expect(optimizeHousehold({ who: 'adult_and_children', children: -1, senior: false })).toBeNull()
    expect(optimizeHousehold({ who: 'adult_and_children', children: 1.5, senior: false })).toBeNull()
    expect(optimizeHousehold({ who: 'adult_and_children', children: MAX_HOUSEHOLD_CHILDREN + 1, senior: false })).toBeNull()
    expect(optimizeHousehold({ who: 'adult_and_children', children: Number.NaN, senior: false })).toBeNull()
    expect(optimizeHousehold({ who: 'nobody' as never, children: 1, senior: false })).toBeNull()
  })

  it('validates child counts', () => {
    expect(isValidChildCount(0)).toBe(true)
    expect(isValidChildCount(MAX_HOUSEHOLD_CHILDREN)).toBe(true)
    expect(isValidChildCount('2')).toBe(false)
    expect(isValidChildCount(null)).toBe(false)
  })
})
