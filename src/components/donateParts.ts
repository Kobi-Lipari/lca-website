// src/components/donateParts.ts
//
// What the Donate dialog's amount choices and its one line about a gift are
// made of, apart from the dialog's drawing. The limits are the checkout's own
// (functions/api/donations/checkout.ts: $1 up to $10,000, a gift over that
// goes to the board), read here from domain/membership/give.ts, which a test
// holds equal to the server. Whole dollars only.
import { GIVE_MAX, GIVE_MIN, checkOtherAmount, type GiveAmountCheck } from '@domain/membership/give'

/** The quick amounts, in dollars, in the order the dialog draws them. */
export const DONATE_AMOUNTS = [25, 50, 100] as const

/** The amount the dialog starts on. */
export const DONATE_DEFAULT_AMOUNT = 25

/**
 * The one line on what a gift pays for. Wording awaiting approval: change it
 * here, and nowhere else, to change it in the dialog. It says only what the
 * site already says the LCA does.
 */
export const DONATE_IMPACT_LINE = 'Your gift helps pay for scholastic programs and tournaments for players across Louisiana.'

/** The line under the Donate button on how a card payment is taken. */
export const DONATE_PAYMENT_LINE = 'Card payment is handled by Stripe.'

/** The lead-in to the Become a sponsor link, for a business or a school. */
export const DONATE_BUSINESS_LINE = 'A business or school?'

/** The limits, in plain words, shown under the Other box. */
export const DONATE_LIMIT_WORDS = `Any whole-dollar amount from $${GIVE_MIN} to $${GIVE_MAX.toLocaleString('en-US')}. For a larger gift, please write to the board.`

/** What is wrong with the Other box, in plain words, or null when it holds a usable amount. */
export function donateOtherProblem(check: GiveAmountCheck): string | null {
  if (check.ok) return null
  switch (check.reason) {
    case 'blank': return 'Type the amount you would like to give.'
    case 'not_a_number': return 'Use numbers only, such as 40.'
    case 'not_whole': return 'Whole dollars only, such as 40.'
    case 'too_small': return `The smallest gift is $${GIVE_MIN}.`
    case 'too_large': return `For a gift over $${GIVE_MAX.toLocaleString('en-US')}, please write to the board.`
  }
}

export { checkOtherAmount }

/** The final button's words for an amount. */
export function giveLabel(amount: number): string {
  return `Donate $${amount}`
}
