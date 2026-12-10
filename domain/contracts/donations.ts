// domain/contracts/donations.ts
// The contract of POST /api/donations/checkout, the donation checkout: the
// body it reads and the answer it gives.
//
// The body is an amount in dollars (1 to 10,000, at most two decimal places)
// and, from the Give page only, returnTo 'give', which sends the donor back to
// the Give pages while newMembership is on and is ignored while it is off.
// Nothing names the donor: the server takes the member from the session.
// The answer is the payment's id and the checkout's address, and nothing else.
// Its refusals take the shape every error takes.
//
// Response schemas are strict, like the other contracts.
import { z } from 'zod'

/** POST /api/donations/checkout's body: loose, so a field it does not read, such as a member id, passes through unread. */
export const donationCheckoutRequestSchema = z.looseObject({
  amount: z.number().optional(),
  returnTo: z.string().optional(),
})

/** POST /api/donations/checkout: the pending payment's id and the payment page to send the donor to. */
export const donationCheckoutResponseSchema = z.strictObject({
  paymentId: z.string().min(1),
  paymentUrl: z.string().url(),
})

export type DonationCheckoutRequest = z.infer<typeof donationCheckoutRequestSchema>
export type DonationCheckoutResponse = z.infer<typeof donationCheckoutResponseSchema>
