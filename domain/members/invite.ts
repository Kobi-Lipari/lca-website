// domain/members/invite.ts
//
// What an admin types to invite one member, and the one rule that checks it.
// Pure code (it imports only the address rule), read by the form and by
// POST /api/admin/members/invite.
import { isSendableAddress, normalizeAddress } from '../mail/address'

/** Roles an invite may give. An admin is made on the member's own page, never from an invite. */
export const INVITE_ROLES = ['member', 'lca_auditor', 'lca_officer', 'lca_observer', 'club_rep', 'tournament_director'] as const
export type InviteRole = (typeof INVITE_ROLES)[number]

export interface InviteInput {
  fullName: string
  email: string
  uscfId: string | null
  role: InviteRole
  clubId: string | null
}
export type InviteErrors = Partial<Record<'fullName' | 'email' | 'uscfId' | 'role' | 'clubId', string>>

const USCF = /^\d{8}$/

export function validateInvite(raw: Record<string, unknown> | null): { ok: true; value: InviteInput } | { ok: false; errors: InviteErrors } {
  const r = raw ?? {}
  const str = (k: string) => (typeof r[k] === 'string' ? (r[k] as string).trim() : '')
  const errors: InviteErrors = {}
  const fullName = str('fullName').replace(/\s+/g, ' ')
  const email = normalizeAddress(str('email'))
  const uscfId = str('uscfId') || null
  const role = (str('role') || 'member') as InviteRole
  const clubId = str('clubId') || null
  if (!fullName) errors.fullName = 'Enter the member’s name.'
  else if (fullName.length > 100) errors.fullName = 'Use at most 100 characters.'
  if (!email) errors.email = 'Enter an email address.'
  else if (!isSendableAddress(email)) errors.email = 'Enter a valid email address.'
  if (uscfId && !USCF.test(uscfId)) errors.uscfId = 'A US Chess ID is 8 digits.'
  if (!(INVITE_ROLES as readonly string[]).includes(role)) errors.role = 'Choose one of the listed roles.'
  if ((role === 'club_rep') && !clubId) errors.clubId = 'Choose the club this person represents.'
  if (role !== 'club_rep' && clubId) errors.clubId = 'Only a club rep is tied to a club here.'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: { fullName, email, uscfId, role, clubId } }
}
