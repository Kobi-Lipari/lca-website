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

export async function inviteMember(env: Env, request: Request, input: InviteInput): Promise<InviteResult> {
  const existing = await env.DB.prepare('SELECT id FROM members WHERE lower(email) = ?').bind(input.email).first()
  if (existing) return { kind: 'exists' }
  const supabase = getSupabaseAdmin(env, { quiet: true })
  try {
    const { data, error } = await supabase.auth.admin.createUser({
      email: input.email,
      email_confirm: true,
      user_metadata: { full_name: input.fullName, uscf_id: input.uscfId, role: 'member', club_id: null },
    })
    if (error) return alreadyRegistered(error) ? { kind: 'exists' } : { kind: 'failed' }
    if (!data.user?.id) return { kind: 'failed' }
    await upsertMemberFromAuth(env.DB, { id: data.user.id, email: input.email, user_metadata: { full_name: input.fullName, uscf_id: input.uscfId } }, env)
    if (input.clubId) await env.DB.prepare('UPDATE members SET club_id = ? WHERE id = ?').bind(input.clubId, data.user.id).run()
    if (input.role !== 'member') await updateMemberRole(env.DB, env, data.user.id, input.role)
    const member = await getMemberById(env.DB, data.user.id)
    if (!member) return { kind: 'failed' }

    const siteUrl = resolveSiteUrl(env, request)
    let emailSent = false
    const { data: link } = await supabase.auth.admin.generateLink({ type: 'magiclink', email: input.email, options: { redirectTo: siteUrl } })
    const url = link?.properties?.action_link
    if (url) {
      const mail = inviteEmail(siteUrl, input.fullName, url)
      try {
        await sendEmail(env, { to: input.email, ...mail })
        emailSent = true
      } catch (err) {
        console.warn(`member invite: the email was not sent (${err instanceof Error ? 'error' : 'unknown'})`)
      }
    }
    return { kind: 'made', member, emailSent }
  } catch {
    return { kind: 'failed' }
  }
}
