// test/integration/contracts/admin-home.test.ts
// The admin home's server half (WS08, adminHome): the merged Needs attention queue, the automations' health and
// the counts for WS13's Admin row, each to its contract through the real handlers. Everything here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestGet as automationsGet } from '../../../functions/api/admin/automations'
import { onRequestPost as seenPost } from '../../../functions/api/admin/automations/[id]/seen'
import { onRequestGet as queueGet } from '../../../functions/api/admin/queue'
import { onRequestGet as summaryGet } from '../../../functions/api/admin/summary'
import { seedAdmin, seedClub, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

let n = 0
async function ticket(opts: { kind?: string | null; seat?: boolean; status?: string; subject?: string; createdAt?: string }) {
  const id = `tk-home-${++n}`
  await env.DB.prepare(
    `INSERT INTO support_tickets (id, name, email, subject, status, kind, about_id, created_at, updated_at)
     VALUES (?, 'Someone', 'someone@sample.test.lca', ?, ?, ?, NULL, ?, ?)`,
  ).bind(id, opts.subject ?? `Ticket ${id}`, opts.status ?? 'open', opts.kind ?? null, opts.createdAt ?? '2026-12-01 10:00:00', opts.createdAt ?? '2026-12-01 10:00:00').run()
  return id
}

async function run(job: string, outcome: string, startedAt: string, detail: string | null = null, seen = false) {
  const row = await env.DB.prepare(
    `INSERT INTO automation_runs (job, started_at, finished_at, outcome, detail, seen_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(job, startedAt, startedAt, outcome, detail, seen ? startedAt : null).first<{ id: number }>()
  return row!.id
}

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM automation_runs').run()
  await env.DB.prepare('DELETE FROM support_messages').run()
  await env.DB.prepare('DELETE FROM support_tickets').run()
  await env.DB.prepare('DELETE FROM club_reports').run()
  await env.DB.prepare('DELETE FROM club_rep_requests').run()
})

describe('GET /api/admin/queue', () => {
  it('lists each ticket once, under its own source, oldest first', async () => {
    const admin = await seedAdmin()
    await ticket({ subject: 'Plain', createdAt: '2026-12-03 10:00:00' })
    await ticket({ kind: 'listing_report', createdAt: '2026-12-01 10:00:00' })
    await ticket({ kind: 'event_report', createdAt: '2026-12-02 10:00:00' })
    await ticket({ kind: 'payout_request', createdAt: '2026-12-04 10:00:00' })
    await ticket({ subject: 'Closed', status: 'resolved' })
    const body = await expectContract(await invoke(queueGet, { as: admin }), contracts['admin/queue'].GET.response)
    expect(body.total).toBe(4)
    expect(body.items.map((i) => i.kind)).toEqual(['listing_report', 'event_report', 'support', 'payout_request'])
    expect(body.counts).toMatchObject({ support: 1, listing_report: 1, event_report: 1, payout_request: 1 })
  })

  it('keeps event reports for LCA admins alone', async () => {
    await ticket({ kind: 'event_report' })
    await ticket({ subject: 'Plain' })
    const observer = await seedMember({ role: 'lca_observer' })
    const body = await expectContract(await invoke(queueGet, { as: observer }), contracts['admin/queue'].GET.response)
    expect(body.items.map((i) => i.kind)).toEqual(['support'])
  })

  it('separates the board inbox, and lists club reports only after 14 days and open rep requests', async () => {
    const admin = await seedAdmin()
    const seat = await env.DB.prepare('SELECT id FROM board_members LIMIT 1').first<{ id: string }>()
    if (seat) await env.DB.prepare('INSERT INTO support_tickets (id, name, email, subject, seat_id) VALUES (?, ?, ?, ?, ?)').bind('tk-home-seat', 'A', 'a@sample.test.lca', 'For the board', seat.id).run()
    const club = await seedClub({ name: 'Home Club' })
    await env.DB.prepare("INSERT INTO club_reports (club_id, kind, message, created_at) VALUES (?, 'suggestion', 'Old note', datetime('now', '-20 days'))").bind(club).run()
    await env.DB.prepare("INSERT INTO club_reports (club_id, kind, message, created_at) VALUES (?, 'suggestion', 'New note', datetime('now', '-2 days'))").bind(club).run()
    const asker = await seedMember()
    await env.DB.prepare("INSERT INTO club_rep_requests (club_id, member_id, connection) VALUES (?, ?, 'runs_it')").bind(club, asker).run()
    const body = await expectContract(await invoke(queueGet, { as: admin }), contracts['admin/queue'].GET.response)
    expect(body.counts.club_report).toBe(1)
    expect(body.counts.rep_request).toBe(1)
    expect(body.counts.board_ticket).toBe(seat ? 1 : 0)
    expect(JSON.stringify(body)).not.toContain('@')
  })

  it('lists a failed run until it is seen, and a missed one', async () => {
    const admin = await seedAdmin()
    await run('five_minute:group_email_later', 'failed', '2026-12-05 06:00:00', 'Sending stopped')
    await run('club_monthly_check', 'ok', '2026-01-05 06:00:00')
    const body = await expectContract(await invoke(queueGet, { as: admin }), contracts['admin/queue'].GET.response)
    expect(body.counts.automation_failure).toBe(2)
  })

  it('refuses a member, and a signed-out caller', async () => {
    await expectContract(await invoke(queueGet, { as: await seedMember() }), errorBodySchema)
    await expectContract(await invoke(queueGet), errorBodySchema)
  })
})

describe('GET /api/admin/automations and its Mark seen', () => {
  it('answers one row per job with its last run, and marks a failure seen once, with an audit row', async () => {
    const admin = await seedAdmin()
    await run('clearinghouse_sync', 'ok', '2026-12-05 05:00:00')
    await run('daily:emails', 'partial', '2026-12-04 06:00:00', '41 sent, 2 failed')
    const id = await run('daily:emails', 'failed', '2026-12-05 06:00:00', '41 sent, 2 failed to [address]')
    const before = await expectContract(await invoke(automationsGet, { as: admin }), contracts['admin/automations'].GET.response)
    expect(before.jobs).toHaveLength(2)
    expect(before.needLook).toBe(1)
    expect(before.jobs[0]).toMatchObject({ job: 'daily:emails', outcome: 'failed', needsLook: true, seen: false })

    const seen = await invoke(seenPost, { method: 'POST', as: admin, params: { id: String(id) }, body: {} })
    expect(seen.status).toBe(200)
    await expectContract(seen, contracts['admin/automations/[id]/seen'].POST.response)
    await invoke(seenPost, { method: 'POST', as: admin, params: { id: String(id) }, body: {} })
    const after = await expectContract(await invoke(automationsGet, { as: admin }), contracts['admin/automations'].GET.response)
    expect(after.needLook).toBe(0)
    const audits = await env.DB.prepare("SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'automation_seen' AND actor_id = ?").bind(admin).first<{ c: number }>()
    expect(audits?.c).toBe(1)
  })

  it('reads a job past its expected interval as missed', async () => {
    const admin = await seedAdmin()
    await run('club_monthly_check', 'ok', '2026-01-05 06:00:00')
    const body = await expectContract(await invoke(automationsGet, { as: admin }), contracts['admin/automations'].GET.response)
    expect(body.jobs[0]).toMatchObject({ outcome: 'missed', needsLook: true })
  })

  it('refuses Mark seen to a view-only role and answers 404 for no such run', async () => {
    const observer = await seedMember({ role: 'lca_observer' })
    const id = await run('clearinghouse_sync', 'failed', '2026-12-05 05:00:00')
    expect((await invoke(seenPost, { method: 'POST', as: observer, params: { id: String(id) }, body: {} })).status).toBe(403)
    const admin = await seedAdmin()
    expect((await invoke(seenPost, { method: 'POST', as: admin, params: { id: '999999' }, body: {} })).status).toBe(404)
  })
})

describe('GET /api/admin/summary', () => {
  it('counts the queue and the automations needing a look, for an admin with a second factor only', async () => {
    const admin = await seedAdmin()
    await ticket({})
    await run('clearinghouse_sync', 'failed', '2026-12-05 05:00:00')
    const body = await expectContract(await invoke(summaryGet, { as: admin }), contracts['admin/summary'].GET.response)
    expect(body).toEqual({ needsAttention: 2, automationsNeedLook: 1 })
    const noSecondFactor = await invoke(summaryGet, { as: admin, aal: 'aal1' })
    expect(noSecondFactor.status).toBe(403)
    expect((await invoke(summaryGet, { as: await seedMember({ role: 'lca_observer' }) })).status).toBe(403)
    expect((await invoke(summaryGet)).status).toBe(401)
  })

  it('sends no cache header that a shared cache could keep', async () => {
    const admin = await seedAdmin()
    const res = await invoke(summaryGet, { as: admin })
    expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
  })
})
