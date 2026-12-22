// test/integration/needs-attention-email.test.ts: the morning email about Needs attention, and who gets it.
//
// The run (functions/utils/admin/queueNotice.ts, which the daily-emails worker calls) and the endpoint that sets who else gets it
// (functions/api/admin/queue/recipients.ts), through the real handlers and the real worker, with every person and ticket made up:
// - recipients: every LCA admin with an address, and whoever was added by role, board seat or name, each address once; one added
//   twice, as an admin and by seat, still gets one email;
// - the email lists counts by source and the oldest few, links to /admin/needs-attention, and holds no address and no word of a
//   ticket, a report or a payout request; an event report is counted for LCA admins alone;
// - no email on an empty queue, none while email is paused (and nothing is taken for the day), and one a day however many runs;
// - a run in which no email is taken gives the day back, so the next run tries again;
// - the worker's five-minute runs of the hour after 12:10 UTC do it, once, and no other run does;
// - the endpoint: LCA admins only, with the second sign-in step; an LCA admin cannot be named or removed; roles, seats and people
//   are chosen from what the server holds; every change is logged with who and what, in words, and a change to nothing writes nothing.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts } from '../../domain/contracts'
import { LAST_SENT_KEY, RECIPIENTS_KEY } from '../../domain/admin/needsAttentionMail'
import { onRequestGet as recipientsGet, onRequestPut as recipientsPut } from '../../functions/api/admin/queue/recipients'
import { noticeDue, runNeedsAttentionNotice, type QueueNoticeEnv } from '../../functions/utils/admin/queueNotice'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettingsRead'
import worker from '../../workers/daily-emails/src/index'
import { seedMember, seedSeat } from './factories'
import { emailBehavior, emailOutbox, expectContract, invoke, resetHarness } from './harness'

const SITE = 'https://www.louisianachess.org'
const FAST = { pauseMs: 0 }
const MORNING = new Date('2026-12-21T12:00:00Z')
const NEXT_MORNING = new Date('2026-12-22T12:00:00Z')
const noticeEnv = (): QueueNoticeEnv => ({ ...(env as unknown as QueueNoticeEnv), SITE_URL: SITE })

let n = 0
const mark = () => `${++n}${crypto.randomUUID().slice(0, 5)}`

async function person(role: string, name = `Player ${mark()}`): Promise<{ id: string; email: string; name: string }> {
  const email = `player-${mark()}@example.org`
  return { id: await seedMember({ role, email, fullName: name }), email, name }
}

/** Only these LCA admins are on file. */
async function admins(count: number) {
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  const out = []
  for (let i = 0; i < count; i++) out.push(await person('lca_admin'))
  return out
}

async function ticket(opts: { subject: string; kind?: string | null; createdAt?: string }) {
  const id = `tk-na-${mark()}`
  await env.DB.prepare(
    `INSERT INTO support_tickets (id, name, email, subject, status, kind, created_at, updated_at) VALUES (?, 'Someone Private', 'private-asker@example.org', ?, 'open', ?, ?, ?)`,
  ).bind(id, opts.subject, opts.kind ?? null, opts.createdAt ?? '2026-12-14 10:00:00', opts.createdAt ?? '2026-12-14 10:00:00').run()
}

async function clubReport(clubName: string, message: string, createdAt = '2026-12-01 10:00:00') {
  const id = `club-na-${mark()}`
  await env.DB.prepare(`INSERT INTO clubs (id, name, city) VALUES (?, ?, 'Example City')`).bind(id, clubName).run()
  await env.DB.prepare(`INSERT INTO club_reports (club_id, kind, message, created_at) VALUES (?, 'suggestion', ?, ?)`).bind(id, message, createdAt).run()
}

async function setExtras(value: unknown) {
  await env.DB.prepare(`INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(RECIPIENTS_KEY, JSON.stringify(value)).run()
}
const lastSent = () => env.DB.prepare('SELECT value FROM site_settings WHERE key = ?').bind(LAST_SENT_KEY).first<{ value: string }>().then((r) => r?.value ?? null)
const auditRows = () => env.DB.prepare(`SELECT actor_id, action, target_label, detail FROM admin_audit_log WHERE action = 'needs_attention_recipients_set' ORDER BY created_at, rowid`).all<{ actor_id: string; action: string; target_label: string; detail: string }>().then((r) => r.results)
const recipientsOf = () => emailOutbox.map((m) => m.to.toLowerCase()).sort()

beforeEach(async () => {
  resetHarness()
  clearSiteSettingsCache()
  for (const t of ['automation_runs', 'support_messages', 'support_tickets', 'club_reports', 'club_rep_requests', 'admin_audit_log']) await env.DB.prepare(`DELETE FROM ${t}`).run()
  await env.DB.prepare(`DELETE FROM site_settings WHERE key LIKE 'notice.needs_attention.%' OR key = 'setting.emailPaused'`).run()
  // Every person and seat made here is made for one case: nobody keeps a role or a seat into the next.
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role != 'member'`).run()
  await env.DB.prepare(`DELETE FROM board_seat_assignments WHERE seat_id IN (SELECT id FROM board_members WHERE slug LIKE 'na-%')`).run()
  await env.DB.prepare(`DELETE FROM board_members WHERE slug LIKE 'na-%'`).run()
  emailBehavior.succeed = true
  emailBehavior.failFor = null
})

describe('the morning email: who it goes to', () => {
  it('goes to every LCA admin with an address, once each, and to nobody else by default', async () => {
    const [a, b] = await admins(2)
    await person('lca_observer')
    await person('member')
    await ticket({ subject: 'A question' })
    const done = await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)
    expect(done).toMatchObject({ stopped: null, waiting: 1, sent: 2, notSent: 0 })
    expect(recipientsOf()).toEqual([a.email, b.email].sort())
    expect(await lastSent()).toBe('2026-12-21')
  })

  it('adds whoever was chosen by role, by seat held now and by name, and sends one email to a person chosen twice', async () => {
    const [admin] = await admins(1)
    const officer = await person('lca_officer')
    await person('lca_observer')
    const holder = await person('member')
    const retired = await person('member')
    const picked = await person('member')
    const alsoSeat = await person('lca_admin')
    await seedSeat({ slug: 'na-treasurer', role: 'Treasurer' }, [holder.id, alsoSeat.id])
    const old = await seedSeat({ slug: 'na-old', role: 'Old seat' }, [retired.id])
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE seat_id = ?`).bind(old).run()
    await setExtras({ roles: ['lca_officer'], seats: ['na-treasurer', 'na-old'], members: [picked.id, alsoSeat.id] })
    await ticket({ subject: 'A question' })
    const done = await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)
    expect(done.sent).toBe(5)
    expect(recipientsOf()).toEqual([admin.email, officer.email, holder.email, picked.email, alsoSeat.email].sort())
  })

  it('leaves out a seat no longer in use, an account with no address, and an unknown role or seat in the stored row', async () => {
    const [admin] = await admins(1)
    const gone = await person('member')
    await seedSeat({ slug: 'na-off', role: 'Off seat', isActive: false }, [gone.id])
    const blank = await seedMember({ role: 'lca_officer', email: 'no-address', fullName: 'No Address' })
    await setExtras({ roles: ['lca_officer', 'lca_admin', 'club_rep'], seats: ['na-off', 'na-none'], members: [blank, 'nobody'] })
    await ticket({ subject: 'A question' })
    await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)
    expect(recipientsOf()).toEqual([admin.email])
  })
})

describe('the morning email: what it says', () => {
  it('counts by source, lists the oldest first with a link, names a club but never a ticket subject, a report or an address', async () => {
    const [admin] = await admins(1)
    await ticket({ subject: 'My secret chess question', createdAt: '2026-12-10 10:00:00' })
    await ticket({ subject: 'Payout account request from Pat Private', kind: 'payout_request', createdAt: '2026-12-12 10:00:00' })
    await clubReport('Example Knights Club', 'Their private words about the venue')
    await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)
    expect(emailOutbox).toHaveLength(1)
    const mail = emailOutbox[0]
    const text = `${mail.subject}\n${mail.text}`
    expect(mail.to).toBe(admin.email)
    expect(mail.subject).toBe('Needs attention: 3 items are waiting')
    expect(mail.text).toContain(`${SITE}/admin/needs-attention`)
    expect(mail.html).toContain(`${SITE}/admin/needs-attention`)
    for (const both of [mail.text ?? '', mail.html]) {
      expect(both).toContain('Club report: Example Knights Club')
      expect(both).toContain('Support ticket')
      expect(both).toContain('Payout account')
      for (const secret of ['My secret chess question', 'Pat Private', 'private words', 'private-asker@example.org', 'Someone Private']) expect(both).not.toContain(secret)
    }
    // The oldest first: the club report (Dec 1), the ticket (Dec 10), the payout request (Dec 12).
    const at = (s: string) => (mail.text ?? '').indexOf(s)
    expect(at('Club report: Example Knights Club')).toBeLessThan(at('Support ticket, waiting'))
    expect(at('Support ticket, waiting')).toBeLessThan(at('Payout account, waiting'))
    expect(text).toContain('waiting 20 days')
  })

  it('lists five and counts the rest', async () => {
    await admins(1)
    for (let i = 0; i < 8; i++) await ticket({ subject: `Question ${i}`, createdAt: `2026-12-0${i + 1} 10:00:00` })
    await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)
    const mail = emailOutbox[0]
    expect(mail.subject).toBe('Needs attention: 8 items are waiting')
    expect((mail.text ?? '').match(/^- /gm)).toHaveLength(5)
    expect(mail.text).toContain('Support ticket: 8')
  })

  it('counts an event report for LCA admins alone: an observer added by role is told of the others only', async () => {
    const [admin] = await admins(1)
    const observer = await person('lca_observer')
    await setExtras({ roles: ['lca_observer'], seats: [], members: [] })
    await ticket({ subject: 'About an event', kind: 'event_report' })
    await ticket({ subject: 'Plain', createdAt: '2026-12-13 10:00:00' })
    await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)
    const to = (a: string) => emailOutbox.find((m) => m.to.toLowerCase() === a)!
    expect(to(admin.email).subject).toBe('Needs attention: 2 items are waiting')
    expect(to(admin.email).text).toContain('Event report: 1')
    expect(to(observer.email).subject).toBe('Needs attention: 1 item is waiting')
    expect(to(observer.email).text).not.toContain('Event report')
  })

  it('sends nothing to an observer when an event report is all that is waiting, and still tells the admins', async () => {
    const [admin] = await admins(1)
    await person('lca_observer')
    await setExtras({ roles: ['lca_observer'], seats: [], members: [] })
    await ticket({ subject: 'About an event', kind: 'event_report' })
    const done = await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)
    expect(done).toMatchObject({ sent: 1, notSent: 0 })
    expect(recipientsOf()).toEqual([admin.email])
  })
})

describe('the morning email: when it does not go', () => {
  it('sends nothing, and takes no day, when the queue is empty', async () => {
    await admins(2)
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toEqual({ stopped: 'empty', waiting: 0, sent: 0, notSent: 0 })
    expect(emailOutbox).toHaveLength(0)
    expect(await lastSent()).toBeNull()
    // The same day, an item arrives: the next run sends.
    await ticket({ subject: 'Late' })
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toMatchObject({ stopped: null, sent: 2 })
  })

  it('sends nothing, and takes no day, while all email is paused in Site settings', async () => {
    await admins(1)
    await ticket({ subject: 'A question' })
    await env.DB.prepare(`INSERT INTO site_settings (key, value) VALUES ('setting.emailPaused', ?)`).bind(JSON.stringify({ value: 'on' })).run()
    clearSiteSettingsCache()
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toMatchObject({ stopped: 'paused', sent: 0 })
    expect(emailOutbox).toHaveLength(0)
    expect(await lastSent()).toBeNull()
    await env.DB.prepare(`DELETE FROM site_settings WHERE key = 'setting.emailPaused'`).run()
    clearSiteSettingsCache()
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toMatchObject({ stopped: null, sent: 1 })
  })

  it('sends once a day however many runs there are, and again the next morning while something waits', async () => {
    await admins(2)
    await ticket({ subject: 'A question' })
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toMatchObject({ sent: 2 })
    expect(await runNeedsAttentionNotice(noticeEnv(), new Date(MORNING.getTime() + 3_600_000), FAST)).toMatchObject({ stopped: 'already_sent', sent: 0 })
    // Two runs at once: one takes the day.
    const [x, y] = await Promise.all([runNeedsAttentionNotice(noticeEnv(), NEXT_MORNING, FAST), runNeedsAttentionNotice(noticeEnv(), NEXT_MORNING, FAST)])
    expect([x.sent, y.sent].sort()).toEqual([0, 2])
    expect(emailOutbox).toHaveLength(4)
    expect(await lastSent()).toBe('2026-12-22')
  })

  it('gives the day back when not one email was taken, so the next run tries again', async () => {
    await admins(1)
    await ticket({ subject: 'A question' })
    emailBehavior.succeed = false
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toMatchObject({ stopped: null, sent: 0, notSent: 1 })
    expect(await lastSent()).toBeNull()
    emailBehavior.succeed = true
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toMatchObject({ sent: 1 })
    expect(await lastSent()).toBe('2026-12-21')
  })

  it('keeps the day when some emails went, and does not send those again', async () => {
    const [a, b] = await admins(2)
    await ticket({ subject: 'A question' })
    emailBehavior.succeed = false
    emailBehavior.failFor = [b.email]
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toMatchObject({ sent: 1, notSent: 1 })
    expect(await lastSent()).toBe('2026-12-21')
    expect(await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)).toMatchObject({ stopped: 'already_sent' })
    expect(recipientsOf()).toEqual([a.email])
  })

  it('does not go to an address the do-not-send list holds', async () => {
    const [a, b] = await admins(2)
    await ticket({ subject: 'A question' })
    await env.DB.prepare(`INSERT INTO mail_do_not_send (address, reason) VALUES (?, 'bounce')`).bind(b.email.toLowerCase()).run().catch(async () => {
      await env.DB.prepare(`INSERT INTO mail_do_not_send (address) VALUES (?)`).bind(b.email.toLowerCase()).run()
    })
    const done = await runNeedsAttentionNotice(noticeEnv(), MORNING, FAST)
    expect(done.sent).toBe(1)
    expect(recipientsOf()).toEqual([a.email])
  })
})

describe('the daily-emails worker', () => {
  type WorkerEnv = Parameters<typeof worker.scheduled>[1]
  const runAt = (iso: string, cron: string) => worker.scheduled({ cron, scheduledTime: Date.parse(iso) } as ScheduledController, env as unknown as WorkerEnv)
  const mine = () => emailOutbox.filter((m) => m.subject.startsWith('Needs attention:'))
  const FIVE = '*/5 * * * *'
  const DAILY = '0 12 * * *'

  it('may send only in the five-minute runs from 12:10 to 13:10 UTC, by the run\'s own time', () => {
    const at = (hh: number, mm: number) => noticeDue(new Date(Date.UTC(2026, 11, 21, hh, mm)))
    expect([at(12, 5), at(12, 9)]).toEqual([false, false])
    expect([at(12, 10), at(12, 35), at(13, 9)]).toEqual([true, true, true])
    expect([at(13, 10), at(13, 30), at(0, 0), at(6, 0), at(18, 15), at(23, 55)]).toEqual([false, false, false, false, false, false])
  })

  it('sends the morning email in the five-minute run of that hour, and the runs after it the same day send none', async () => {
    const [a] = await admins(1)
    await ticket({ subject: 'A question' })
    await runAt('2026-12-21T12:10:00Z', FIVE)
    expect(mine().map((m) => m.to.toLowerCase())).toEqual([a.email])
    await runAt('2026-12-21T12:15:00Z', FIVE)
    await runAt('2026-12-21T13:05:00Z', FIVE)
    expect(mine()).toHaveLength(1)
  })

  it('does nothing in a five-minute run outside that hour, and not in the daily run, and reads nothing to find out', async () => {
    await admins(1)
    await ticket({ subject: 'A question' })
    await runAt('2026-12-21T09:00:00Z', FIVE)
    await runAt('2026-12-21T13:10:00Z', FIVE)
    await runAt('2026-12-21T12:00:00Z', DAILY)
    expect(mine()).toHaveLength(0)
    expect(await lastSent()).toBeNull()
  })
})

describe('GET and PUT /api/admin/queue/recipients', () => {
  it('lets in an LCA admin with the second step, and nobody else', async () => {
    const [admin] = await admins(1)
    const observer = await person('lca_observer')
    const officer = await person('lca_officer')
    const member = await person('member')
    const ok = await invoke(recipientsGet, { as: admin.id })
    expect(ok.status).toBe(200)
    for (const who of [observer.id, officer.id, member.id]) {
      expect((await invoke(recipientsGet, { as: who })).status, 'GET').toBe(403)
      expect((await invoke(recipientsPut, { method: 'PUT', as: who, body: { roles: ['lca_officer'], seats: [], members: [] } })).status, 'PUT').toBe(403)
    }
    expect((await invoke(recipientsGet)).status).toBe(401)
    expect((await invoke(recipientsPut, { method: 'PUT', body: { roles: [], seats: [], members: [] } })).status).toBe(401)
    expect((await invoke(recipientsGet, { as: admin.id, aal: 'aal1' })).status).toBe(403)
    expect((await invoke(recipientsPut, { method: 'PUT', as: admin.id, aal: 'aal1', body: { roles: ['lca_officer'], seats: [], members: [] } })).status).toBe(403)
    expect(await env.DB.prepare('SELECT 1 FROM site_settings WHERE key = ?').bind(RECIPIENTS_KEY).first()).toBeNull()
  })

  it('reads the page to its contract, naming no address, with the admins counted and the choices offered', async () => {
    const [admin] = await admins(2)
    const picked = await person('member', 'Pat Picked')
    await seedSeat({ slug: 'na-sec', role: 'Secretary' })
    await setExtras({ roles: ['lca_officer'], seats: ['na-sec'], members: [picked.id] })
    const res = await invoke(recipientsGet, { as: admin.id })
    const body = await expectContract(res, contracts['admin/queue/recipients'].GET.response)
    expect(body).toMatchObject({ admins: 2, people: 3, roles: [{ value: 'lca_officer' }], seats: [{ slug: 'na-sec', label: 'Secretary' }], members: [{ id: picked.id, name: 'Pat Picked' }] })
    expect(body.options.roles.map((r) => r.value)).toEqual(['lca_officer', 'lca_observer'])
    expect(JSON.stringify(body)).not.toContain('@')
  })

  it('sets the extras from lists the server holds, logs the change in words, and a repeat writes and logs nothing', async () => {
    const [admin] = await admins(1)
    const picked = await person('member', 'Pat Picked')
    await seedSeat({ slug: 'na-sec', role: 'Secretary' })
    const put = (body: unknown, as = admin.id) => invoke(recipientsPut, { method: 'PUT', as, body })
    const res = await put({ roles: ['lca_observer'], seats: ['na-sec'], members: [picked.id] })
    const body = await expectContract(res, contracts['admin/queue/recipients'].PUT.response)
    expect(body).toMatchObject({ admins: 1, people: 2 })
    const rows = await auditRows()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: admin.id, target_label: 'Needs attention email' })
    expect(JSON.parse(rows[0].detail)).toEqual({ added: ['LCA Observers', 'Secretary seat', 'Pat Picked'], removed: [] })
    expect(rows[0].detail).not.toContain('@')
    // The same again: nothing written, nothing logged.
    await put({ roles: ['lca_observer'], seats: ['na-sec'], members: [picked.id] })
    expect(await auditRows()).toHaveLength(1)
    // Taking some away is logged as removed.
    await put({ roles: [], seats: ['na-sec'], members: [] })
    const after = await auditRows()
    expect(after).toHaveLength(2)
    expect(JSON.parse(after[1].detail)).toEqual({ added: [], removed: ['LCA Observers', 'Pat Picked'] })
    expect(JSON.parse((await env.DB.prepare('SELECT value FROM site_settings WHERE key = ?').bind(RECIPIENTS_KEY).first<{ value: string }>())!.value)).toEqual({ roles: [], seats: ['na-sec'], members: [] })
  })

  it('refuses an LCA admin by role, any other role, an unknown seat, an unknown or addressless person and too many, and changes nothing', async () => {
    const [admin] = await admins(1)
    const blank = await seedMember({ role: 'member', email: 'no-address', fullName: 'No Address' })
    const put = (body: unknown) => invoke(recipientsPut, { method: 'PUT', as: admin.id, body })
    expect((await put({ roles: ['lca_admin'], seats: [], members: [] })).status).toBe(400)
    expect((await put({ roles: ['club_rep'], seats: [], members: [] })).status).toBe(400)
    expect((await put({ roles: [], seats: ['no-such-seat'], members: [] })).status).toBe(400)
    expect((await put({ roles: [], seats: [], members: ['no-such-member'] })).status).toBe(400)
    expect((await put({ roles: [], seats: [], members: [blank] })).status).toBe(400)
    expect((await put({ roles: [], seats: [], members: Array.from({ length: 31 }, (_, i) => `m${i}`) })).status).toBe(400)
    expect((await put({ roles: 'lca_officer' })).status).toBe(400)
    expect(await env.DB.prepare('SELECT 1 FROM site_settings WHERE key = ?').bind(RECIPIENTS_KEY).first()).toBeNull()
    expect(await auditRows()).toHaveLength(0)
  })

  it('cannot take an LCA admin off: the admins are counted whatever is stored', async () => {
    const [admin] = await admins(2)
    await invoke(recipientsPut, { method: 'PUT', as: admin.id, body: { roles: [], seats: [], members: [] } })
    const body = await expectContract(await invoke(recipientsGet, { as: admin.id }), contracts['admin/queue/recipients'].GET.response)
    expect(body.admins).toBe(2)
    expect(body.people).toBe(2)
  })
})
