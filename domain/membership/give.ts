// domain/membership/give.ts
//
// The rules for a gift on the Give page (WS12): the quick amounts, what
// "Other" accepts, and the words on the button. The server keeps its own
// bounds in functions/api/donations/checkout.ts ($1 up to $10,000, and a
// gift over that goes to the board); this file repeats them so the page can
// say "$1 or more" before the request is made, and a test holds the two
// equal. Whole dollars only.

/** The quick amounts, in dollars, in the order the page draws them. */
export const GIVE_AMOUNTS = [10, 25, 50, 100] as const

/** The amount the form starts on. */
export const GIVE_DEFAULT_AMOUNT = 25

/** The least a gift can be, in dollars. */
export const GIVE_MIN = 1

/** The most one gift can be on the page; more goes to the board directly. */
export const GIVE_MAX = 10000

export const GIVE_MIN_WORDS = '$1 or more'
export const GIVE_MAX_WORDS = 'For gifts over $10,000, please write to the board.'

export type GiveAmountCheck =
  | { ok: true; amount: number }
  | { ok: false; reason: 'blank' | 'not_a_number' | 'too_small' | 'too_large' | 'not_whole' }

/** What the Other box holds, read as a whole-dollar amount; a leading $ and commas are allowed. */
export function checkOtherAmount(text: string): GiveAmountCheck {
  const cleaned = text.trim().replace(/^\$/, '').replace(/,/g, '').trim()
  if (cleaned === '') return { ok: false, reason: 'blank' }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return { ok: false, reason: 'not_a_number' }
  const value = Number(cleaned)
  if (!Number.isInteger(value)) return { ok: false, reason: 'not_whole' }
  if (value < GIVE_MIN) return { ok: false, reason: 'too_small' }
  if (value > GIVE_MAX) return { ok: false, reason: 'too_large' }
  return { ok: true, amount: value }
}

/** The line under the Other box for an amount that cannot be used, or null. */
export function otherAmountProblem(check: GiveAmountCheck): string | null {
  if (check.ok) return null
  switch (check.reason) {
    case 'too_large': return GIVE_MAX_WORDS
    case 'not_whole': return 'Whole dollars only.'
    default: return GIVE_MIN_WORDS
  }
}

/** The gold button's words for a usable amount. */
export function giveButtonLabel(amount: number): string {
  return `Continue to Stripe · $${amount}`
}
