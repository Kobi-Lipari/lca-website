// functions/utils/membership/statusEmail.ts
//
// The work behind POST /api/membership/status-email, run after the answer has
// gone (waitUntil), so the answer's timing is the same whether or not the
// address belongs to a member: the database is read and the email sent here,
// never in the request.
//
// Only an address that matches a member's own record is mailed, and the mail
// goes to that address alone. Nothing is logged that names an address.
import type { Env } from '../../types'
import { sendEmail } from '../email'
import { escapeHtml, p, renderEmail } from '../emailLayout'
import { resolveSiteUrl } from '../site'
import { statusEmailContent, type StatusMember } from '../../../domain/membership/statusEmail'

/** The member whose own address this is: a person with a login of their own, not a guest, not a child's profile. */
export async function memberAt(env: Pick<Env, 'DB'>, address: string): Promise<StatusMember | null> {
  return env.DB.prepare(
    `SELECT full_name, first_name, last_name, membership_type, membership_status, membership_expiry
       FROM members
      WHERE lower(email) = ? AND role != 'guest' AND guardian_id IS NULL
      LIMIT 1`,
  ).bind(address).first<StatusMember>()
}

/** Looks the address up and, for a member, mails the answer to that address. Never throws; says nothing of what it found. */
export async function mailStatusAnswer(env: Env, request: Request, address: string, today: string): Promise<void> {
  try {
    const member = await memberAt(env, address)
    if (!member) return
    const content = statusEmailContent(member, today)
    const siteUrl = resolveSiteUrl(env, request)
    await sendEmail(env, {
      to: address,
      subject: content.subject,
      html: renderEmail({
        siteUrl,
        heading: content.heading,
        preheader: content.lines[content.lines.length - 1],
        body: content.lines.map((line) => p(escapeHtml(line))).join(''),
        cta: { label: 'Open the membership page', url: `${siteUrl}/membership` },
      }),
      text: `${content.lines.join('\n\n')}\n\n${siteUrl}/membership`,
    })
  } catch (err) {
    console.warn(`membership status: the answer was not sent (${err instanceof Error ? 'error' : 'unknown'})`)
  }
}
