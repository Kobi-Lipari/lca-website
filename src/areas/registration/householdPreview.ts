// src/areas/registration/householdPreview.ts
//
// What the household checkout shows before anyone pays: the same cart the server builds
// (domain/registration/householdCart.ts), from the event's prices as the page loaded them. It is a preview: the
// server prices every entry again from the database when the order is made and charges that, never this.
import { FAMILY_MEMBERSHIP_CHILDREN } from '@domain/households/family'
import { needsMembershipAtCheckout } from '@domain/membership/requirement'
import {
  buildHouseholdCart, entryPriceFromDollars, type CartPlayer, type CartRefusal, type CartResult,
} from '@domain/registration/householdCart'
import { priceShownSection, type PriceTournament } from '@/lib/pricing'
import type { TierFees } from '@domain/events/sections'

/** Someone who may be entered: the payer, or a child on the payer's account. */
export interface PreviewMember {
  id: string
  name: string
  isPayer: boolean
  membershipStatus: string | null
  membershipExpiry: string | null
  membershipType: string | null
  /** Children are covered in the order they were added. */
  createdAt: string
}

export interface PreviewTournament extends PriceTournament {
  date: string
  club_id: string | null
  requires_lca_membership?: number | boolean | null
  sections: Array<{ name: string; fees: TierFees }>
}

export interface PreviewChoice {
  selected: boolean
  section: string
  /** The grade boxes ticked for the section (src/areas/events/gradeConfirm.ts); left out, none is. */
  ticks?: { section: boolean; prizes: string[] }
  /** The rounds asked to sit out; left out, none. */
  byes?: number[]
}

/** The payer's own word that they are 65 or older, as /membership asks it; LCA stores no age. */
export interface PreviewOptions {
  senior?: boolean
  student?: boolean
  prefer?: 'family' | 'separate'
  forceAll?: boolean
}

export function previewHousehold(
  tournament: PreviewTournament,
  members: readonly PreviewMember[],
  choices: Readonly<Record<string, PreviewChoice | undefined>>,
  nowMs: number,
  options: PreviewOptions = {},
): CartResult | CartRefusal {
  const ordered = [...members].sort((a, b) => {
    if (a.isPayer !== b.isPayer) return a.isPayer ? -1 : 1
    return a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt < b.createdAt ? -1 : 1
  })
  const players: CartPlayer[] = []
  for (const m of ordered) {
    const choice = choices[m.id]
    if (!choice?.selected) continue
    const section = tournament.sections.find((s) => s.name === choice.section)
    const price = priceShownSection(section, tournament, nowMs)
    players.push({
      id: m.id,
      name: m.name,
      role: m.isPayer ? 'guardian' : 'child',
      senior: m.isPayer && options.senior === true,
      student: m.isPayer && options.student === true,
      needsMembership: needsMembershipAtCheckout(
        { membership_status: m.membershipStatus, membership_expiry: m.membershipExpiry },
        { club_id: tournament.club_id, requires_lca_membership: tournament.requires_lca_membership, date: tournament.date },
        { forceAll: options.forceAll },
      ),
      entries: [{ sectionId: choice.section, label: choice.section, price: entryPriceFromDollars(price) }],
    })
  }
  const payer = members.find((m) => m.isPayer)
  const held = payer?.membershipType === 'family' && payer.membershipStatus === 'active'
    && (!payer.membershipExpiry || payer.membershipExpiry.slice(0, 10) >= tournament.date.slice(0, 10))
  const covered = members.filter((m) => !m.isPayer && m.membershipType === 'family' && m.membershipStatus === 'active').length
  const familyPlacesFree = held ? Math.max(0, FAMILY_MEMBERSHIP_CHILDREN - covered) : 0
  return buildHouseholdCart({ players, familyPlacesFree, prefer: options.prefer })
}

/** What Family saves against the separate memberships, in cents; 0 when the plan is not Family or saves nothing. */
export function familySavingsCents(cart: CartResult): number {
  if (cart.plan.kind !== 'family') return 0
  const other = cart.planOptions.find((o) => o.kind !== 'family')
  return other ? Math.max(0, other.totalCents - cart.plan.totalCents) : 0
}
