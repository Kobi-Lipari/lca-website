// src/areas/admin/secondStepNeeded.ts
//
// Who is asked for an authenticator code besides an LCA admin, and what it opens, as the server asks it
// (functions/utils/auth.ts). The mail archive, sponsors and site photos ask their seats for it always; the rest only
// while the authenticator switch is on (Admin, Site settings; seatStepRefusal). Sending email asks for none. The
// server reads each again at each request, so this only draws the words.
import { holdsPresidentSeat, holdsSecretaryTreasurerSeat, holdsSponsorSeat, isViewOnlyAdmin, type MemberRole } from './roles'

/** Whether the authenticator switch is one of this person's concerns at all. */
export function switchCovers(role: MemberRole, seats: ReadonlyArray<{ slug: string }>): boolean {
  return role !== 'lca_admin' && (isViewOnlyAdmin(role) || holdsPresidentSeat(seats) || holdsSecretaryTreasurerSeat(seats))
}

/** What the person's code opens, in words that follow "needs it to", or null when nothing asks them for one. */
export function secondStepOpens(role: MemberRole, seats: ReadonlyArray<{ slug: string }>, switchOn: boolean): string | null {
  if (role === 'lca_admin') return null
  if (switchOn && holdsPresidentSeat(seats)) return 'read every seat’s messages, change board documents and open the mail archive'
  if (switchOn && holdsSecretaryTreasurerSeat(seats)) return 'open the general inbox, the member list, money, the mail archive and board documents'
  if (switchOn && isViewOnlyAdmin(role)) return 'open the read-only Admin pages'
  if (holdsPresidentSeat(seats)) return 'open the mail archive, sponsors and site photos'
  if (holdsSecretaryTreasurerSeat(seats)) return 'open the mail archive'
  if (holdsSponsorSeat(seats)) return 'change sponsors and site photos'
  return null
}
