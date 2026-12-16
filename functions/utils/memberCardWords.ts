// functions/utils/memberCardWords.ts
//
// The one word for where a membership stands, as the member card and the console's scan give it: 'active' on the day, 'pending' for
// a membership still waiting, 'none' for no membership, and 'expired' for one that has run out (active in the books with an end date
// before the day, or marked expired). Migration 0057 turns a stored 'pending' into 'none' today, so 'pending' is the word held ready
// for the day a waiting membership is stored again; it is never worded as expired.
import { hasActiveMembershipOn } from '../../domain/membership/requirement'

export type MembershipWord = 'active' | 'expired' | 'pending' | 'none'

export function membershipWord(member: { membership_status: string | null; membership_expiry: string | null }, today: string): MembershipWord {
  if (hasActiveMembershipOn(member, today)) return 'active'
  if (member.membership_status === 'pending') return 'pending'
  if (member.membership_status === 'active' || member.membership_status === 'expired') return 'expired'
  return 'none'
}
