// src/areas/membership/memberCardModel.ts
//
// The digital membership card's facts (WS13, behind eventDayCard), worked out
// from the member the signed-in person already holds in My LCA (GET /api/me):
// their own name, the state of their LCA membership with its end date, and
// the US Chess ID they entered. Nothing else reaches the card: no email, no
// phone, no address, no rating and no other person's data, so the card never
// shows more than the member already sees on their own dashboard.
//
// The signed QR of WS12's plan waits for its token (the signing key, the
// endpoint that issues it and the check-in that verifies it are WS12's and
// WS08's); nothing here invents one.
import type { ApiMember } from '@/areas/membership/api'
import { formatDate } from '@/lib/format'

export type CardState = 'active' | 'ended' | 'none'

export interface CardFacts {
  readonly name: string
  readonly state: CardState
  /** "Active", "Expired" or "No membership": words, never colour alone. */
  readonly status: string
  /** "Valid through Mon, Oct 26, 2026" for an active membership with an end date; "Ended Mon, Oct 26, 2026" once it has run out; null otherwise. */
  readonly through: string | null
  /** The US Chess ID as entered; null when none is on the account. */
  readonly usChessId: string | null
}

type CardMember = Pick<ApiMember, 'full_name' | 'membership_status' | 'membership_expiry' | 'uscf_id'>

/** The card's facts for the member, or null while there is no member to draw. */
export function cardFacts(member: CardMember | null | undefined): CardFacts | null {
  if (!member) return null
  const end = member.membership_expiry ? formatDate(member.membership_expiry, { year: true }) : ''
  const name = member.full_name?.trim() || 'LCA member'
  const usChessId = member.uscf_id?.trim() || null
  switch (member.membership_status) {
    case 'active':
      return { name, state: 'active', status: 'Active', through: end ? `Valid through ${end}` : null, usChessId }
    case 'expired':
      return { name, state: 'ended', status: 'Expired', through: end ? `Ended ${end}` : null, usChessId }
    default:
      return { name, state: 'none', status: 'No membership', through: null, usChessId }
  }
}
