// src/areas/registration/payAfterEntry.ts
//
// After a person enters themselves in an event with a fee, the page goes
// straight to the payment page, as the family's "Who's playing?" panel does
// (switch payAfterEntry). These are its rules and its words, apart from the
// page so they can be read and tested on their own. Nothing here adds a call
// or an amount: the address is the one POST /api/registrations answers.
//
// - The page goes on only to an https address. Anything else, or no address
//   (a free section, the waitlist), keeps the "Registration submitted" box.
// - The dialog's button names the step and the amount ("Register and pay
//   $30"), so the person reads what pressing it does before any money moves.
// - If the browser has not left after ten seconds, or comes back with the
//   Back button, the dialog closes and the box under it offers the payment.
/** How long the dialog waits for the browser to leave before it closes and the box offers the payment. */
export const PAY_AFTER_ENTRY_GIVE_UP_MS = 10_000

/** What the dialog's button says while the browser is on its way to the payment page. */
export const OPENING_PAYMENT = 'Opening the payment page…'

/**
 * The address if it is a string that parses as an https address; otherwise null. The rule My LCA's Pay now holds
 * (checkoutAddress in src/components/dashboard/rail/usePayNow.ts), written here too so the event page does not load
 * the dashboard's file for one line.
 */
function httpsAddress(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

/** The payment page to go to after an entry, or null to stay on the event page. */
export function paymentAfterEntry(result: { paymentUrl?: unknown }, switchOn: boolean): string | null {
  return switchOn ? httpsAddress(result.paymentUrl) : null
}

/** An amount as the dialog's button writes it: "$30", or "$12.50" when it has cents. */
const dollars = (amount: number) => (Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`)

/** The words on the dialog's main button. With the switch off they are the words the dialog always had. */
export function confirmButtonWords(opts: { switchOn: boolean; waitlist: boolean; amount: number; registering: boolean; leaving: boolean }): string {
  if (opts.leaving) return OPENING_PAYMENT
  if (opts.registering) return 'Submitting…'
  if (opts.waitlist) return 'Join waitlist'
  if (!opts.switchOn) return 'Confirm'
  return opts.amount > 0 ? `Register and pay ${dollars(opts.amount)}` : 'Register'
}
