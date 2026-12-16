// domain/membership/household.ts
//
// The household rule: which memberships cost a household the least.
//
// A household is described by the two questions the membership page asks:
// who is joining (just an adult, an adult and children, or children only)
// and whether the adult is 65 or older. Every valid combination is priced
// from the one price list in tiers.ts, and the cheapest is recommended.
//
// Valid combinations:
//   - an adult tier (Adult, or Senior when the adult is 65 or older) plus one
//     Scholastic membership for each child;
//   - one Family membership, which covers the adult and up to
//     FAMILY_COVERED_CHILDREN children, plus a Scholastic membership for each
//     child beyond those;
//   - for children only, one Scholastic membership for each child.
// A tie goes to Family (the board's decision): one membership covers everyone,
// where the other plan is several.
//
// Checkout buys one tier at a time, and Family covers the first
// FAMILY_COVERED_CHILDREN children by the order they were added. So for more
// children than that, the page offers the Family purchase only and says each
// extra child is a Scholastic membership; it never implies the extras are
// bought in the same payment (that is the household checkout, WS06).
//
// Nothing here reads a clock, a database or a payment service.

import { FAMILY_MEMBERSHIP_CHILDREN as FAMILY_COVERED_CHILDREN } from '../households/family'
import { MEMBERSHIP_TIER_PRICES } from './tiers'

export { FAMILY_COVERED_CHILDREN }

/** The most children the optimizer prices, so the answer stays a small table. */
export const MAX_HOUSEHOLD_CHILDREN = 12

export type HouseholdWho = 'adult' | 'adult_and_children' | 'children_only'

export interface HouseholdAnswers {
  who: HouseholdWho
  /** The number of children joining. Ignored for 'adult'; at least 1 for the other two. */
  children: number
  /** True when the adult is 65 or older. Ignored for 'children_only'. */
  senior: boolean
}

export interface HouseholdLine {
  tier: 'adult' | 'senior' | 'scholastic' | 'family'
  count: number
  /** Whole dollars for the line: count times the tier's price. */
  amount: number
}

export interface HouseholdPlan {
  kind: 'separate' | 'family' | 'children_only'
  lines: HouseholdLine[]
  /** Whole dollars. */
  total: number
}

export interface HouseholdResult {
  /** The cheapest valid plan. */
  recommended: HouseholdPlan
  /** Every valid plan, cheapest first, ties with Family first. */
  options: HouseholdPlan[]
  /** What the recommended plan saves against the dearest other valid plan, in dollars; 0 with one plan or a tie. */
  savings: number
  /** The sentence that shows the math. */
  explanation: string
}

const P = MEMBERSHIP_TIER_PRICES

const TIER_NAMES: Record<HouseholdLine['tier'], string> = {
  adult: 'Adult',
  senior: 'Senior',
  scholastic: 'Scholastic',
  family: 'Family',
}

function line(tier: HouseholdLine['tier'], count: number): HouseholdLine {
  return { tier, count, amount: count * MEMBERSHIP_TIER_PRICES[tier] }
}

function plan(kind: HouseholdPlan['kind'], lines: HouseholdLine[]): HouseholdPlan {
  const kept = lines.filter((l) => l.count > 0)
  return { kind, lines: kept, total: kept.reduce((sum, l) => sum + l.amount, 0) }
}

/** A whole number of children from 0 to the cap. */
export function isValidChildCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_HOUSEHOLD_CHILDREN
}

function describePlan(p: HouseholdPlan): string {
  return p.lines.map((l) => (l.count > 1 ? `${l.count} ${TIER_NAMES[l.tier]}` : TIER_NAMES[l.tier])).join(' + ')
}

function explain(children: number, best: HouseholdPlan, options: HouseholdPlan[]): string {
  if (options.length === 1) return `${describePlan(best)}: $${best.total} a year.`
  const other = options.find((o) => o !== best) as HouseholdPlan
  if (best.kind === 'family' && children > FAMILY_COVERED_CHILDREN) {
    return `Family is $${P.family} and covers you and up to ${FAMILY_COVERED_CHILDREN} children; each extra child is a $${P.scholastic} Scholastic membership.`
  }
  const compare = `${describePlan(best)} is $${best.total}; ${describePlan(other)} is $${other.total}.`
  if (best.total === other.total) return `${compare} It is a tie, so we suggest Family: one membership covers everyone.`
  if (best.kind === 'family') return `${compare} Family saves $${other.total - best.total} with ${children} children.`
  return `${compare} Family does not save money with ${children} ${children === 1 ? 'child' : 'children'}.`
}

/** The cheapest valid plans for a household, or null when the answers do not describe one. */
export function optimizeHousehold(answers: HouseholdAnswers): HouseholdResult | null {
  const { who, senior } = answers
  if (who !== 'adult' && who !== 'adult_and_children' && who !== 'children_only') return null
  const children = who === 'adult' ? 0 : answers.children
  if (!isValidChildCount(children)) return null
  if (who !== 'adult' && children < 1) return null

  const plans: HouseholdPlan[] = []
  if (who === 'children_only') {
    plans.push(plan('children_only', [line('scholastic', children)]))
  } else {
    // Family goes first, so a tie keeps it first (Array.prototype.sort is stable).
    // Family needs at least one child to cover, so a lone adult has the one plan.
    if (children >= 1) plans.push(plan('family', [line('family', 1), line('scholastic', Math.max(0, children - FAMILY_COVERED_CHILDREN))]))
    plans.push(plan('separate', [line(senior ? 'senior' : 'adult', 1), line('scholastic', children)]))
  }
  const options = [...plans].sort((a, b) => a.total - b.total)
  const recommended = options[0]
  const savings = options[options.length - 1].total - recommended.total
  return { recommended, options, savings, explanation: explain(children, recommended, options) }
}
