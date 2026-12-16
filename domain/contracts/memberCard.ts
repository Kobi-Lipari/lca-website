// domain/contracts/memberCard.ts
// The contracts of the signed member card (memberCardQr): GET /api/me/card,
// which issues it to the signed-in member, and POST /api/admin/tournaments/:id/
// checkin-card, which reads a scanned card for a tournament manager. A card's
// token carries the member's id and an expiry, signed; the check-in answers a
// name and a membership status and nothing more.
import { z } from 'zod'

export const memberCardResponseSchema = z.strictObject({
  memberId: z.string().min(1),
  name: z.string(),
  /** 'Individual' or 'Family' for an active membership; null otherwise. */
  tier: z.enum(['Individual', 'Family']).nullable(),
  status: z.enum(['active', 'expired', 'pending', 'none']),
  /** The membership's end date, "YYYY-MM-DD", or null. */
  validThrough: z.string().nullable(),
  token: z.string().min(1),
  /** When the token stops being good, an ISO instant. */
  expiresAt: z.string().min(1),
})

export const checkInCardRequestSchema = z.strictObject({ token: z.string().min(1).max(4096) })

export const checkInCardResponseSchema = z.strictObject({
  name: z.string(),
  membership: z.enum(['active', 'expired', 'pending', 'none']),
  /** True when this player was already checked in; the second scan changes nothing. */
  alreadyHere: z.boolean(),
})

export type MemberCardResponse = z.infer<typeof memberCardResponseSchema>
export type CheckInCardResponse = z.infer<typeof checkInCardResponseSchema>
