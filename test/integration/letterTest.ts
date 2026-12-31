// test/integration/letterTest.ts
//
// "Send a test to me" (POST /api/admin/mail/newsletter/test) for a case that names its own subject, words and address: the
// address is made the account's own, the words are made the newsletter's open letter, and the body the page would send is
// answered. Any letter open before is set aside, as starting a new one does.
import { env } from 'cloudflare:test'
import { NEWSLETTER_LIST_ID } from '../../domain/mail/lists'

let n = 0
export async function letterFor(memberId: string, test: { to: string; subject: string; bodyHtml: string }): Promise<{ issueId: string; version: number }> {
  const id = `test-letter-${++n}`
  await env.DB.batch([
    env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind(test.to, memberId),
    env.DB.prepare(`UPDATE newsletter_issues SET set_aside_at = datetime('now') WHERE list_id = ? AND campaign_id IS NULL AND set_aside_at IS NULL`).bind(NEWSLETTER_LIST_ID),
    env.DB.prepare(
      `INSERT INTO newsletter_issues (id, list_id, month_label, subject, body_html, version, created_by, updated_by) VALUES (?, ?, 'December 2026', ?, ?, 1, ?, ?)`,
    ).bind(id, NEWSLETTER_LIST_ID, test.subject, test.bodyHtml, memberId, memberId),
  ])
  return { issueId: id, version: 1 }
}
