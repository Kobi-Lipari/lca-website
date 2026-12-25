// functions/utils/admin/memberEmailNotice.ts
//
// The two emails that follow an LCA admin changing a member's sign-in address:
// one to the address before and one to the address after. The one to the old
// address shows the new one only in part, since that mailbox may no longer be
// the member's.
import { maskAddress } from '../../../domain/mail/address'
import type { Env } from '../../types'
import { DEFAULT_REPLY_TO, trySendEmail } from '../email'
import { escapeHtml, p, renderEmail } from '../emailLayout'

export const EMAIL_CHANGED_SUBJECT = 'Your LCA sign-in email was changed'

/** Sends one notice; false when it did not go. */
async function send(env: Env, siteUrl: string, to: string, name: string, lines: string[]): Promise<boolean> {
  const hello = `Hi ${name.trim().split(/\s+/)[0] || 'there'},`
  const all = [hello, ...lines]
  return trySendEmail(env, {
    to,
    subject: EMAIL_CHANGED_SUBJECT,
    html: renderEmail({
      siteUrl,
      heading: EMAIL_CHANGED_SUBJECT,
      preheader: lines[0],
      body: all.map((line) => p(escapeHtml(line))).join(''),
      cta: { label: 'Contact LCA', url: `${siteUrl}/contact` },
    }),
    text: `${all.join('\n\n')}\n\nContact LCA: ${siteUrl}/contact`,
  })
}

export async function sendEmailChangedNotices(
  env: Env,
  siteUrl: string,
  change: { name: string; from: string; to: string },
): Promise<{ old: boolean; new: boolean }> {
  const help = `If you did not expect this, write to ${env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO} right away.`
  const [old, next] = await Promise.all([
    send(env, siteUrl, change.from, change.name, [
      'An LCA admin changed the sign-in email for your Louisiana Chess Association account.',
      `The account now signs in with ${maskAddress(change.to)}. This address no longer signs in.`,
      help,
    ]),
    send(env, siteUrl, change.to, change.name, [
      'An LCA admin changed the sign-in email for your Louisiana Chess Association account to this address.',
      'Sign in with this address from now on. Your password has not changed. If you have never set one, choose Forgot password on the sign-in page.',
      help,
    ]),
  ])
  return { old, new: next }
}
