// src/areas/membership/components/tierCopy.ts
//
// The four tier cards' words. Prices come from domain/membership/tiers.ts,
// the list checkout charges from, so the page and the checkout cannot differ.
import { FAMILY_MEMBERSHIP_CHILDREN as FAMILY_COVERED_CHILDREN } from '@domain/households/family'
import { MEMBERSHIP_TIER_PRICES, type MembershipTier } from '@domain/membership/tiers'

export interface TierCardCopy {
  id: MembershipTier
  name: string
  price: number
  who: string
  tag?: string
}

const P = MEMBERSHIP_TIER_PRICES

// The home page's order on the whole site: Adult, Scholastic, Senior, Family.
export const TIER_CARDS: readonly TierCardCopy[] = [
  { id: 'adult', name: 'Adult', price: P.adult, who: '18 and up' },
  { id: 'scholastic', name: 'Scholastic', price: P.scholastic, who: 'Kindergarten through grade 12' },
  { id: 'senior', name: 'Senior', price: P.senior, who: '65 and up' },
  {
    id: 'family',
    name: 'Family',
    price: P.family,
    who: `You and up to ${FAMILY_COVERED_CHILDREN} children`,
    tag: `Best value with ${FAMILY_COVERED_CHILDREN} children`,
  },
]
