// test/integration/contracts/control-room.test.ts
//
// The control room's read (controlRoom) on D1, through the real handler and the two reads behind it:
// - the address answers 404 while the switch is off, whoever asks, and with it on lets in an LCA admin with the second
//   sign-in step and the roles that look only, and nobody else;
// - the answer keeps its contract and carries no name and no address;
// - each health check reads ok, warn or bad from the rows that decide it, names when the trouble began and how to fix
//   it, and a check with nothing to read is unknown and never counted as trouble;
// - the wellness numbers count what they say they count, at a fixed moment.
// Every person, address, event and time here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { HEALTH_CHECK_IDS, type HealthCheckId } from '../../../domain/contracts/controlRoom'
import { onRequestGet as controlRoomGet, onRequestPost as controlRoomPost } from '../../../functions/api/admin/control-room'
import { clearSiteSettingsCache, settingKey } from '../../../functions/utils/siteSettingsRead'
import { HOLDER_ROLE_WORDS, loadAdminHolders } from '../../../functions/utils/admin/adminHolders'
import { loadHealth, loadWellness, NOT_READ, overallOf, stored } from '../../../functions/utils/admin/controlRoom'
import { laggingDb } from '../clubTables'
import { seedAdmin, seedClub, seedMember, seedRegistration, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ on: false, jobs: false, wellness: false }))
vi.mock('../../../functions/utils/admin/controlRoomSwitch', () => ({
  PAUSES_ON: false,
  SCHEDULED_CHANGES_ON: false,
  get WELLNESS_VIEW_ON() {
    return flags.wellness
  },
  get JOB_RUNS_ON() {
    return flags.jobs
  },
  get CONTROL_ROOM_ON() {
    return flags.on
  },
}))

const NOW = Date.parse('2026-12-20T12:00:00Z')
const HOUR = 3_600_000
const DAY = 24 * HOUR
const ago = (ms: number) => stored(NOW - ms)
const dayAgo = (days: number) => ago(days * DAY).slice(0, 10)

let n = 0
const id = (prefix: string) => `${prefix}-cr-${++n}`

beforeEach(async () => {
  resetHarness()
  flags.on = false
  flags.jobs = false
  flags.wellness = false
  clearSiteSettingsCache()
  for (const table of ['automation_runs', 'mail_archive', 'mail_retries', 'mail_do_not_send', 'stripe_events', 'email_campaign_recipients', 'email_campaigns', 'facebook_feed_cache', 'instagram_feed_cache', 'support_messages', 'support_tickets', 'registrations', 'payments', 'site_settings']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
  await env.DB.prepare('UPDATE members SET uscf_checked_at = NULL').run()
})

const checkOf = async (which: HealthCheckId) => (await loadHealth(env.DB, NOW)).checks.find((c) => c.id === which)!

async function run(job: string, outcome: string, startedAt: string, seen = false) {
  await env.DB.prepare('INSERT INTO automation_runs (job, started_at, finished_at, outcome, seen_at) VALUES (?, ?, ?, ?, ?)').bind(job, startedAt, startedAt, outcome, seen ? startedAt : null).run()
}
const feed = (table: string, cachedAt: string | null) => env.DB.prepare(`INSERT INTO ${table} (id, posts_json, cached_at) VALUES (1, '[]', ?)`).bind(cachedAt).run()

async function campaign(sent: number, failed: number, at: string) {
  const campaignId = id('camp')
  await env.DB.prepare(`INSERT INTO email_campaigns (id, subject, body_html, filter_json) VALUES (?, 'Made up', '<p>x</p>', '{}')`).bind(campaignId).run()
  for (let i = 0; i < sent + failed; i++) {
    await env.DB.prepare('INSERT INTO email_campaign_recipients (id, campaign_id, email, status, sent_at, claimed_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id('rcp'), campaignId, `r${n}@sample.test.lca`, i < sent ? 'sent' : 'failed', i < sent ? at : null, at).run()
  }
}
const bounce = (at: string) => env.DB.prepare(`INSERT INTO mail_do_not_send (address, reason, created_at) VALUES (?, 'bounce', ?)`).bind(`${id('b')}@sample.test.lca`, at).run()
const letter = (at: string, forward = 'sent') => env.DB.prepare('INSERT INTO mail_archive (id, received_at, forward_status) VALUES (?, ?, ?)').bind(id('ml'), at, forward).run()
const notice = (at: string) => env.DB.prepare(`INSERT INTO stripe_events (id, type, received_at) VALUES (?, 'checkout.session.completed', ?)`).bind(id('evt'), at).run()

/** A card checkout on a tournament entry, begun at `at` and not confirmed. */
async function checkout(at: string, opts: { status?: string; entryPaid?: boolean } = {}) {
  const member = await seedMember()
  const tournament = await seedTournament({ date: '2027-03-06' })
  const entry = await seedRegistration({ tournamentId: tournament, memberId: member, paymentStatus: opts.entryPaid ? 'paid' : 'pending' })
  await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status, created_at, checkout_at, stripe_session_id) VALUES (?, ?, 25, 'tournament', ?, ?, ?, ?, ?)`)
    .bind(id('pay'), member, entry, opts.status ?? 'pending', at, at, id('cs')).run()
}

describe('GET /api/admin/control-room', () => {
  it('answers 404 while the switch is off, whoever asks', async () => {
    const admin = await seedAdmin()
    expect((await invoke(controlRoomGet)).status).toBe(404)
    expect((await invoke(controlRoomGet, { as: admin })).status).toBe(404)
  })

  it('with the switch on, lets in an admin with the second sign-in step and the roles that look only', async () => {
    flags.on = true
    const admin = await seedAdmin()
    expect((await invoke(controlRoomGet)).status).toBe(401)
    expect((await invoke(controlRoomGet, { as: await seedMember() })).status).toBe(403)
    expect((await invoke(controlRoomGet, { as: await seedMember({ role: 'tournament_director' }) })).status).toBe(403)
    expect((await invoke(controlRoomGet, { as: admin, aal: 'aal1' })).status).toBe(403)
    expect((await invoke(controlRoomGet, { as: admin })).status).toBe(200)
    expect((await invoke(controlRoomGet, { as: await seedMember({ role: 'lca_observer' }) })).status).toBe(200)
  })

  it('keeps its contract, is never cached, and carries no name and no address', async () => {
    flags.on = true
    const admin = await seedAdmin()
    const named = await seedMember({ fullName: 'Madeup Personname', email: 'madeup.person@sample.test.lca' })
    const tournament = await seedTournament({ name: 'Made Up Open', date: '2099-01-09', maxPlayers: 40 })
    await seedRegistration({ tournamentId: tournament, memberId: named })
    await env.DB.prepare(`INSERT INTO support_tickets (id, name, email, subject) VALUES (?, 'Madeup Personname', 'madeup.person@sample.test.lca', 'A question')`).bind(id('tk')).run()
    await run('club_report_clock', 'failed', stored(Date.now() - HOUR))
    const answer = await invoke(controlRoomGet, { as: admin })
    expect(answer.response.headers.get('Cache-Control')).toBe('private, no-store')
    const body = await expectContract(answer, contracts['admin/control-room'].GET.response)
    expect(body.health.checks.map((c) => c.id)).toEqual([...HEALTH_CHECK_IDS])
    expect(body.wellness.events.find((e) => e.id === tournament)).toMatchObject({ name: 'Made Up Open', entries: 1, paid: 1, capacity: 40 })
    expect(body.controls.pauses).toEqual([expect.objectContaining({ name: 'emailPaused', paused: false, visitorWords: null, changedAt: null })])
    // Who holds admin is for the LCA admin: it names the admins and nobody else, and never an address.
    expect(body.controls.holders!.map((h) => h.id)).toContain(admin)
    expect(body.controls.holders!.every((h) => h.secondStep === null)).toBe(true)
    const text = JSON.stringify(body)
    expect(text).not.toContain('Personname')
    expect(text).not.toContain('@')
  })
})

describe('POST /api/admin/control-room', () => {
  it('keeps its contract for a run by hand (test/integration/job-runs.test.ts holds who may and what a run does)', async () => {
    flags.on = true
    flags.jobs = true
    const answer = await invoke(controlRoomPost, { method: 'POST', as: await seedAdmin(), body: { action: 'run_job', job: 'daily:membership_expiry' } })
    const body = await expectContract(answer, contracts['admin/control-room'].POST.response)
    expect(body.outcome).toBe('ok')
  })
})

describe('who holds admin', () => {
  it('is not sent to a role that looks only', async () => {
    flags.on = true
    await seedMember({ role: 'lca_admin', fullName: 'Madeup Adminname' })
    const body = await expectContract(await invoke(controlRoomGet, { as: await seedMember({ role: 'lca_observer' }) }), contracts['admin/control-room'].GET.response)
    expect(body.controls.holders).toBeNull()
    expect(JSON.stringify(body)).not.toContain('Adminname')
  })

  it('lists admins first, then the roles that look only, each with the second sign-in step as the sign-in service says', async () => {
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role IN ('lca_admin', 'lca_observer', 'lca_officer')`).run()
    const withStep = await seedMember({ role: 'lca_admin', fullName: 'B Admin' })
    const without = await seedMember({ role: 'lca_admin', fullName: 'A Admin' })
    const watcher = await seedMember({ role: 'lca_observer', fullName: 'A Watcher' })
    const officer = await seedMember({ role: 'lca_officer', fullName: 'B Officer' })
    await seedMember({ role: 'tournament_director', fullName: 'Not Listed' })
    const asked: string[] = []
    const holders = await loadAdminHolders(env.DB, async (id) => {
      asked.push(id)
      return id === withStep ? true : id === without ? false : null
    })
    expect(holders).toEqual([
      { id: without, name: 'A Admin', role: HOLDER_ROLE_WORDS.lca_admin, canChange: true, secondStep: false },
      { id: withStep, name: 'B Admin', role: HOLDER_ROLE_WORDS.lca_admin, canChange: true, secondStep: true },
      { id: watcher, name: 'A Watcher', role: HOLDER_ROLE_WORDS.lca_observer, canChange: false, secondStep: null },
      { id: officer, name: 'B Officer', role: HOLDER_ROLE_WORDS.lca_officer, canChange: false, secondStep: null },
    ])
    expect(asked.sort()).toEqual([officer, watcher, withStep, without].sort())
  })
})

describe('the health checks', () => {
  it('with nothing to read, nothing is counted as trouble', async () => {
    const health = await loadHealth(env.DB, NOW)
    expect(health.overall).toBe('ok')
    expect(health.needLook).toBe(0)
    expect(health.checks.find((c) => c.id === 'database')).toMatchObject({ state: 'ok', group: 'core', since: null, fix: [] })
    for (const which of ['jobs', 'facebook', 'mail_archive', 'payments', 'sign_in', 'us_chess'] as const) {
      expect(health.checks.find((c) => c.id === which), which).toMatchObject({ state: 'unknown', since: null, fix: [] })
    }
    expect(health.checks.find((c) => c.id === 'email')).toMatchObject({ state: 'ok' })
  })

  it('a check that cannot be read is unknown, and the rest still answer', async () => {
    await feed('facebook_feed_cache', ago(HOUR))
    const health = await loadHealth(laggingDb({ name: 'mail_archive', kind: 'table' }), NOW)
    expect(health.checks.find((c) => c.id === 'mail_archive')).toMatchObject({ state: 'unknown', summary: NOT_READ })
    expect(health.checks.find((c) => c.id === 'facebook')).toMatchObject({ state: 'ok' })
    expect(health.limits.map((l) => l.id)).not.toContain('mail_archive_bytes')
  })

  it('scheduled jobs: ok when each ran, bad with a failed run until it is seen, warn for a missed one', async () => {
    await run('club_report_clock', 'ok', ago(6 * HOUR))
    expect(await checkOf('jobs')).toMatchObject({ state: 'ok', summary: '1 job ran as expected.' })
    await run('clearinghouse_sync', 'failed', ago(2 * HOUR))
    const failed = await checkOf('jobs')
    expect(failed).toMatchObject({ state: 'bad', since: ago(2 * HOUR) })
    expect(failed.summary).toBe('1 job needs a look: Gulf South event sync.')
    expect(failed.fix.length).toBeGreaterThan(0)
    await env.DB.prepare(`UPDATE automation_runs SET seen_at = started_at WHERE job = 'clearinghouse_sync'`).run()
    expect((await checkOf('jobs')).state).toBe('ok')
    await run('club_monthly_check', 'ok', ago(40 * DAY))
    expect(await checkOf('jobs')).toMatchObject({ state: 'warn', since: ago(40 * DAY) })
  })

  it.each([
    [2, 'ok', false],
    [30, 'warn', true],
    [80, 'bad', true],
  ] as const)('Facebook: a saved copy %i hours old reads %s', async (hours, state, open) => {
    await feed('facebook_feed_cache', ago(hours * HOUR))
    const found = await checkOf('facebook')
    expect(found.state).toBe(state)
    expect(found.since).toBe(open ? ago(hours * HOUR) : null)
    expect(found.fix.length > 0).toBe(open)
  })

  it('Instagram reads as turned off while its setting is off, whatever is saved', async () => {
    await feed('instagram_feed_cache', ago(200 * HOUR))
    expect(await checkOf('instagram')).toMatchObject({ state: 'unknown', summary: 'Instagram posts are turned off in Site settings.' })
  })

  it('email: counts the week, warns past the bounce share, and warns when a message has waited a day to be sent again', async () => {
    await campaign(60, 1, ago(2 * DAY))
    await campaign(5, 0, ago(9 * DAY))
    await bounce(ago(DAY))
    await bounce(ago(20 * DAY))
    expect(await checkOf('email')).toMatchObject({ state: 'ok', summary: '60 sent in group email this week, 1 failed, 1 address bounced.' })
    await bounce(ago(DAY))
    const bounced = await checkOf('email')
    expect(bounced).toMatchObject({ state: 'warn', since: ago(7 * DAY) })
    expect(bounced.summary).toContain("More than 2% of this week's group email bounced.")

    await env.DB.prepare('DELETE FROM mail_do_not_send').run()
    const retry = (at: string) => env.DB.prepare(`INSERT INTO mail_retries (id, kind, to_address, subject, html, next_at, created_at) VALUES (?, 'receipt', 'x@sample.test.lca', 'Made up', '<p>x</p>', ?, ?)`).bind(id('rt'), at, at).run()
    await retry(ago(2 * HOUR))
    expect((await checkOf('email')).state).toBe('ok')
    await retry(ago(30 * HOUR))
    const waiting = await checkOf('email')
    expect(waiting).toMatchObject({ state: 'warn', since: ago(30 * HOUR) })
    expect(waiting.summary).toContain('2 messages are still waiting to be sent again.')
    expect(JSON.stringify(waiting)).not.toContain('@')
  })

  it('email says so when newsletter and group email is paused', async () => {
    expect((await checkOf('email')).summary).not.toContain('paused')
    await env.DB.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)').bind(settingKey('emailPaused'), JSON.stringify({ value: 'on' })).run()
    clearSiteSettingsCache()
    expect((await checkOf('email')).summary).toContain('Newsletter and group email is paused in Site settings.')
  })

  it('mail archive: ok with letters filed, warn when one this week was not passed on', async () => {
    await letter(ago(3 * HOUR))
    await letter(ago(10 * DAY), 'failed')
    expect(await checkOf('mail_archive')).toMatchObject({ state: 'ok', summary: 'Last letter filed 3 hours ago.' })
    await letter(ago(2 * DAY), 'failed')
    expect(await checkOf('mail_archive')).toMatchObject({ state: 'warn', since: ago(2 * DAY) })
  })

  it('payments: warns only when a checkout is unconfirmed and no notice has come since it began', async () => {
    await notice(ago(5 * HOUR))
    expect(await checkOf('payments')).toMatchObject({ state: 'ok', summary: 'Last notice from the payment company 5 hours ago.' })
    await checkout(ago(10 * 60_000))
    expect((await checkOf('payments')).state).toBe('ok')
    await checkout(ago(8 * HOUR))
    expect((await checkOf('payments')).state).toBe('ok')
    await checkout(ago(2 * HOUR))
    const found = await checkOf('payments')
    expect(found).toMatchObject({ state: 'warn', since: ago(8 * HOUR) })
    expect(found.summary).toContain('2 checkouts are unconfirmed and no notice has come since.')
    await notice(ago(HOUR))
    expect((await checkOf('payments')).state).toBe('ok')
  })

  it('US Chess lookups: ok within a week of the last one, warn after', async () => {
    const member = await seedMember()
    const set = (at: string) => env.DB.prepare('UPDATE members SET uscf_checked_at = ? WHERE id = ?').bind(at, member).run()
    await set(ago(2 * DAY))
    expect(await checkOf('us_chess')).toMatchObject({ state: 'ok', summary: 'Last US Chess lookup 2 days ago.' })
    await set(ago(9 * DAY))
    expect(await checkOf('us_chess')).toMatchObject({ state: 'warn', since: ago(9 * DAY) })
  })

  it('the overall line is the worst check, and unknown never counts', async () => {
    expect(overallOf([{ state: 'ok' }, { state: 'unknown' }])).toEqual({ overall: 'ok', needLook: 0 })
    expect(overallOf([{ state: 'warn' }, { state: 'unknown' }, { state: 'warn' }])).toEqual({ overall: 'warn', needLook: 2 })
    expect(overallOf([{ state: 'warn' }, { state: 'bad' }])).toEqual({ overall: 'bad', needLook: 2 })
    await feed('facebook_feed_cache', ago(80 * HOUR))
    await letter(ago(DAY), 'failed')
    expect(await loadHealth(env.DB, NOW)).toMatchObject({ overall: 'bad', needLook: 2 })
  })

  it('measures the mail archive and the emails sent today', async () => {
    await env.DB.prepare('INSERT INTO mail_archive (id, received_at, size) VALUES (?, ?, 1500), (?, ?, 500)').bind(id('ml'), ago(DAY), id('ml'), ago(2 * DAY)).run()
    await campaign(3, 1, ago(2 * HOUR))
    await campaign(4, 0, ago(2 * DAY))
    const limits = (await loadHealth(env.DB, NOW)).limits
    expect(limits.find((l) => l.id === 'mail_archive_bytes')).toMatchObject({ unit: 'bytes', used: 2000, limit: null })
    expect(limits.find((l) => l.id === 'emails_today')).toMatchObject({ unit: 'count', used: 3 })
  })
})

describe('the wellness numbers', () => {
  it('memberships: active, paid, lapsed and lapsing, with twelve weeks oldest first', async () => {
    const before = (await loadWellness(env.DB, NOW)).memberships
    const member = async (status: string, expiry: string | null) => {
      const who = await seedMember({ membershipStatus: status })
      await env.DB.prepare('UPDATE members SET membership_expiry = ? WHERE id = ?').bind(expiry, who).run()
      return who
    }
    const current = await member('active', '2027-06-30')
    await member('active', dayAgo(-10))
    await member('active', null)
    await member('active', dayAgo(5))
    await member('expired', dayAgo(20))
    await member('expired', dayAgo(50))
    await member('expired', dayAgo(200))
    const pay = (type: string, status: string, at: string) => env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status, created_at) VALUES (?, ?, 20, ?, 'made-up', ?, ?)`).bind(id('pay'), current, type, status, at).run()
    await pay('membership', 'completed', ago(3 * DAY))
    await pay('membership', 'completed', ago(45 * DAY))
    await pay('membership', 'pending', ago(2 * DAY))
    await pay('donation', 'completed', ago(2 * DAY))
    await pay('membership', 'completed', ago(120 * DAY))

    const after = (await loadWellness(env.DB, NOW)).memberships
    expect(after.active - before.active).toBe(3)
    expect(after.lapsing30 - before.lapsing30).toBe(1)
    expect(after.lapsed30 - before.lapsed30).toBe(2)
    expect(after.paid30 - before.paid30).toBe(1)
    expect(after.weeks).toHaveLength(12)
    expect(after.weeks[0].start).toBe(dayAgo(83))
    expect(after.weeks[11].start).toBe(dayAgo(6))
    const sum = (key: 'paid' | 'lapsed') => after.weeks.reduce((t, w) => t + w[key], 0) - before.weeks.reduce((t, w) => t + w[key], 0)
    expect(sum('paid')).toBe(2)
    expect(sum('lapsed')).toBe(3)
    expect(after.weeks[11].paid - before.weeks[11].paid).toBe(1)
  })

  it('the fuller view counts joins and renewals apart and failed payments, and is left out while its switch is off', async () => {
    const plain = await loadWellness(env.DB, NOW)
    expect(plain.memberships).not.toHaveProperty('joined30')
    expect(plain).not.toHaveProperty('failedPayments')

    flags.wellness = true
    const before = await loadWellness(env.DB, NOW)
    const pay = (member: string, type: string, status: string, at: string) => env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status, created_at) VALUES (?, ?, 20, ?, 'made-up', ?, ?)`).bind(id('pay'), member, type, status, at).run()
    const fresh = await seedMember()
    const returning = await seedMember()
    const twice = await seedMember()
    await pay(fresh, 'membership', 'completed', ago(3 * DAY))
    await pay(returning, 'membership', 'completed', ago(400 * DAY))
    await pay(returning, 'membership', 'completed', ago(5 * DAY))
    // Two payments in the window by someone new: the first is the join, the second a renewal.
    await pay(twice, 'membership', 'completed', ago(20 * DAY))
    await pay(twice, 'membership', 'completed', ago(2 * DAY))
    // A failed attempt before a join does not make the join a renewal.
    const retried = await seedMember()
    await pay(retried, 'membership', 'failed', ago(6 * DAY))
    await pay(retried, 'membership', 'completed', ago(6 * DAY))
    await pay(fresh, 'tournament', 'failed', ago(40 * DAY))
    await pay(fresh, 'tournament', 'failed', ago(DAY))

    const after = await loadWellness(env.DB, NOW)
    expect(after.memberships.paid30 - before.memberships.paid30).toBe(5)
    expect(after.memberships.joined30! - before.memberships.joined30!).toBe(3)
    expect(after.memberships.renewed30! - before.memberships.renewed30!).toBe(2)
    expect(after.memberships.joined30! + after.memberships.renewed30!).toBe(after.memberships.paid30)
    expect(after.failedPayments!.count - before.failedPayments!.count).toBe(2)
    expect(after.failedPayments!.latestAt).toBe(ago(DAY))
  })

  it('events: the coming visible events, soonest first, with entries that still stand', async () => {
    await env.DB.prepare(`UPDATE tournaments SET status = 'completed'`).run()
    const later = await seedTournament({ name: 'Later Open', date: '2027-02-06', maxPlayers: 60 })
    const sooner = await seedTournament({ name: 'Sooner Open', date: '2027-01-09' })
    await seedTournament({ name: 'Hidden', date: '2027-01-02', isVisible: false })
    await seedTournament({ name: 'Past', date: '2026-11-07' })
    const entry = async (paymentStatus: 'paid' | 'pending', change?: string) => {
      const reg = await seedRegistration({ tournamentId: later, memberId: await seedMember(), paymentStatus })
      if (change) await env.DB.prepare(`UPDATE registrations SET ${change} = ? WHERE id = ?`).bind(ago(DAY), reg).run()
    }
    await entry('paid')
    await entry('pending')
    await entry('paid', 'withdrawn_at')
    await entry('pending', 'waitlisted_at')
    const wellness = await loadWellness(env.DB, NOW)
    expect(wellness.events).toEqual([
      { id: sooner, name: 'Sooner Open', date: '2027-01-09', entries: 0, paid: 0, capacity: null },
      { id: later, name: 'Later Open', date: '2027-02-06', entries: 2, paid: 1, capacity: 60 },
    ])
    expect(wellness.stale.events).toBe(1)
  })

  it('stuck payments: checkouts begun over half an hour ago, within the week, and still unpaid', async () => {
    await checkout(ago(10 * 60_000))
    await checkout(ago(3 * HOUR))
    await checkout(ago(2 * DAY))
    await checkout(ago(9 * DAY))
    await checkout(ago(4 * HOUR), { status: 'completed' })
    await checkout(ago(4 * HOUR), { entryPaid: true })
    expect((await loadWellness(env.DB, NOW)).stuckPayments).toEqual({ count: 2, oldestSince: ago(2 * DAY) })
  })

  it('messages: open tickets, those that have waited over three days, and the oldest', async () => {
    const ticket = (status: string, at: string) => env.DB.prepare(`INSERT INTO support_tickets (id, name, email, subject, status, created_at, updated_at) VALUES (?, 'Someone', 'someone@sample.test.lca', 'Made up', ?, ?, ?)`).bind(id('tk'), status, at, at).run()
    expect((await loadWellness(env.DB, NOW)).messages).toEqual({ open: 0, waitingLong: 0, oldestSince: null })
    await ticket('open', ago(DAY))
    await ticket('in_progress', ago(5 * DAY))
    await ticket('open', ago(9 * DAY))
    await ticket('resolved', ago(30 * DAY))
    expect((await loadWellness(env.DB, NOW)).messages).toEqual({ open: 3, waitingLong: 2, oldestSince: ago(9 * DAY) })
  })

  it('stale clubs: not confirmed, or not added, within a year', async () => {
    const before = (await loadWellness(env.DB, NOW)).stale.clubs
    const club = async (createdAt: string, confirmedAt: string | null) => {
      const which = await seedClub()
      await env.DB.prepare('UPDATE clubs SET created_at = ?, last_confirmed_at = ? WHERE id = ?').bind(createdAt, confirmedAt, which).run()
    }
    await club(ago(800 * DAY), null)
    await club(ago(800 * DAY), ago(400 * DAY))
    await club(ago(800 * DAY), ago(30 * DAY))
    await club(ago(100 * DAY), null)
    expect((await loadWellness(env.DB, NOW)).stale.clubs - before).toBe(2)
  })

  it('a table a build does not have yet leaves its numbers empty and the rest standing', async () => {
    const ticketless = await loadWellness(laggingDb({ name: 'support_tickets', kind: 'table' }), NOW)
    expect(ticketless.messages).toEqual({ open: 0, waitingLong: 0, oldestSince: null })
    expect(ticketless.memberships.weeks).toHaveLength(12)
  })
})
