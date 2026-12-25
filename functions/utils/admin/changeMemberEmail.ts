// functions/utils/admin/changeMemberEmail.ts
//
// PATCH /api/admin/members/[id]: an LCA admin, with the second sign-in step,
// changes a member's sign-in address for them, never another LCA admin's. The sign-in account is changed
// first, then the member's row by the same path a change the member confirms
// takes (upsertMemberFromAuth), which also moves the children's profiles that
// hold the address and the person's email choices. When the row cannot be
// written the sign-in account is put back. Both addresses are then told by
// email.
import type { Env, MemberRow } from '../../types'
import { writeAdminAction } from './audit'
import { sendEmailChangedNotices } from './memberEmailNotice'
import { getMemberById, upsertMemberFromAuth } from './members'
import { isResponse, requireAdmin } from '../auth'
import { errorResponse, jsonResponse, parseJsonBody } from '../response'
import { resolveSiteUrl } from '../site'
import { getSupabaseAdmin } from '../supabase'
import { isSendableAddress, normalizeAddress } from '../../../domain/mail/address'
import { CHANGE_EMAIL_WORDS as WORDS } from '../../../domain/members/changeEmail'
import { isEmailAddress } from '../../../domain/format/emailAddress'

type SignIns = ReturnType<typeof getSupabaseAdmin>['auth']['admin']

/** The sign-in account as the provider holds it now: null for none, 'unknown' when it cannot say. */
async function readSignIn(signIns: SignIns, id: string) {
  try {
    const { data, error } = await signIns.getUserById(id)
    if (error) return error.status === 404 ? null : 'unknown'
    return data.user ?? null
  } catch {
    // The library throws for an id that no sign-in account could have.
    return null
  }
}

/** Sets the sign-in address, already confirmed. Answers the provider's refusal, or null when it took it. */
async function writeSignIn(signIns: SignIns, id: string, email: string): Promise<{ code?: string; message?: string } | null> {
  try {
    const { error } = await signIns.updateUserById(id, { email, email_confirm: true })
    return error
  } catch {
    return {}
  }
}

/** Puts the old address back on the sign-in account, when it no longer holds it; true when it holds it again. */
async function putBack(signIns: SignIns, id: string, email: string): Promise<boolean> {
  return (await writeSignIn(signIns, id, email)) === null
}

/** Another person's account on this address: not a walk-in, and not a child's profile, which holds its guardian's. */
async function addressTaken(db: D1Database, email: string, selfId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 FROM members WHERE lower(trim(email)) = ? AND id != ? AND role != 'guest' AND guardian_id IS NULL LIMIT 1")
    .bind(email, selfId)
    .first()
  return row !== null
}

/**
 * Whether an LCA admin holds this address, whichever row it was reached through, as "Log in as" asks. The server counts
 * someone as an admin by their row's role alone.
 */
async function adminsAddress(db: D1Database, email: string): Promise<boolean> {
  const row = await db.prepare("SELECT 1 FROM members WHERE lower(trim(email)) = ? AND role = 'lca_admin' LIMIT 1").bind(email).first()
  return row !== null
}

/** The activity line, under the name an email change already has there. A line that cannot be written is logged, not thrown. */
async function record(db: D1Database, actor: MemberRow, member: MemberRow, detail: Record<string, unknown>): Promise<boolean> {
  try {
    await writeAdminAction(db, actor, {
      action: 'email_change',
      targetMemberId: member.id,
      targetLabel: `${member.full_name} <${String(detail.to)}>`,
      detail,
    })
    return true
  } catch {
    console.warn('admin audit write failed (email_change)')
    return false
  }
}

/** PATCH /api/admin/members/[id]: the body is the new address and the one the admin was shown. */
export const changeMemberEmail: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const db = context.env.DB
  const id = context.params.id as string

  const body = await parseJsonBody<{ email?: unknown; currentEmail?: unknown }>(context.request)
  const email = typeof body?.email === 'string' ? normalizeAddress(body.email) : ''
  if (email.length > 254 || !isEmailAddress(email) || !isSendableAddress(email)) return errorResponse(WORDS.invalid, 400)

  const member = await getMemberById(db, id)
  if (!member) return errorResponse('Member not found', 404)
  if (member.id === authed.member.id) return errorResponse(WORDS.ownAccount, 409)
  if (member.role === 'lca_admin') return errorResponse(WORDS.admin, 403)
  if (member.guardian_id) return errorResponse(WORDS.child, 409)
  if (member.role === 'guest') return errorResponse(WORDS.noSignIn, 409)

  const shown = normalizeAddress(member.email ?? '')
  if (await adminsAddress(db, shown)) return errorResponse(WORDS.admin, 403)
  // The address the admin was shown: a change made since then is looked at again before anything is written.
  if (typeof body?.currentEmail !== 'string' || normalizeAddress(body.currentEmail) !== shown) return errorResponse(WORDS.changed, 409)
  if (email === shown) return errorResponse(WORDS.same, 409)
  if (await addressTaken(db, email, id)) return errorResponse(WORDS.taken, 409)

  const signIns = getSupabaseAdmin(context.env, { quiet: true }).auth.admin
  const account = await readSignIn(signIns, id)
  if (account === 'unknown') return errorResponse(WORDS.unreachable, 502)
  if (!account) return errorResponse(WORDS.noSignIn, 409)
  const signedInAs = normalizeAddress(account.email ?? '')
  // The sign-in account may already hold the new address, after a change whose row was not written.
  const from = signedInAs && signedInAs !== email ? signedInAs : shown

  // The sign-in account may hold another address than the row, and that one may be an admin's.
  if (await adminsAddress(db, signedInAs)) return errorResponse(WORDS.admin, 403)

  const refused = await writeSignIn(signIns, id, email)
  if (refused) {
    if (refused.code === 'email_exists' || /already|duplicate/i.test(refused.message ?? '')) return errorResponse(WORDS.taken, 409)
    // An answer that was lost may still have changed the account, so it is read again.
    const now = await readSignIn(signIns, id)
    const untouched = now !== null && now !== 'unknown' && normalizeAddress(now.email ?? '') !== email
    if (untouched || (await putBack(signIns, id, from))) return errorResponse(WORDS.failed, 502)
    await record(db, authed.member, member, { from, to: email, incomplete: true })
    return errorResponse(WORDS.unsure, 502)
  }

  try {
    await upsertMemberFromAuth(db, { id, email, user_metadata: account.user_metadata }, context.env)
  } catch {
    // The row is one batch, so it is either written whole or not at all; a later step's failure leaves it written.
    const row = await getMemberById(db, id).catch(() => null)
    if (normalizeAddress(row?.email ?? '') !== email) {
      console.warn('admin email change: the member row could not be written')
      if (await putBack(signIns, id, from)) return errorResponse(WORDS.failed, 500)
      await record(db, authed.member, member, { from, to: email, incomplete: true })
      return errorResponse(WORDS.half(email, shown), 500)
    }
  }

  const recorded = await record(db, authed.member, member, { from, to: email })
  const notified = await sendEmailChangedNotices(context.env, resolveSiteUrl(context.env, context.request), { name: member.full_name, from, to: email })
  return jsonResponse({ email, notified, recorded })
}
