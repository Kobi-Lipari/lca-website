// domain/registration/householdCart.ts
//
// The cart for one household checkout: who is playing, what each entry
// costs, which LCA memberships are added in the same payment, and the totals.
// Pure: no clock, no database, no payment service. The server prices every
// entry from the database (priceEntry) and passes the amounts in; nothing the
// browser sends is ever a price.
//
// Money is integer cents everywhere in this file. `dollarsToCents` is the one
// place a dollar amount (as priceEntry and tiers.ts state it) becomes cents.
//
// Membership rule, per household (decision D12, spec WS06 step 3):
//   - a player needs a membership only when the caller says so (the caller
//     asks needsMembershipAtCheckout);
//   - a child (a player with a guardian link) is Scholastic; an adult is Adult,
//     or Senior at 65 or older;
//   - Family covers the paying guardian and up to FAMILY_COVERED_CHILDREN
//     children, so a 4th child is added with a Scholastic membership;
//   - Family is only valid when the guardian needs a membership too, and the
//     cheapest valid plan is the default; a tie goes to Family (one
//     membership instead of several);
//   - a guardian whose active Family membership still has free places covers
//     the children who need one at no charge ("family_covered").
// The shape of `planMemberships` matches the household optimizer the
// Membership workstream builds (`optimizeHousehold`), so one can replace the
// other.

import { MEMBERSHIP_TIER_PRICES, type MembershipTier } from '../membership/tiers'
import { FAMILY_MEMBERSHIP_CHILDREN } from '../households/family'

/** One order holds up to this many players. */
export const MAX_ORDER_PLAYERS = 9

/** Whole dollars (or dollars and cents) to integer cents. */
export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100)
}

/** A tier's price in integer cents. */
export function tierCents(tier: MembershipTier): number {
  return MEMBERSHIP_TIER_PRICES[tier] * 100
}

/** An entry's price as the server worked it out, in cents. */
export interface EntryPriceCents {
  /** The section's fee before any early or late line. */
  baseCents: number
  /** Early discount (negative) and late fee (positive) lines. */
  adjustments: { label: string; amountCents: number }[]
}

/** The entry's price: base plus adjustments, never below zero. */
export function entryTotalCents(price: EntryPriceCents): number {
  return Math.max(0, price.baseCents + price.adjustments.reduce((s, a) => s + a.amountCents, 0))
}

/** Convert the dollar-based `Price` that priceEntry answers. */
export function entryPriceFromDollars(price: { base: number; lines: { label: string; amount: number }[] }): EntryPriceCents {
  return {
    baseCents: dollarsToCents(price.base),
    adjustments: price.lines.map((l) => ({ label: l.label, amountCents: dollarsToCents(l.amount) })),
  }
}

export interface CartEntry {
  /** The section or side event. */
  sectionId: string
  label: string
  price: EntryPriceCents
}

export interface CartPlayer {
  /** A member id (a guardian, a child), or a client key for someone not saved yet. */
  id: string
  name: string
  /** 'guardian' is the payer; 'child' has a guardian link; 'adult' is anyone else. */
  role: 'guardian' | 'child' | 'adult'
  /** True when the adult is 65 or older. Ignored for a child. */
  senior?: boolean
  /** True when the paying adult says they are a student under 18, with no children of their own (Scholastic). */
  student?: boolean
  /** The caller's answer from needsMembershipAtCheckout. */
  needsMembership: boolean
  entries: CartEntry[]
}

export interface CartInput {
  players: CartPlayer[]
  /**
   * How many more children the guardian's active Family membership still
   * covers (0 when they hold none). Children who need a membership fill these
   * places first, in the order the players are listed.
   */
  familyPlacesFree?: number
  /** Overrides the cheapest plan when both are valid. */
  prefer?: 'family' | 'separate'
}

export type CartLineKind = 'entry' | 'adjustment' | 'membership' | 'family_covered'

export interface CartLine {
  kind: CartLineKind
  /** The player the line is for; null for a Family membership that covers several. */
  playerId: string | null
  label: string
  /** Negative for an early discount. */
  amountCents: number
}

export interface MembershipPurchase {
  tier: MembershipTier
  /** The players it is for. A Family membership lists the guardian and the children it covers. */
  playerIds: string[]
  amountCents: number
}

export interface CartPlan {
  kind: 'none' | 'separate' | 'family' | 'children_only'
  purchases: MembershipPurchase[]
  totalCents: number
}

export interface CartResult {
  ok: true
  lines: CartLine[]
  plan: CartPlan
  /** Every valid membership plan, cheapest first. */
  planOptions: CartPlan[]
  /** The players a Family membership already held covers, at no charge. */
  coveredIds: string[]
  entriesCents: number
  membershipsCents: number
  totalCents: number
  /** Per player: entries plus the player's own membership line (a Family membership is not split). */
  perPlayerCents: Record<string, number>
}

export type CartRefusal =
  | { ok: false; code: 'no_players'; message: string }
  | { ok: false; code: 'too_many_players'; message: string }
  | { ok: false; code: 'duplicate_player'; message: string }
  | { ok: false; code: 'duplicate_entry'; message: string }
  | { ok: false; code: 'nothing_to_buy'; message: string }
  | { ok: false; code: 'bad_price'; message: string }
  | { ok: false; code: 'two_guardians'; message: string }

export const TOO_MANY_PLAYERS_WORDS =
  'One order holds up to 9 players. Pay for these 9, then start a second order for the rest.'

function adultTier(p: CartPlayer): MembershipTier {
  if (p.student) return 'scholastic'
  return p.senior ? 'senior' : 'adult'
}

function planOf(kind: CartPlan['kind'], purchases: MembershipPurchase[]): CartPlan {
  const kept = purchases.filter((x) => x.playerIds.length > 0)
  return { kind, purchases: kept, totalCents: kept.reduce((s, x) => s + x.amountCents, 0) }
}

function purchase(tier: MembershipTier, playerIds: string[]): MembershipPurchase {
  const each = tierCents(tier)
  return { tier, playerIds, amountCents: tier === 'family' ? each : each * playerIds.length }
}

/**
 * The valid membership plans for the players who need one, cheapest first,
 * ties in the order family before separate. `coveredIds` are children a held
 * Family membership covers for free; they are left out of every plan.
 */
export function planMemberships(
  players: CartPlayer[],
  familyPlacesFree = 0,
): { options: CartPlan[]; coveredIds: string[] } {
  const needing = players.filter((p) => p.needsMembership)
  const guardian = needing.find((p) => p.role === 'guardian')
  const otherAdults = needing.filter((p) => p.role === 'adult')
  const kids = needing.filter((p) => p.role === 'child')

  let places = Math.max(0, Math.floor(familyPlacesFree))
  const coveredIds: string[] = []
  const payingKids: CartPlayer[] = []
  for (const k of kids) {
    if (places > 0) {
      places -= 1
      coveredIds.push(k.id)
    } else payingKids.push(k)
  }

  const adultParts: MembershipPurchase[] = []
  for (const a of otherAdults) adultParts.push(purchase(adultTier(a), [a.id]))

  const kidIds = payingKids.map((k) => k.id)
  const separate: MembershipPurchase[] = [...adultParts]
  if (guardian) separate.push(purchase(adultTier(guardian), [guardian.id]))
  if (kidIds.length) separate.push(purchase('scholastic', kidIds))

  const options: CartPlan[] = []
  if (separate.length === 0) return { options: [planOf('none', [])], coveredIds }

  // Family only with the paying guardian and at least one child to cover.
  if (guardian && kidIds.length >= 1) {
    const covered = kidIds.slice(0, FAMILY_MEMBERSHIP_CHILDREN)
    const rest = kidIds.slice(FAMILY_MEMBERSHIP_CHILDREN)
    options.push(
      planOf('family', [
        ...adultParts,
        purchase('family', [guardian.id, ...covered]),
        purchase('scholastic', rest),
      ]),
    )
  }
  options.push(planOf(guardian || otherAdults.length ? 'separate' : 'children_only', separate))

  // Stable sort: a tie keeps Family first.
  options.sort((a, b) => a.totalCents - b.totalCents)
  return { options, coveredIds }
}

/**
 * Price a whole household order. Returns the lines, the chosen membership
 * plan and every total in integer cents, or the first refusal.
 */
export function buildHouseholdCart(input: CartInput): CartResult | CartRefusal {
  const { players } = input
  if (players.length === 0) return { ok: false, code: 'no_players', message: 'Choose who is playing.' }
  if (players.length > MAX_ORDER_PLAYERS) {
    return { ok: false, code: 'too_many_players', message: TOO_MANY_PLAYERS_WORDS }
  }
  const ids = new Set<string>()
  for (const p of players) {
    if (ids.has(p.id)) return { ok: false, code: 'duplicate_player', message: `${p.name} is listed twice.` }
    ids.add(p.id)
  }
  if (players.filter((p) => p.role === 'guardian').length > 1) {
    return { ok: false, code: 'two_guardians', message: 'An order has one paying guardian.' }
  }
  for (const p of players) {
    const seen = new Set<string>()
    for (const e of p.entries) {
      if (seen.has(e.sectionId)) {
        return { ok: false, code: 'duplicate_entry', message: `${p.name} is already entered in ${e.label}.` }
      }
      seen.add(e.sectionId)
      if (!Number.isInteger(e.price.baseCents) || e.price.baseCents < 0 ||
          e.price.adjustments.some((a) => !Number.isInteger(a.amountCents))) {
        return { ok: false, code: 'bad_price', message: 'A price is not a whole number of cents.' }
      }
    }
  }

  const { options, coveredIds } = planMemberships(players, input.familyPlacesFree ?? 0)
  const chosen =
    (input.prefer && options.find((o) => o.kind === input.prefer)) || options[0]

  const lines: CartLine[] = []
  const perPlayerCents: Record<string, number> = {}
  for (const p of players) perPlayerCents[p.id] = 0
  let entriesCents = 0
  for (const p of players) {
    for (const e of p.entries) {
      const total = entryTotalCents(e.price)
      lines.push({ kind: 'entry', playerId: p.id, label: `${p.name}: ${e.label}`, amountCents: e.price.baseCents })
      for (const a of e.price.adjustments) {
        lines.push({ kind: 'adjustment', playerId: p.id, label: a.label, amountCents: a.amountCents })
      }
      // Discounts never take an entry below zero; the floor is its own line so the lines add up to the total.
      const raw = e.price.baseCents + e.price.adjustments.reduce((n, x) => n + x.amountCents, 0)
      if (raw < 0) lines.push({ kind: 'adjustment', playerId: p.id, label: 'Entry is free', amountCents: -raw })
      entriesCents += total
      perPlayerCents[p.id] += total
    }
  }
  for (const id of coveredIds) {
    const p = players.find((x) => x.id === id)!
    lines.push({ kind: 'family_covered', playerId: id, label: `${p.name}: covered by your Family membership`, amountCents: 0 })
  }
  for (const m of chosen.purchases) {
    const names = m.playerIds.map((id) => players.find((x) => x.id === id)!.name)
    const label =
      m.tier === 'family'
        ? `LCA Family Membership (1 year): ${names.join(', ')}`
        : m.playerIds.length === 1
          ? `${names[0]}: LCA ${m.tier[0].toUpperCase()}${m.tier.slice(1)} Membership (1 year)`
          : `LCA ${m.tier[0].toUpperCase()}${m.tier.slice(1)} Membership (1 year) x ${m.playerIds.length}: ${names.join(', ')}`
    if (m.tier === 'family' || m.playerIds.length === 1) {
      lines.push({ kind: 'membership', playerId: m.tier === 'family' ? null : m.playerIds[0], label, amountCents: m.amountCents })
      perPlayerCents[m.playerIds[0]] += m.amountCents
    } else {
      for (const id of m.playerIds) {
        const p = players.find((x) => x.id === id)!
        const c = tierCents(m.tier)
        lines.push({ kind: 'membership', playerId: id, label: `${p.name}: LCA ${m.tier[0].toUpperCase()}${m.tier.slice(1)} Membership (1 year)`, amountCents: c })
        perPlayerCents[id] += c
      }
    }
  }
  const membershipsCents = chosen.totalCents
  const totalCents = entriesCents + membershipsCents
  if (chosen.purchases.length === 0 && players.every((p) => p.entries.length === 0)) {
    return { ok: false, code: 'nothing_to_buy', message: 'Nothing is selected to pay for.' }
  }
  return { ok: true, lines, plan: chosen, planOptions: options, coveredIds, entriesCents, membershipsCents, totalCents, perPlayerCents }
}

/** Whether `buildHouseholdCart` refused. */
export function isRefusal(r: CartResult | CartRefusal): r is CartRefusal {
  return !r.ok
}

/** The receipt's data: a line per item and one total, ready for the email and My LCA. */
export interface ReceiptData {
  lines: { label: string; amountCents: number }[]
  totalCents: number
  playerCount: number
}

export function receiptDataOf(cart: CartResult, playerCount: number): ReceiptData {
  const lines = cart.lines.filter((l) => l.kind !== 'family_covered').map((l) => ({ label: l.label, amountCents: l.amountCents }))
  return { lines, totalCents: cart.totalCents, playerCount }
}

/** "$87.00" from integer cents. */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}
