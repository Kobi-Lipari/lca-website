// src/areas/membership/components/householdLook.ts
//
// How the Family card stands apart from the tiers for one person, wherever
// the membership cards are drawn: it comes last, on the right from lg, on a
// blue-grey tint with a navy edge, and carries a navy "Household" label
// (HouseholdLabel). The tint is the info tint of src/index.css
// (--status-partner-tint), which follows the look into dark mode and whose
// words are measured there by scripts/darkContrast.ts. Today's look (newLook
// off) has no tint that keeps the cards' muted words at 4.5:1, so there the
// card keeps the white card and takes the navy edge and the label alone.
import { FEATURES } from '@/lib/features'

/** The Family card's ground and edge, beside each card's own classes. */
export const HOUSEHOLD_CARD = FEATURES.newLook
  ? 'border-brand-navy/30 bg-status-partner-tint'
  : 'border-brand-navy/30'

/**
 * The Family card among cards to choose from. In dark mode its tint reads as a second chosen card, so there it keeps
 * only the edge and the label, and the ring marks the chosen card alone.
 */
export const HOUSEHOLD_CHOICE = `${HOUSEHOLD_CARD} dark:bg-card`
