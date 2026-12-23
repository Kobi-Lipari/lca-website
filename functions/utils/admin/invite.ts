// functions/utils/admin/invite.ts
//
// Invite one member: make the sign-in user (confirmed, no password), the
// members row, and send the existing email sender one message with a
// one-time sign-in link. No password is ever made or mailed.
import type { Env, MemberRow } from '../../types'
import type { InviteInput } from '../../../domain/members/invite'
import { getSupabaseAdmin } from '../supabase'
import { sendEmail } from '../email'
import { escapeHtml, p, renderEmail } from '../emailLayout'
import { resolveSiteUrl } from '../site'
import { getMemberById, updateMemberRole, upsertMemberFromAuth } from './members'

export type InviteResult =
  | { kind: 'made'; member: MemberRow; emailSent: boolean }
  | { kind: 'exists' }
  | { kind: 'failed' }

function alreadyRegistered(error: { code?: string; message?: string }): boolean {
  return error.code === 'email_exists' || error.code === 'user_already_exists' || /already (been )?registered/i.test(error.message ?? '')
}

export function inviteEmail(siteUrl: string, name: string, link: string) {
  return {
    subject: 'Your Louisiana Chess Association account',
    html: renderEmail({
      siteUrl,
      heading: 'Welcome to the Louisiana Chess Association',
      preheader: 'Your account is ready. Use the button to sign in.',
      body: p(`Hello ${escapeHtml(name)},`) + p('An administrator set up an account for you on the Louisiana Chess Association website. Use the button below to sign in. The link works once and expires, so it is safe to open on your own device.'),
      cta: { label: 'Sign in', url: link },
      ctaNote: 'If the button has expired, go to the sign-in page and ask for a new sign-in link with this email address.',
    }),
    text: `Hello ${name},\n\nAn administrator set up an account for you on the Louisiana Chess Association website. Sign in with this one-time link:\n\n${link}\n\nIf it has expired, ask for a new sign-in link on the sign-in page with this email address.`,
  }
}

/** How many invitations and new sign-in links one admin may send in an hour. */
export const INVITES_AN_HOUR = 30
export const INVITE_LIMIT_ROUTE = 'admin/members/invite'
export const INVITE_BUSY_WORDS = 'You have sent too many invitations this hour. Try again in an hour.'

/** Makes a one-time sign-in link for an address and mails it; false when either step fails. Nothing logged names the address. */
export async function sendSignInLink(env: Env, request: Request, name: string, email: string): Promise<boolean> {
  try {
    const siteUrl = resolveSiteUrl(env, request)
    const { data: link } = await getSupabaseAdmin(env, { quiet: true }).auth.admin.generateLink({ type: 'magiclink', email, options: { redirectTo: siteUrl } })
    const url = link?.properties?.action_link
    if (!url) return false
    await sendEmail(env, { to: email, ...inviteEmail(siteUrl, name, url) })
    return true
  } catch (err) {
    console.warn(`sign-in link: the email was not sent (${err instanceof Error ? 'error' : 'unknown'})`)
    return false
  }
}

export type ResendResult = { kind: 'sent'; member: MemberRow } | { kind: 'none' } | { kind: 'failed' }

/** Sends an existing member a new one-time sign-in link. A guest profile and a child account with no login of its own get none. */
export async function resendSignIn(env: Env, request: Request, email: string): Promise<ResendResult> {
  const member = await env.DB.prepare("SELECT * FROM members WHERE lower(email) = ? AND role != 'guest' AND guardian_id IS NULL").bind(email).first<MemberRow>()
  if (!member) return { kind: 'none' }
  return (await sendSignInLink(env, request, member.full_name, email)) ? { kind: 'sent', member } : { kind: 'failed' }
}

export async function inviteMember(env: Env, request: Request, input: InviteInput): Promise<InviteResult> {
  const existing = await env.DB.prepare('SELECT id FROM members WHERE lower(email) = ?').bind(input.email).first()
  if (existing) return { kind: 'exists' }
  const supabase = getSupabaseAdmin(env, { quiet: true })
  let createdId: string | null = null
  try {
    const { data, error } = await supabase.auth.admin.createUser({
      email: input.email,
      email_confirm: true,
      user_metadata: { full_name: input.fullName, uscf_id: input.uscfId, role: 'member', club_id: null },
    })
    if (error) return alreadyRegistered(error) ? { kind: 'exists' } : { kind: 'failed' }
    if (!data.user?.id) return { kind: 'failed' }
    createdId = data.user.id
    await upsertMemberFromAuth(env.DB, { id: createdId, email: input.email, user_metadata: { full_name: input.fullName, uscf_id: input.uscfId } }, env, true)
    if (input.clubId) await env.DB.prepare('UPDATE members SET club_id = ? WHERE id = ?').bind(input.clubId, createdId).run()
    if (input.role !== 'member') await updateMemberRole(env.DB, env, createdId, input.role)
    const member = await getMemberById(env.DB, createdId)
    if (!member) throw new Error('member row missing')
    const emailSent = await sendSignInLink(env, request, input.fullName, input.email)
    return { kind: 'made', member, emailSent }
  } catch {
    // Leave nothing half made: take the new sign-in user and any row of it away, so a retry starts clean. Best effort, and nothing logged names the address.
    if (createdId) {
      try { await env.DB.prepare('DELETE FROM members WHERE id = ?').bind(createdId).run() } catch { /* a later retry meets the row and answers "exists" */ }
      try { await supabase.auth.admin.deleteUser(createdId) } catch { /* the user stays; a retry meets it as already registered */ }
    }
    return { kind: 'failed' }
  }
}
