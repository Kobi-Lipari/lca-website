// domain/membership/priceFor.ts
//
// The two membership prices that depend on who the buyer is. Each has one
// short line saying who it is for, shown with a box to tick. The server asks
// for the tick (functions/api/membership/checkout.ts) and keeps the line and
// the tick's words with the payment. No date of birth is asked.
import type { MembershipTier } from './tiers'

export const PRICE_FOR: Partial<Record<MembershipTier, string>> = {
  scholastic: 'Only for someone under 18 and a student in kindergarten through grade 12.',
  senior: 'Only for ages 65 and up.',
}

/** The tick's own words: for oneself, and for a parent buying for a child. */
export const TICK_SELF = 'That is me.'
export const TICK_CHILD = 'That is my child.'

/** What is kept with a payment whose box was ticked. */
export const priceConfirmation = (line: string, forChild: boolean) => `${line} Ticked: ${forChild ? TICK_CHILD : TICK_SELF}`

/** The refusal for a checkout of one of these prices with no tick. */
export const tickRefusal = (line: string) => `Tick the box to go on. ${line}`
