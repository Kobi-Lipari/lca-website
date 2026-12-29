// domain/membership/childScholastic.ts
//
// A parent buying a child's Scholastic membership from the parent's own account: who it can be bought for, and the
// words both the page and the server use. The server decides; the page only hides what the server would refuse.
import { hasActiveMembershipOn, type MembershipHolder } from './requirement'

/** The refusal for a child who already holds a membership of another kind, such as cover under a Family membership. */
export const CHILD_ALREADY_COVERED = 'This child already has an active membership, so there is nothing to buy.'

/** A Scholastic membership can be bought, or renewed, unless a membership of another kind is active today. */
export function canBuyChildScholastic(child: MembershipHolder & { membership_type?: string | null }, today: string): boolean {
  return !hasActiveMembershipOn(child, today) || child.membership_type === 'scholastic'
}
