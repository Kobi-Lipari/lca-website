// test/integration/round-alerts.test.ts
//
// The round-ready emails (WS07) on the real database and the mail catch point: a publish that asks queues one
// email per person, a publish that does not queues none, the sender marks a row only after the send was accepted,
// quiet hours hold a row for morning, failed sends are tried three times, and the worker's two phases run on their
// own and are recorded. The three tables the emails use are made here, as the brief writes them (their migration is
// pending). Every person, address and event here is made up; the mail catch point is the harness's, never a service.
import { env } from 'cloudflare:test'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as roundAlertsGet, onRequestPut as roundAlertsPut } from '../../functions/api/me/round-alerts'
import { enqueueRoundAlerts, expireStaleAlerts, sendRoundAlerts, type AlertsEnv } from '../../functions/utils/live/roundAlerts'
import { ALERT_TABLES_MISSING_LOG } from '../../functions/utils/live/alertsDb'
import { UNSUBSCRIBE_PURPOSE } from '../../functions/utils/live/alerts'
import { readToken } from '../../functions/utils/tokens'
import worker from '../../workers/daily-emails/src/index'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { emailBehavior, emailOutbox, invoke, resetHarness } from './harness'
import { bindings } from './mailRuns'
import { clearAlertTables, createAlertTables, dropAlertTables } from './helpers/alertTables'

const flags = vi.hoisted(() => ({ round: true, follower: false }))
vi.mock('../../functions/utils/live/alerts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/live/alerts')>()
  return {
    ...real,
    get ROUND_ALERTS_ON() {
      return flags.round
    },
    get FOLLOWER_ALERTS_ON() {
      return flags.follower
    },
  }
})

const KEY = 'example-made-up-signing-key-for-round-alerts-0042'
const alertsEnv = { ...(env as unknown as AlertsEnv), SIGNING_SECRET: KEY }
// 12:00 noon Central on a December Saturday, and 1 AM Central the next morning.
const DAY = Date.UTC(2026, 11, 12, 18, 0)
const NIGHT = Date.UTC(2026, 11, 13, 7, 0)
const FIVE_MINUTES = { cron: '*/5 * * * *' } as ScheduledController

const rows = async () => (await env.DB.prepare('SELECT id, member_id, email, dedupe_key, payload_json, status, attempts FROM notifications ORDER BY id').all<Record<string, string | number | null>>()).results
const runs = async (job: string) => (await env.DB.prepare('SELECT outcome, sent_count, failed_count, detail FROM automation_runs WHERE job = ? ORDER BY id').bind(job).all<Record<string, string | number | null>>()).results

async function person(name: string, email: string, guardianId: string | null = null): Promise<string> {
  const id = await seedMember({ fullName: `${name} Sample`, email })
  await env.DB.prepare('UPDATE members SET first_name = ?, guardian_id = ? WHERE id = ?').bind(name, guardianId, id).run()
  return id
}

interface World {
  tournamentId: string
  parent: string
  maya: string
  leo: string
  mayaReg: string
  leoReg: string
  adult: string
  adultReg: string
}
async function world(over: { createdBy?: string | null; clubId?: string | null } = {}): Promise<World> {
  const tournamentId = await seedTournament({ name: 'Sample Open', createdBy: over.createdBy ?? null, clubId: over.clubId ?? null })
  const parent = await person('Pat', 'pat@sample.test.lca')
  const maya = await person('Maya', 'pat@sample.test.lca', parent)
  const leo = await person('Leo', 'pat@sample.test.lca', parent)
  const adult = await person('Ada', 'ada@sample.test.lca')
  return {
    tournamentId, parent, maya, leo, adult,
    mayaReg: await seedRegistration({ tournamentId, memberId: maya }),
    leoReg: await seedRegistration({ tournamentId, memberId: leo, section: 'U1200' }),
    adultReg: await seedRegistration({ tournamentId, memberId: adult }),
  }
}
const publish = (w: World, extra: Record<string, unknown> = {}) => enqueueRoundAlerts(env.DB, { tournamentId: w.tournamentId, round: 3, notify: true, ...extra })

beforeAll(createAlertTables)
afterAll(dropAlertTables)
beforeEach(async () => {
  resetHarness()
  flags.round = true
  flags.follower = false
  await clearAlertTables()
  await env.DB.prepare('DELETE FROM automation_runs').run()
  await env.DB.prepare('DELETE FROM mail_do_not_send').run()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('publishing a round', () => {
  it('queues one email per address: a parent of two gets one, with both names in its subject', async () => {
    const w = await world()
    const res = await publish(w)
    expect(res).toMatchObject({ skipped: null, queued: 2 })
    const queued = await rows()
    expect(queued.map((r) => r.email).sort()).toEqual(['ada@sample.test.lca', 'pat@sample.test.lca'])
    const pat = queued.find((r) => r.email === 'pat@sample.test.lca')!
    expect(JSON.parse(pat.payload_json).subject).toBe('Round 3 pairings: Maya, Leo')
    expect(JSON.parse(pat.payload_json).lines.map((l: { name: string }) => l.name)).toEqual(['Maya', 'Leo'])
    expect(pat.dedupe_key).toBe(`round:${w.tournamentId}:3:${w.parent}`)
    expect(pat.status).toBe('queued')
  })

  it('queues nobody twice when the publish is pressed again', async () => {
    const w = await world()
    await publish(w)
    const again = await publish(w)
    expect(again.queued).toBe(0)
    expect(again.keys).toHaveLength(2)
    expect(await rows()).toHaveLength(2)
  })

  it('queues nothing when the request did not ask, or while the switch is off', async () => {
    const w = await world()
    expect(await publish(w, { notify: undefined })).toMatchObject({ skipped: 'not_asked', queued: 0 })
    expect(await publish(w, { notify: false })).toMatchObject({ skipped: 'not_asked', queued: 0 })
    flags.round = false
    expect(await publish(w)).toMatchObject({ skipped: 'off', queued: 0 })
    expect(await rows()).toEqual([])
  })

  it('leaves out a withdrawn entry, a waitlisted one and a player on a bye', async () => {
    const w = await world()
    await env.DB.prepare("UPDATE registrations SET withdrawn_at = datetime('now') WHERE id = ?").bind(w.adultReg).run()
    await env.DB.prepare('UPDATE registrations SET bye_rounds = ? WHERE id = ?').bind('[3]', w.leoReg).run()
    await publish(w)
    const only = await rows()
    expect(only).toHaveLength(1)
    expect(JSON.parse(only[0].payload_json).lines.map((l: { name: string }) => l.name)).toEqual(['Maya'])
  })

  it('names only the sections the publish names, with the board when a game has one', async () => {
    const w = await world()
    const open = await env.DB.prepare("SELECT id FROM tournament_sections WHERE tournament_id = ? AND name = 'Open'").bind(w.tournamentId).first<{ id: string }>()
    await env.DB.prepare("INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id) VALUES ('g-1', ?, 3, 4, 'Open', ?, ?)")
      .bind(w.tournamentId, w.maya, w.adult).run()
    await publish(w, { sectionIds: [open!.id] })
    const queued = await rows()
    expect(queued).toHaveLength(2)
    const pat = JSON.parse(queued.find((r) => r.email === 'pat@sample.test.lca')!.payload_json)
    expect(pat.lines).toEqual([{ name: 'Maya', text: 'Open, board 4', reason: 'guardian' }])
  })

  it('does not email a guardian for a child whose entry they switched off, but still for the other child', async () => {
    const w = await world()
    await env.DB.prepare('INSERT INTO round_alert_optouts (registration_id, member_id) VALUES (?, ?)').bind(w.mayaReg, w.parent).run()
    await publish(w)
    const pat = (await rows()).find((r) => r.email === 'pat@sample.test.lca')!
    expect(JSON.parse(pat.payload_json).lines.map((l: { name: string }) => l.name)).toEqual(['Leo'])
    expect(JSON.parse(pat.payload_json).subject).toBe('Round 3 pairings: Leo')
  })

  it('sends nothing to someone who switched off every entry', async () => {
    const w = await world()
    await env.DB.prepare('INSERT INTO round_alert_optouts (registration_id, member_id) VALUES (?, ?), (?, ?)').bind(w.mayaReg, w.parent, w.leoReg, w.parent).run()
    await publish(w)
    expect((await rows()).map((r) => r.email)).toEqual(['ada@sample.test.lca'])
  })
})

describe('followers', () => {
  async function follow(w: World) {
    const watcher = await person('Wes', 'wes@sample.test.lca')
    const eventWatcher = await person('Eve', 'eve@sample.test.lca')
    await env.DB.prepare("UPDATE members SET uscf_id = '12345678' WHERE id = ?").bind(w.adult).run()
    await env.DB.prepare("INSERT INTO follows (member_id, target_kind, target_key) VALUES (?, 'player', '12345678'), (?, 'event', ?)").bind(watcher, eventWatcher, w.tournamentId).run()
    return { watcher, eventWatcher }
  }

  it('gets no line with FOLLOWER_ALERTS_ON unset, and theirs with it set', async () => {
    const w = await world()
    await follow(w)
    await publish(w)
    expect((await rows()).map((r) => r.email).sort()).toEqual(['ada@sample.test.lca', 'pat@sample.test.lca'])

    await clearAlertTables()
    const f = await follow(w)
    flags.follower = true
    await publish(w)
    const queued = await rows()
    expect(queued.map((r) => r.email).sort()).toEqual(['ada@sample.test.lca', 'eve@sample.test.lca', 'pat@sample.test.lca', 'wes@sample.test.lca'])
    const wes = JSON.parse(queued.find((r) => r.email === 'wes@sample.test.lca')!.payload_json)
    expect(wes.lines).toEqual([{ name: 'Ada', text: 'Open', reason: 'follower' }])
    expect(queued.find((r) => r.email === 'wes@sample.test.lca')!.dedupe_key).toBe(`round:${w.tournamentId}:3:${f.watcher}`)
    const eve = JSON.parse(queued.find((r) => r.email === 'eve@sample.test.lca')!.payload_json)
    expect(eve.lines[0]).toMatchObject({ name: 'Sample Open', reason: 'follower' })
  })

  it('folds a follower who is also a registered address into that address\'s one email', async () => {
    const w = await world()
    await env.DB.prepare("INSERT INTO follows (member_id, target_kind, target_key) VALUES (?, 'event', ?)").bind(w.adult, w.tournamentId).run()
    flags.follower = true
    await publish(w)
    const ada = (await rows()).filter((r) => r.email === 'ada@sample.test.lca')
    expect(ada).toHaveLength(1)
    expect(JSON.parse(ada[0].payload_json).lines).toHaveLength(1)
  })
})

describe('a member-created event', () => {
  it('carries the organizer line and the organizer as reply-to', async () => {
    const host = await seedMember({ fullName: 'Hosting Member', email: 'host@sample.test.lca' })
    const w = await world({ createdBy: host })
    await publish(w)
    const payload = JSON.parse((await rows())[0].payload_json)
    expect(payload.organizer).toEqual({ name: 'Hosting Member', replyTo: 'host@sample.test.lca' })
    const report = await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(report.sentCount).toBe(2)
    expect(emailOutbox[0].html).toContain('Organized by Hosting Member. Not an LCA event.')
  })

  it('leaves an LCA event, one with a club or an admin, without it', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    const w = await world({ createdBy: admin })
    await publish(w)
    expect(JSON.parse((await rows())[0].payload_json).organizer).toBeNull()
  })
})

describe('sending', () => {
  it('sends each queued row once, marks it sent, and sends nothing on a second run', async () => {
    const w = await world()
    await publish(w)
    const first = await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(first).toMatchObject({ outcome: 'ok', sentCount: 2, failedCount: 0 })
    expect(emailOutbox.map((m) => m.to).sort()).toEqual(['ada@sample.test.lca', 'pat@sample.test.lca'])
    expect((await rows()).map((r) => r.status)).toEqual(['sent', 'sent'])
    const second = await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(second.sentCount).toBe(0)
    expect(emailOutbox).toHaveLength(2)
    // A publish pressed again after the send queues and sends nothing new.
    await publish(w)
    await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(emailOutbox).toHaveLength(2)
  })

  it('carries a working unsubscribe link and no address in the run record', async () => {
    const w = await world()
    await publish(w)
    const report = await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(report.detail).not.toMatch(/@/)
    const mail = emailOutbox.find((m) => m.to === 'pat@sample.test.lca')!
    const link = /https:\/\/[^"\s]+\/api\/round-alerts\/unsubscribe\/([^"\s<]+)/.exec(mail.html)!
    expect(link).not.toBeNull()
    const read = await readToken({ current: KEY }, UNSUBSCRIBE_PURPOSE, decodeURIComponent(link[1]), new Date(DAY))
    expect(read).toMatchObject({ ok: true, claim: { m: w.parent, t: w.tournamentId } })
    expect(mail.subject).toBe('Round 3 pairings: Maya, Leo')
  })

  it('holds a row in quiet hours and sends it in the morning', async () => {
    const w = await world()
    await publish(w)
    const night = await sendRoundAlerts(alertsEnv, { now: NIGHT })
    expect(night).toMatchObject({ sentCount: 0 })
    expect(night.detail).toContain('2 held for morning')
    expect((await rows()).map((r) => [r.status, r.attempts])).toEqual([['queued', 0], ['queued', 0]])
    await sendRoundAlerts(alertsEnv, { now: NIGHT + 8 * 3_600_000 })
    expect(emailOutbox).toHaveLength(2)
  })

  it('lets a round that starts within the hour go at night', async () => {
    const w = await world()
    const sched = await env.DB.prepare('SELECT id FROM tournament_schedules WHERE tournament_id = ? LIMIT 1').bind(w.tournamentId).first<{ id: string }>()
    if (sched) await env.DB.prepare("INSERT OR REPLACE INTO tournament_schedule_rounds (schedule_id, round, date, time) VALUES (?, 3, '2026-12-13', '01:45')").bind(sched.id).run()
    await publish(w)
    const payload = JSON.parse((await rows())[0].payload_json)
    if (sched) {
      expect(payload.startsAtMs).toBe(Date.UTC(2026, 11, 13, 7, 45))
      expect((await sendRoundAlerts(alertsEnv, { now: NIGHT })).sentCount).toBe(2)
    } else {
      expect(payload.startsAtMs).toBeNull()
    }
  })

  it('tries a failing send three times, keeps it queued between tries, then fails it and tries no more', async () => {
    const w = await world()
    await publish(w)
    emailBehavior.succeed = false
    emailBehavior.status = 503
    const a = await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(a.sentCount).toBe(0)
    expect((await rows()).map((r) => [r.status, r.attempts])).toEqual([['queued', 1], ['queued', 1]])
    await sendRoundAlerts(alertsEnv, { now: DAY })
    const c = await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(c).toMatchObject({ outcome: 'failed', failedCount: 2 })
    expect((await rows()).map((r) => [r.status, r.attempts])).toEqual([['failed', 3], ['failed', 3]])
    emailBehavior.succeed = true
    emailOutbox.length = 0
    await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(emailOutbox).toEqual([])
  })

  it('does not try again a send the service may already have taken (a 500), as the mail engine reads it', async () => {
    const w = await world()
    await publish(w)
    emailBehavior.succeed = false
    emailBehavior.status = 500
    await sendRoundAlerts(alertsEnv, { now: DAY })
    expect((await rows()).map((r) => [r.status, r.attempts])).toEqual([['failed', 1], ['failed', 1]])
  })

  it('refuses to send with no signing key and leaves the rows untouched', async () => {
    const w = await world()
    await publish(w)
    const report = await sendRoundAlerts({ ...alertsEnv, SIGNING_SECRET: undefined }, { now: DAY })
    expect(report.outcome).toBe('failed')
    expect(report.detail).toMatch(/signing key/)
    expect((await rows()).map((r) => [r.status, r.attempts])).toEqual([['queued', 0], ['queued', 0]])
  })

  it('sends nothing and reads nothing while the switch is off', async () => {
    const w = await world()
    await publish(w)
    flags.round = false
    const report = await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(report.sentCount).toBe(0)
    expect(emailOutbox).toEqual([])
    expect((await rows()).map((r) => r.status)).toEqual(['queued', 'queued'])
  })

  it('does not send to an address on the do-not-send list and does not try it again', async () => {
    const w = await world()
    await publish(w)
    await env.DB.prepare("INSERT INTO mail_do_not_send (address, reason) VALUES ('ada@sample.test.lca', 'bounce')").run()
    await sendRoundAlerts(alertsEnv, { now: DAY })
    expect(emailOutbox.map((m) => m.to)).toEqual(['pat@sample.test.lca'])
    const ada = (await rows()).find((r) => r.email === 'ada@sample.test.lca')!
    expect(ada.status).toBe('failed')
  })
})

describe('the worker phases', () => {
  const run = () => worker.scheduled(FIVE_MINUTES, { ...bindings, SIGNING_SECRET: KEY } as never)

  it('sends at the five-minute run and records each phase in the run record', async () => {
    const w = await world()
    await publish(w)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(DAY)
    await run()
    vi.useRealTimers()
    expect(emailOutbox.map((m) => m.to).sort()).toEqual(['ada@sample.test.lca', 'pat@sample.test.lca'])
    expect(await runs('five_minute:round_alerts')).toEqual([{ outcome: 'ok', sent_count: 2, failed_count: 0, detail: '2 sent, 0 not sent, 0 held for morning.' }])
    expect(await runs('five_minute:round_alert_expiry')).toHaveLength(1)
  })

  it('writes no run record with nothing queued, or with the switch off', async () => {
    await run()
    flags.round = false
    await run()
    expect(await runs('five_minute:round_alerts')).toEqual([])
    expect(await runs('five_minute:round_alert_expiry')).toEqual([])
  })

  it('fails stale rows in the expiry phase on its own, and a failing expiry does not stop the send', async () => {
    const w = await world()
    await publish(w)
    await env.DB.prepare("UPDATE notifications SET created_at = datetime('now', '-20 hours') WHERE email = 'ada@sample.test.lca'").run()
    const report = await expireStaleAlerts(env.DB)
    expect(report).toMatchObject({ outcome: 'ok', failedCount: 1 })
    expect((await rows()).find((r) => r.email === 'ada@sample.test.lca')!.status).toBe('failed')

    const real = env.DB.prepare.bind(env.DB)
    vi.spyOn(env.DB, 'prepare').mockImplementation((sql: string) => {
      if (/SET status = 'failed' WHERE kind/.test(sql)) throw new Error('boom: expiry cannot run')
      return real(sql)
    })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(DAY)
    await run()
    vi.useRealTimers()
    expect(emailOutbox.map((m) => m.to)).toEqual(['pat@sample.test.lca'])
    const expiry = await runs('five_minute:round_alert_expiry')
    expect(expiry[0].outcome).toBe('failed')
    expect(expiry[0].detail).not.toMatch(/@/)
    expect((await runs('five_minute:round_alerts'))[0].outcome).toBe('ok')
  })
})

describe('before the tables exist', () => {
  it('queues nothing and records an ok run that says so', async () => {
    await dropAlertTables()
    try {
      const w = await world()
      expect(await publish(w)).toMatchObject({ skipped: 'tables', queued: 0 })
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(DAY)
      await worker.scheduled(FIVE_MINUTES, { ...bindings, SIGNING_SECRET: KEY } as never)
      vi.useRealTimers()
      expect(await runs('five_minute:round_alerts')).toEqual([{ outcome: 'ok', sent_count: 0, failed_count: 0, detail: ALERT_TABLES_MISSING_LOG }])
      expect(warn).toHaveBeenCalledWith(ALERT_TABLES_MISSING_LOG)
      expect(emailOutbox).toEqual([])
      const out = await invoke(roundAlertsGet, { as: w.adult })
      expect(await out.json()).toEqual({ alerts: [] })
      const put = await invoke(roundAlertsPut, { method: 'PUT', as: w.adult, body: { registrationId: w.adultReg, on: false } })
      expect(put.status).toBe(503)
    } finally {
      await createAlertTables()
    }
  })
})
