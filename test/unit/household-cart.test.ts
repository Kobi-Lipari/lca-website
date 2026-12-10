import { describe, expect, it } from 'vitest'
import {
  buildHouseholdCart, dollarsToCents, entryPriceFromDollars, entryTotalCents, formatCents, isRefusal,
  planMemberships, receiptDataOf, tierCents, MAX_ORDER_PLAYERS, type CartPlayer, type CartResult,
} from '../../domain/registration/householdCart'
import { priceEntry } from '../../domain/registration/pricing'
import { MEMBERSHIP_TIER_PRICES } from '../../domain/membership/tiers'

const entry = (sectionId = 's1', baseCents = 4000, adjustments: { label: string; amountCents: number }[] = []) =>
  ({ sectionId, label: sectionId, price: { baseCents, adjustments } })
const player = (id: string, role: CartPlayer['role'], over: Partial<CartPlayer> = {}): CartPlayer =>
  ({ id, name: id, role, needsMembership: false, entries: [entry()], ...over })
const ok = (r: ReturnType<typeof buildHouseholdCart>): CartResult => {
  if (isRefusal(r)) throw new Error(r.message)
  return r
}

describe('money helpers', () => {
  it('converts dollars to integer cents without float drift', () => {
    expect(dollarsToCents(0.1 + 0.2)).toBe(30)
    expect(dollarsToCents(19.99)).toBe(1999)
    expect(dollarsToCents(15)).toBe(1500)
    expect(tierCents('family')).toBe(2500)
  })
  it('formats cents', () => {
    expect(formatCents(8700)).toBe('$87.00')
    expect(formatCents(5)).toBe('$0.05')
    expect(formatCents(0)).toBe('$0.00')
  })
  it('never lets an entry go below zero', () => {
    expect(entryTotalCents({ baseCents: 1000, adjustments: [{ label: 'x', amountCents: -2500 }] })).toBe(0)
  })
  it('takes the dollar price priceEntry answers, early and late', () => {
    const t = { entry_fee: 40, early_deadline: '2099-01-01T00:00', early_discount: 5, late_after: null, late_fee: null }
    const p = entryPriceFromDollars(priceEntry({}, t, 0))
    expect(p.baseCents).toBe(4000)
    expect(entryTotalCents(p)).toBe(3500)
    const late = { entry_fee: 40, late_after: '2000-01-01T00:00', late_fee: 10.5 }
    expect(entryTotalCents(entryPriceFromDollars(priceEntry({}, late, Date.now())))).toBe(5050)
  })
})

describe('the cart', () => {
  it('prices a household of entries only', () => {
    const r = ok(buildHouseholdCart({ players: [player('g', 'guardian'), player('c1', 'child', { entries: [entry('s2', 2500)] })] }))
    expect(r.totalCents).toBe(6500)
    expect(r.entriesCents).toBe(6500)
    expect(r.membershipsCents).toBe(0)
    expect(r.perPlayerCents).toEqual({ g: 4000, c1: 2500 })
  })
  it('lines add up to the total, with an early discount', () => {
    const r = ok(buildHouseholdCart({ players: [player('g', 'guardian', { entries: [entry('s1', 4000, [{ label: 'Early entry discount', amountCents: -500 }])] })] }))
    expect(r.lines.reduce((s, l) => s + l.amountCents, 0)).toBe(r.totalCents)
    expect(r.totalCents).toBe(3500)
  })
  it('adds Family for a guardian and three children when cheaper', () => {
    const r = ok(buildHouseholdCart({ players: [
      player('g', 'guardian', { needsMembership: true }),
      player('a', 'child', { needsMembership: true }),
      player('b', 'child', { needsMembership: true }),
      player('c', 'child', { needsMembership: true }),
    ] }))
    expect(r.plan.kind).toBe('family') // 25 < 15 + 15
    expect(r.membershipsCents).toBe(2500)
  })
  it('gives a tie to Family (adult and two children is 15 + 10 = 25)', () => {
    const tie = ok(buildHouseholdCart({ players: [player('g', 'guardian', { needsMembership: true }), player('a', 'child', { needsMembership: true }), player('b', 'child', { needsMembership: true })] }))
    expect(tie.plan.kind).toBe('family')
    expect(tie.planOptions).toHaveLength(2)
  })
  it('keeps separate memberships for one child, and Family on a senior tie', () => {
    const one = ok(buildHouseholdCart({ players: [player('g', 'guardian', { needsMembership: true }), player('a', 'child', { needsMembership: true })] }))
    expect(one.plan.kind).toBe('separate') // 15 + 5 = 20 < 25
    const senior = ok(buildHouseholdCart({ players: [
      player('g', 'guardian', { needsMembership: true, senior: true }),
      player('a', 'child', { needsMembership: true }),
      player('b', 'child', { needsMembership: true }),
      player('c', 'child', { needsMembership: true }),
    ] }))
    expect(senior.membershipsCents).toBe(2500) // senior 10 + 15 = 25, family 25: tie -> family
    expect(senior.plan.kind).toBe('family')
  })
  it('puts a 4th child on Scholastic beside Family', () => {
    const kids = ['a', 'b', 'c', 'd'].map((id) => player(id, 'child', { needsMembership: true }))
    const r = ok(buildHouseholdCart({ players: [player('g', 'guardian', { needsMembership: true }), ...kids] }))
    expect(r.plan.kind).toBe('family')
    expect(r.membershipsCents).toBe(3000)
    expect(r.plan.purchases.map((p) => [p.tier, p.playerIds.length])).toEqual([['family', 4], ['scholastic', 1]])
  })
  it('lets the guardian choose separate when both are valid', () => {
    const kids = ['a', 'b', 'c'].map((id) => player(id, 'child', { needsMembership: true }))
    const r = ok(buildHouseholdCart({ prefer: 'separate', players: [player('g', 'guardian', { needsMembership: true }), ...kids] }))
    expect(r.plan.kind).toBe('separate')
    expect(r.membershipsCents).toBe(3000)
  })
  it('never offers Family when the guardian needs no membership', () => {
    const r = ok(buildHouseholdCart({ players: [player('g', 'guardian'), player('a', 'child', { needsMembership: true })] }))
    expect(r.planOptions.map((o) => o.kind)).toEqual(['children_only'])
    expect(r.membershipsCents).toBe(500)
  })
  it('covers children free from a held Family membership, then charges Scholastic', () => {
    const kids = ['a', 'b', 'c'].map((id) => player(id, 'child', { needsMembership: true }))
    const r = ok(buildHouseholdCart({ familyPlacesFree: 2, players: [player('g', 'guardian'), ...kids] }))
    expect(r.coveredIds).toEqual(['a', 'b'])
    expect(r.membershipsCents).toBe(500)
    expect(r.lines.filter((l) => l.kind === 'family_covered')).toHaveLength(2)
  })
  it('charges another adult their own tier', () => {
    const r = ok(buildHouseholdCart({ players: [player('g', 'guardian'), player('x', 'adult', { needsMembership: true, senior: true })] }))
    expect(r.membershipsCents).toBe(1000)
  })
  it('refuses bad carts', () => {
    const code = (players: CartPlayer[]) => { const r = buildHouseholdCart({ players }); return isRefusal(r) ? r.code : 'ok' }
    expect(code([])).toBe('no_players')
    expect(code(Array.from({ length: MAX_ORDER_PLAYERS + 1 }, (_, i) => player(`p${i}`, 'child')))).toBe('too_many_players')
    expect(code(Array.from({ length: MAX_ORDER_PLAYERS }, (_, i) => player(`p${i}`, 'child')))).toBe('ok')
    expect(code([player('a', 'child'), player('a', 'child')])).toBe('duplicate_player')
    expect(code([player('a', 'child', { entries: [entry('s'), entry('s')] })])).toBe('duplicate_entry')
    expect(code([player('a', 'guardian'), player('b', 'guardian')])).toBe('two_guardians')
    expect(code([player('a', 'child', { entries: [entry('s', 10.5)] })])).toBe('bad_price')
    expect(code([player('a', 'child', { entries: [] })])).toBe('nothing_to_buy')
  })
  it('builds receipt data without the covered lines', () => {
    const r = ok(buildHouseholdCart({ familyPlacesFree: 1, players: [player('g', 'guardian'), player('a', 'child', { needsMembership: true })] }))
    const d = receiptDataOf(r, 2)
    expect(d.lines.every((l) => l.label.indexOf('covered') < 0)).toBe(true)
    expect(d.totalCents).toBe(8000)
  })
})

describe('brute force against the price rules', () => {
  // An independent oracle: price every valid way to cover the people who need a membership and take the minimum.
  function oracle(g: 0 | 1, senior: boolean, adults: number, kids: number, places: number): number {
    const P = MEMBERSHIP_TIER_PRICES
    const covered = Math.min(kids, places)
    const paying = kids - covered
    const adultPart = adults * P.adult
    const separate = adultPart + (g ? (senior ? P.senior : P.adult) : 0) + paying * P.scholastic
    const options = [separate]
    if (g && paying >= 1) options.push(adultPart + P.family + Math.max(0, paying - 3) * P.scholastic)
    return Math.min(...options) * 100
  }
  it('matches the oracle for every household shape', () => {
    let checked = 0
    for (const g of [0, 1] as const) for (const senior of [false, true]) for (let adults = 0; adults <= 2; adults++)
      for (let kids = 0; kids <= 9; kids++) for (let places = 0; places <= 3; places++) {
        if (g + adults + kids === 0 || g + adults + kids > MAX_ORDER_PLAYERS) continue
        const players: CartPlayer[] = []
        if (g) players.push(player('g', 'guardian', { needsMembership: true, senior }))
        for (let i = 0; i < adults; i++) players.push(player(`x${i}`, 'adult', { needsMembership: true }))
        for (let i = 0; i < kids; i++) players.push(player(`k${i}`, 'child', { needsMembership: true }))
        const r = ok(buildHouseholdCart({ players, familyPlacesFree: places }))
        expect(r.membershipsCents, JSON.stringify({ g, senior, adults, kids, places })).toBe(oracle(g, senior, adults, kids, places))
        // every needing person is covered exactly once: by a purchase or a held Family place
        const seen = [...r.coveredIds, ...r.plan.purchases.flatMap((p) => p.playerIds)].sort()
        expect(seen).toEqual(players.map((p) => p.id).sort())
        expect(r.lines.reduce((s, l) => s + l.amountCents, 0)).toBe(r.totalCents)
        expect(r.totalCents).toBe(r.entriesCents + r.membershipsCents)
        expect(Object.values(r.perPlayerCents).reduce((s, n) => s + n, 0)).toBe(r.totalCents)
        // the recommended plan is never dearer than another valid one
        for (const o of r.planOptions) expect(r.plan.totalCents).toBeLessThanOrEqual(o.totalCents)
        checked++
      }
    expect(checked).toBeGreaterThan(300)
  })
  it('keeps every total an integer for a spread of prices and adjustments', () => {
    const bases = [0, 1, 2500, 3999, 10000]
    const adjs = [[], [-500], [-5000], [1050], [-500, 1050]]
    for (const b of bases) for (const a of adjs) {
      const e = entry('s', b, a.map((n) => ({ label: 'l', amountCents: n })))
      const r = ok(buildHouseholdCart({ players: [player('g', 'guardian', { entries: [e] })] }))
      expect(Number.isInteger(r.totalCents)).toBe(true)
      expect(r.totalCents).toBeGreaterThanOrEqual(0)
      expect(r.lines.reduce((s, l) => s + l.amountCents, 0)).toBe(r.totalCents)
    }
  })
  it('planMemberships returns none when nobody needs one', () => {
    expect(planMemberships([player('g', 'guardian')]).options[0].kind).toBe('none')
  })
})
