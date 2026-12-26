// functions/utils/membership/confirmationEmail.ts
//
// "Your membership is paid". Sent once, by whichever call activates the
// payment (activateMembershipPayment answers 'activated' to one caller only):
// Stripe's notice, the success page, a later checkout that finds the payment
// made, or a household order. A child's goes to the parent. Best effort: a
// mail failure never fails the activation.
import { formatDate } from '../../../domain/format'
import type { EmailEnv } from '../email'
import { escapeHtml, p, renderEmail } from '../emailLayout'
import { sendKept } from '../mail/kept'

interface Row {
  type: string | null
  full_name: string
  email: string | null
  expiry: string | null
  guardian_name: string | null
  guardian_email: string | null
}

const TYPE_WORDS: Record<string, string> = { adult: 'Adult', scholastic: 'Scholastic', family: 'Family', senior: 'Senior' }

export async function sendMembershipConfirmation(env: EmailEnv & { DB: D1Database }, siteUrl: string, paymentId: string): Promise<void> {
  try {
    const row = await env.DB.prepare(
      `SELECT p.reference_id AS type, m.full_name, m.email, m.membership_expiry AS expiry,
              g.full_name AS guardian_name, g.email AS guardian_email
         FROM payments p
         JOIN members m ON m.id = p.member_id
         LEFT JOIN members g ON g.id = m.guardian_id
        WHERE p.id = ?`,
    ).bind(paymentId).first<Row>()
    const to = (row?.guardian_email ?? row?.email ?? '').trim()
    if (!row || !to || to.endsWith('.invalid')) return
    const kind = TYPE_WORDS[row.type ?? ''] ?? ''
    const whose = row.guardian_name ? `${row.full_name}'s` : 'Your'
    const receipt = `${siteUrl}/dashboard?tab=payments&receipt=${encodeURIComponent(paymentId)}`
    const lines = [
      `Thank you. ${whose} LCA ${kind ? `${kind} ` : ''}membership is paid.`,
      ...(row.expiry ? [`Member through ${formatDate(row.expiry, { long: true, year: true })}.`] : []),
    ]
    await sendKept(env, 'membership_confirmation', {
      to,
      subject: 'Your LCA membership is paid',
      html: renderEmail({
        siteUrl,
        heading: 'Your membership is paid',
        preheader: lines[lines.length - 1],
        body: lines.map((line) => p(escapeHtml(line))).join(''),
        cta: { label: 'View your receipt', url: receipt },
      }),
      text: `${lines.join('\n')}\n\nReceipt: ${receipt}\n\nLouisiana Chess Association`,
    })
  } catch (err) {
    console.warn(`membership confirmation was not sent (${err instanceof Error ? err.message : 'unknown'})`)
  }
}
