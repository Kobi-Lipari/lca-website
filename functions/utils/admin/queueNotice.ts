// functions/utils/admin/queueNotice.ts
//
// The morning email about Needs attention, sent by the daily-emails worker's five-minute run in the hour after 12:10 UTC (workers/daily-emails/src/index.ts). When the
// queue (functions/utils/admin/queue.ts) holds anything, every LCA admin gets one email that counts the items by source
// and lists the few that have waited longest, with a link to /admin/needs-attention. Whoever an LCA admin has added gets it
// too (domain/admin/needsAttentionMail.ts says how the extras are kept). The email holds no address and none of a person's
// words: the title of a support ticket, a payout request, a listing problem, an event report or a held payment is a
// person's own, so the email names only its source for those, and no row's detail is used.
//
// It does not go while all email is paused in Site settings, and not when the queue is empty. It goes once a day: the day
// is claimed in site_settings before the first send, with one conditional write, so a second run of the worker on the same
// day finds the day taken and sends nothing; if not one message was taken the claim is given back, so the next run tries again.
//
// No package and nothing under functions/api or domain/contracts, so the worker can import it
// (test/unit/mail-worker-closure.test.ts holds the rule), and no use of the audit log's helpers.
import {
  LAST_SENT_KEY, MAIL_TITLE_KINDS, MAX_ITEMS_LISTED, MAX_RECIPIENT_ADDRESSES, NO_EXTRAS, RECIPIENTS_KEY, parseRecipients,
  type NeedsAttentionRecipients,
} from '../../../domain/admin/needsAttentionMail'
import { formatDate } from '../../../domain/format/date'
import { emailDetails, escapeHtml, p, renderEmail } from '../emailLayout'
import { sendEmail, type EmailEnv, type EmailMessage } from '../email'
import { openLoopGate, type MailGate } from '../mail/gate'
import { engineRulesOn } from '../mail/rules'
import { resolveSiteUrl, type SiteEnv } from '../site'
import { emailPaused } from '../siteSettingsRead'
import { loadAutomationHealth, queueRowsOf } from './health'
import { QUEUE_SOURCE_WORDS, countByKind, loadQueue, QUEUE_KINDS, type QueueItem } from './queue'

/** The bindings the run reads: the database, the mail service's key and the site's address. */
export interface QueueNoticeEnv extends EmailEnv, SiteEnv {
  DB: D1Database
}

/** Why a run sent nothing. */
export type NoticeStop = 'paused' | 'already_sent' | 'empty' | 'nobody'

/** What a run did, in numbers only. */
export interface NoticeAnswer {
  stopped: NoticeStop | null
  /** Items waiting, as an LCA admin sees them. */
  waiting: number
  /** Emails the mail service took. */
  sent: number
  /** Emails it did not take. */
  notSent: number
}

/** The one log line for an email that did not go; it names no person and no address. */
export const NOTICE_NOT_SENT_LOG = 'needs attention email: one email was not sent.'

/** The one log line when not one email was taken and the day was given back for the next run. */
export const NOTICE_NONE_TAKEN_LOG = 'needs attention email: no email was taken; the next run tries again.'

/** The runs that may send it: the five-minute runs from 12:10 to 13:10 UTC (6:10 to 7:10 AM Central in winter, 7:10 to 8:10 in summer). */
const NOTICE_FROM_MINUTE = 12 * 60 + 10
const NOTICE_UNTIL_MINUTE = 13 * 60 + 10

/** Whether a run at this time may send the morning email, worked out from the time alone, so any other run does nothing and reads nothing. */
export function noticeDue(at: Date): boolean {
  const minute = at.getUTCHours() * 60 + at.getUTCMinutes()
  return minute >= NOTICE_FROM_MINUTE && minute < NOTICE_UNTIL_MINUTE
}

const DAY_MS = 86_400_000
const SEND_INTERVAL_MS = 400

/** One person the email goes to. */
export interface NoticeRecipient {
  id: string
  email: string
  name: string
  /** An LCA admin: always a recipient, and the only ones who see event reports. */
  admin: boolean
}

/** The extras an LCA admin added, read from site_settings; none when there is no row or it cannot be read. */
export async function readExtras(db: D1Database): Promise<NeedsAttentionRecipients> {
  try {
    const row = await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(RECIPIENTS_KEY).first<{ value: string }>()
    return parseRecipients(row?.value)
  } catch {
    return { ...NO_EXTRAS }
  }
}

/**
 * Everyone it goes to: every LCA admin with an address, then whoever holds a chosen role, holds a chosen board seat now (the
 * seat in use, the holding not ended) or was picked by name, each address once, in the order of the addresses.
 */
export async function resolveRecipients(db: D1Database, extras: NeedsAttentionRecipients): Promise<NoticeRecipient[]> {
  const marks = (n: number) => Array.from({ length: n }, () => '?').join(', ')
  const clauses = [`m.role = 'lca_admin'`]
  const binds: string[] = []
  if (extras.roles.length > 0) { clauses.push(`m.role IN (${marks(extras.roles.length)})`); binds.push(...extras.roles) }
  if (extras.seats.length > 0) {
    clauses.push(`m.id IN (SELECT a.member_id FROM board_seat_assignments a JOIN board_members s ON s.id = a.seat_id
                           WHERE a.ended_at IS NULL AND s.is_active = 1 AND s.slug IN (${marks(extras.seats.length)}))`)
    binds.push(...extras.seats)
  }
  if (extras.members.length > 0) { clauses.push(`m.id IN (${marks(extras.members.length)})`); binds.push(...extras.members) }
  const { results } = await db
    .prepare(`SELECT m.id, m.email, m.full_name, m.role FROM members m WHERE m.email LIKE '%@%' AND (${clauses.join(' OR ')}) ORDER BY lower(m.email), m.id`)
    .bind(...binds)
    .all<{ id: string; email: string; full_name: string | null; role: string }>()
  const seen = new Set<string>()
  const out: NoticeRecipient[] = []
  for (const r of results ?? []) {
    const address = r.email.trim().toLowerCase()
    if (address === '' || seen.has(address)) continue
    seen.add(address)
    out.push({ id: r.id, email: r.email.trim(), name: r.full_name?.trim() || 'LCA admin', admin: r.role === 'lca_admin' })
  }
  return out
}

/** Whole days since a stored time (UTC); 0 for a time in the future or one that cannot be read. */
function daysSince(stored: string, nowMs: number): number {
  const started = Date.parse(`${stored.replace(' ', 'T')}Z`)
  return Number.isFinite(started) ? Math.max(0, Math.floor((nowMs - started) / DAY_MS)) : 0
}

const daysWords = (n: number) => (n === 0 ? 'since today' : n === 1 ? '1 day' : `${n} days`)

/** What the email says of one item: its source, and its title only where the title is the association's own. */
export function itemWords(item: QueueItem, nowMs: number): string {
  const safe = (MAIL_TITLE_KINDS as readonly string[]).includes(item.kind)
  const name = safe ? `${item.source}: ${item.title.replace(/\s+/g, ' ').trim()}` : item.source
  const days = daysSince(item.since, nowMs)
  return `${name}, waiting ${daysWords(days)} (since ${formatDate(item.since, { stored: 'utc' })})`
}

/** The email for one reading of the queue; `to` is left empty. Nothing in it but sources, counts, club, event, job and letter names, and days. */
export function noticeEmail(items: readonly QueueItem[], siteUrl: string, nowMs: number): EmailMessage {
  const counts = countByKind(items)
  const total = items.length
  const listed = items.slice(0, MAX_ITEMS_LISTED)
  const link = `${siteUrl.replace(/\/+$/, '')}/admin/needs-attention`
  const heading = 'Needs attention'
  const opening = total === 1 ? 'One item is waiting for an LCA admin.' : `${total} items are waiting for an LCA admin.`
  const rows: Array<[string, string]> = QUEUE_KINDS.filter((k) => counts[k] > 0).map((k) => [QUEUE_SOURCE_WORDS[k], String(counts[k])])
  const oldest = listed.map((i) => itemWords(i, nowMs))
  const footer = 'You get this email on mornings when something is waiting, because you are an LCA admin or an LCA admin added you. It holds no member\'s words.'
  return {
    to: '',
    subject: total === 1 ? 'Needs attention: 1 item is waiting' : `Needs attention: ${total} items are waiting`,
    html: renderEmail({
      siteUrl,
      heading,
      preheader: opening,
      body: p(escapeHtml(opening)) + emailDetails(rows)
        + p(escapeHtml(listed.length === 1 ? 'It has waited the longest:' : `The ${listed.length} that have waited longest:`))
        + `<ul style="margin:0 0 16px;padding-left:20px;">${oldest.map((w) => `<li style="margin:0 0 6px;">${escapeHtml(w)}</li>`).join('')}</ul>`,
      cta: { label: 'Open Needs attention', url: link },
      footerNote: escapeHtml(footer),
    }),
    text: [`${heading}.`, '', opening, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', listed.length === 1 ? 'It has waited the longest:' : `The ${listed.length} that have waited longest:`, ...oldest.map((w) => `- ${w}`), '', `Open Needs attention: ${link}`, '', footer].join('\n'),
  }
}

/** Takes the day, once: true only for the run whose write changed the row. */
async function claimDay(db: D1Database, day: string): Promise<boolean> {
  const done = await db
    .prepare(
      `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, NULL, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at WHERE site_settings.value < excluded.value`,
    )
    .bind(LAST_SENT_KEY, day)
    .run()
  return (done.meta?.changes ?? 0) > 0
}

/** Gives the day back after a run took no email, to what it was before. */
async function releaseDay(db: D1Database, day: string, before: string | null): Promise<void> {
  if (before === null) await db.prepare('DELETE FROM site_settings WHERE key = ? AND value = ?').bind(LAST_SENT_KEY, day).run()
  else await db.prepare('UPDATE site_settings SET value = ? WHERE key = ? AND value = ?').bind(before, LAST_SENT_KEY, day).run()
}

/** Runs the morning email: see the top of this file. `pauseMs` is the pause between two emails (a test gives 0). */
export async function runNeedsAttentionNotice(env: QueueNoticeEnv, now: Date = new Date(), options: { pauseMs?: number } = {}): Promise<NoticeAnswer> {
  const stop = (stopped: NoticeStop, waiting = 0): NoticeAnswer => ({ stopped, waiting, sent: 0, notSent: 0 })
  const db = env.DB
  const day = now.toISOString().slice(0, 10)
  if (await emailPaused(db)) return stop('paused')

  const last = (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(LAST_SENT_KEY).first<{ value: string }>())?.value ?? null
  if (last !== null && last >= day) return stop('already_sent')

  const automations = queueRowsOf(await loadAutomationHealth(db, now.getTime()))
  const adminItems = await loadQueue(db, { eventReports: true, automations })
  if (adminItems.length === 0) return stop('empty')

  const recipients = (await resolveRecipients(db, await readExtras(db))).slice(0, MAX_RECIPIENT_ADDRESSES)
  if (recipients.length === 0) return stop('nobody', adminItems.length)

  if (!(await claimDay(db, day))) return stop('already_sent', adminItems.length)

  // An event report is for LCA admins alone, so anyone else gets the queue as an observer reads it.
  const otherItems = recipients.some((r) => !r.admin) ? await loadQueue(db, { eventReports: false, automations }) : adminItems
  const siteUrl = resolveSiteUrl(env)
  const forAdmins = noticeEmail(adminItems, siteUrl, now.getTime())
  const forOthers = otherItems.length > 0 ? noticeEmail(otherItems, siteUrl, now.getTime()) : null
  const gate: MailGate | undefined = engineRulesOn() ? await openLoopGate(db, recipients.map((r) => r.email)) : undefined

  let sent = 0
  let notSent = 0
  const pause = options.pauseMs ?? SEND_INTERVAL_MS
  for (const [i, who] of recipients.entries()) {
    const message = who.admin ? forAdmins : forOthers
    if (!message) continue
    if (i > 0 && pause > 0) await new Promise((r) => setTimeout(r, pause))
    try {
      await sendEmail(env, { ...message, to: who.email }, gate)
      sent += 1
    } catch {
      notSent += 1
      console.warn(NOTICE_NOT_SENT_LOG)
    }
  }
  if (sent === 0 && notSent > 0) {
    await releaseDay(db, day, last)
    console.warn(NOTICE_NONE_TAKEN_LOG)
  }
  return { stopped: null, waiting: adminItems.length, sent, notSent }
}
