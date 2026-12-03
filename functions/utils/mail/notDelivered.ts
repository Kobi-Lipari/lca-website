// functions/utils/mail/notDelivered.ts
//
// The Not delivered list's reads and its one write (decision 107), for functions/api/admin/mail/not-delivered.ts and
// not-delivered/clear.ts. The list is every address mail_do_not_send stops since NOT_DELIVERED_SINCE (a bounce Amazon
// reported, or an LCA admin's stop) and every address whose person marked a message as spam since then
// (mail_contacts.complained_at), newest first. Clear takes one stop off mail_do_not_send and writes an Admin activity
// row in the same batch, naming the address masked and the reason; a spam report is never cleared here.
import { normalizeAddress, maskAddress } from '../../../domain/mail/address'
import { bounceRatePercent, CLEARABLE_REASONS, NOT_DELIVERED_SINCE, type NotDeliveredReason } from '../../../domain/mail/notDelivered'
import type { NotDeliveredResponse } from '../../../domain/contracts/notDelivered'
import type { MemberRow } from '../../types'
import { auditId } from '../admin/auditId'

/** The most rows one answer carries. */
export const NOT_DELIVERED_LIMIT = 500

/** The words of a clear that finds nothing to clear. */
export const NOT_ON_LIST = 'That address is not on the Not delivered list, or it was cleared already.'

type Row = { address: string; reason: NotDeliveredReason; detail: string | null; at: string }

/** The list and the bounce rate, read in one batch. */
export async function readNotDelivered(db: D1Database): Promise<NotDeliveredResponse> {
  const [list, bounced, cleared, sent] = await db.batch([
    db.prepare(
      `SELECT address, reason, detail, datetime(created_at) AS at FROM mail_do_not_send
        WHERE julianday(created_at) >= julianday(?1)
       UNION ALL
       SELECT address, 'complaint' AS reason, NULL AS detail, datetime(complained_at) AS at FROM mail_contacts
        WHERE complained_at IS NOT NULL AND julianday(complained_at) >= julianday(?1)
       ORDER BY at DESC, address LIMIT ?2`,
    ).bind(NOT_DELIVERED_SINCE, NOT_DELIVERED_LIMIT + 1),
    db.prepare(`SELECT COUNT(*) AS n FROM mail_do_not_send WHERE reason = 'bounce' AND julianday(created_at) >= julianday(?1)`).bind(NOT_DELIVERED_SINCE),
    db.prepare(
      `SELECT COUNT(*) AS n FROM admin_audit_log
        WHERE action = 'mail_address_cleared' AND json_extract(detail, '$.reason') = 'bounce' AND julianday(created_at) >= julianday(?1)`,
    ).bind(NOT_DELIVERED_SINCE),
    db.prepare(`SELECT COUNT(*) AS n FROM email_campaign_recipients WHERE status = 'sent' AND julianday(sent_at) >= julianday(?1)`).bind(NOT_DELIVERED_SINCE),
  ])
  const rows = (list.results ?? []) as Row[]
  const count = (r: D1Result) => Number((r.results?.[0] as { n: number } | undefined)?.n ?? 0)
  const bounces = count(bounced) + count(cleared)
  const sentCount = count(sent)
  return {
    since: NOT_DELIVERED_SINCE,
    addresses: rows.slice(0, NOT_DELIVERED_LIMIT).map((r) => ({ ...r, clearable: CLEARABLE_REASONS.includes(r.reason) })),
    more: rows.length > NOT_DELIVERED_LIMIT,
    bounceRate: { bounces, sent: sentCount, percent: bounceRatePercent(bounces, sentCount) },
  }
}

/** Clears one address's stop, with its activity row in the same batch; null when the list holds no stop for it. */
export async function clearNotDelivered(db: D1Database, actor: MemberRow, raw: string): Promise<{ address: string; reason: 'bounce' | 'admin' } | null> {
  const address = normalizeAddress(raw)
  const row = await db
    .prepare('SELECT address, reason FROM mail_do_not_send WHERE address = ?1 AND julianday(created_at) >= julianday(?2)')
    .bind(address, NOT_DELIVERED_SINCE)
    .first<{ address: string; reason: string }>()
  if (!row || (row.reason !== 'bounce' && row.reason !== 'admin')) return null
  const reason = row.reason
  const [gone] = await db.batch([
    db.prepare('DELETE FROM mail_do_not_send WHERE address = ?1 AND reason = ?2').bind(address, reason),
    db.prepare(
      `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
       SELECT ?1, ?2, ?3, 'mail_address_cleared', NULL, ?4, ?5 WHERE changes() > 0`,
    ).bind(auditId(), actor.id, actor.email, maskAddress(address), JSON.stringify({ reason })),
  ])
  return gone.meta.changes ? { address, reason } : null
}
