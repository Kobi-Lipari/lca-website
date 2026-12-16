// domain/contracts/membershipStatus.ts
// The contract of POST /api/membership/status-email, "Am I a member?": the
// address a visitor types and the one answer the screen gets.
//
// The answer is the same words for every address and every outcome, so it
// tells an anonymous visitor nothing about who is a member; the real answer
// goes only to that address's own mailbox. Errors take the shape every error
// takes.
import { z } from 'zod'

/** POST /api/membership/status-email's body: the address, as typed. */
export const membershipStatusRequestSchema = z.looseObject({
  email: z.string().optional(),
})

/** POST /api/membership/status-email: always the same single message. */
export const membershipStatusResponseSchema = z.strictObject({
  message: z.string().min(1),
})

export type MembershipStatusRequest = z.infer<typeof membershipStatusRequestSchema>
export type MembershipStatusResponse = z.infer<typeof membershipStatusResponseSchema>
