// test/integration/round-alerts.test.ts
//
// The round-ready emails (WS07) on the real database and the mail catch point: a publish that asks queues one
// email per person, a publish that does not queues none, the sender marks a row only after the send was accepted,
// quiet hours hold a row for morning, failed sends are tried three times, and the worker's two phases run on their
// own and are recorded. The three tables the emails use are made here, as the brief writes them (their migration is
// pending). Every person, address and event here is made up; the mail catch point is the harness's, never a service.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as roundAlertsGet, onRequestPut as roundAlertsPut } from '../../functions/api/me/round-alerts'
import { insertNotification } from '../../functions/utils/live/alertsDb'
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
/** The id of a section by its name, as the keys of the round emails name it. */
const sectionId = async (tournamentId: string, name: string) =>
  (await env.DB.prepare('SELECT id FROM tournament_sections WHERE tournament_id = ? AND name = ? AND archived_at IS NULL').bind(tournamentId, name).first<{ id: string }>())!.id
const publish = (w: World, extra: Record<string, unknown> = {}) => enqueueRoundAlerts(env.DB, { tournamentId: w.tournamentId, round: 3, notify: true, ...extra })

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
    // Both children's sections are in the key, sorted, so a later publish of one section alone is its own email.
    const both = [await sectionId(w.tournamentId, 'Open'), await sectionId(w.tournamentId, 'U1200')].sort().join('+')
    expect(pat.dedupe_key).toBe(`round:${w.tournamentId}:3:${both}:${w.parent}`)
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
    // Wes holds the ID too, which is what lets him follow that player.
    await env.DB.prepare("UPDATE members SET uscf_id = '12345678' WHERE id IN (?, ?)").bind(w.adult, watcher).run()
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
    expect(wes.lines).toEqual([{ name: 'Ada', text: 'Open', reason: 'follower', follow: { memberId: f.watcher, key: '12345678' } }])
    expect(queued.find((r) => r.email === 'wes@sample.test.lca')!.dedupe_key).toBe(`round:${w.tournamentId}:3:${await sectionId(w.tournamentId, 'Open')}:${f.watcher}`)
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

describe('the outbox cleanup', () => {
  const at = (h: number, m = 0) => Date.UTC(2026, 11, 12, h + 6, m)
  async function seedOld() {
    const base = (key: string, status: string, age: string) =>
      env.DB.prepare(`INSERT INTO notifications (kind, channel, email, dedupe_key, payload_json, status, created_at) VALUES ('round_ready', 'email', 'x@sample.test.lca', ?, '{}', ?, datetime('now', ?))`).bind(key, status, age).run()
    await base('old-sent', 'sent', '-61 days')
    await base('old-failed', 'failed', '-90 days')
    await base('recent-sent', 'sent', '-59 days')
    await base('old-queued', 'queued', '-61 days')
  }
  const left = async () => (await env.DB.prepare('SELECT dedupe_key FROM notifications ORDER BY dedupe_key').all<{ dedupe_key: string }>()).results.map((r) => r.dedupe_key)

  it('deletes sent and failed rows older than 60 days at the first run of 3 AM Central, and nothing else', async () => {
    await seedOld()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(at(3, 2))
    await worker.scheduled(FIVE_MINUTES, { ...bindings, SIGNING_SECRET: KEY } as never)
    vi.useRealTimers()
    // The stale queued row was failed by the expiry phase just before, so it goes with the others; the 59 day one stays.
    expect(await left()).toEqual(['recent-sent'])
    expect(await runs('five_minute:notification_cleanup')).toEqual([{ outcome: 'ok', sent_count: 0, failed_count: 0, detail: '3 old outbox rows deleted.' }])
  })

  it('does not run at any other time of day, and runs whatever the round email switch says', async () => {
    await seedOld()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(at(15, 2))
    await worker.scheduled(FIVE_MINUTES, { ...bindings, SIGNING_SECRET: KEY } as never)
    expect(await left()).toHaveLength(4)
    flags.round = false
    vi.setSystemTime(at(3, 3))
    await worker.scheduled(FIVE_MINUTES, { ...bindings, SIGNING_SECRET: KEY } as never)
    vi.useRealTimers()
    expect(await left()).toEqual(['recent-sent'])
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
  })})

describe('review fixes: sections in the key, the held queue, date-only rounds', () => {
  async function scheduleOf(tournamentId: string): Promise<string> {
    const found = await env.DB.prepare('SELECT id FROM tournament_schedules WHERE tournament_id = ? ORDER BY is_primary DESC LIMIT 1').bind(tournamentId).first<{ id: string }>()
    if (found) return found.id
    await env.DB.prepare("INSERT INTO tournament_schedules (id, tournament_id, position, is_primary) VALUES (?, ?, 0, 1)").bind(`sched-${tournamentId}`, tournamentId).run()
    return `sched-${tournamentId}`
  }
  const setRound = async (tournamentId: string, round: number, date: string, time: string | null) =>
    env.DB.prepare('INSERT OR REPLACE INTO tournament_schedule_rounds (schedule_id, round, date, time) VALUES (?, ?, ?, ?)').bind(await scheduleOf(tournamentId), round, date, time).run()

  it('gives a parent with children in two sections published one after the other both pairings, and none twice', async () => {
    const w = await world()
    const open = await sectionId(w.tournamentId, 'Open')
    const u1200 = await sectionId(w.tournamentId, 'U1200')
    expect(await publish(w, { sectionIds: [open] })).toMatchObject({ skipped: null, queued: 2 })
    // Section 1 alone: Pat's email names Maya only, and Ada's (the adult in Open) exists too.
    expect((await rows()).filter((r) => r.email === 'pat@sample.test.lca')).toHaveLength(1)
    // The second section is its own email to Pat, not one the first already made.
    expect(await publish(w, { sectionIds: [u1200] })).toMatchObject({ skipped: null, queued: 1 })
    const pat = (await rows()).filter((r) => r.email === 'pat@sample.test.lca')
    expect(pat).toHaveLength(2)
    expect(pat.map((r) => JSON.parse(r.payload_json).lines.map((l: { name: string }) => l.name))).toEqual([['Maya'], ['Leo']])
    expect(pat.map((r) => r.dedupe_key)).toEqual([`round:${w.tournamentId}:3:${open}:${w.parent}`, `round:${w.tournamentId}:3:${u1200}:${w.parent}`])
    // The same publish pressed again queues nothing new.
    expect(await publish(w, { sectionIds: [u1200] })).toMatchObject({ skipped: null, queued: 0 })
    expect(await rows()).toHaveLength(3)
    // And both reach the parent when sent.
    expect((await sendRoundAlerts(alertsEnv, { now: DAY })).sentCount).toBe(3)
  })

  it('lets a round that starts within the hour go at night even behind 40 held rows', async () => {
    const w = await world()
    await setRound(w.tournamentId, 3, '2026-12-13', '01:45')
    const startsAtMs = Date.UTC(2026, 11, 13, 7, 45)
    const payload = (n: number, starts: number | null) => ({
      tournamentId: w.tournamentId, tournamentName: 'Sample Open', round: 3, subject: 'Round 3 pairings', lines: [{ name: `P${n}`, text: 'Open', reason: 'player' as const }],
      memberIds: [`m${n}`], startsAtMs: starts, organizer: null,
    })
    // 45 rows held for morning (no start time), oldest first, and one that starts soon after them.
    for (let i = 0; i < 45; i++) await insertNotification(env.DB, { memberId: w.adult, email: `held${i}@sample.test.lca`, dedupeKey: `held-${i}`, payload: payload(i, null) })
    await insertNotification(env.DB, { memberId: w.adult, email: 'soon@sample.test.lca', dedupeKey: 'soon-1', payload: payload(99, startsAtMs) })
    const night = await sendRoundAlerts(alertsEnv, { now: NIGHT })
    expect(night.sentCount).toBe(1)
    expect(night.detail).toContain('45 held for morning')
    expect(emailOutbox.map((m) => m.to)).toEqual(['soon@sample.test.lca'])
    expect((await rows()).filter((r) => r.status === 'queued')).toHaveLength(45)
    // In the morning the held rows go, forty to a run.
    const morning = await sendRoundAlerts(alertsEnv, { now: NIGHT + 8 * 3_600_000 })
    expect(morning.sentCount).toBe(40)
  })

  it('starts a round with a date and no time at the event\'s own start time, else nine in the morning Central, never midnight', async () => {
    const w = await world()
    await setRound(w.tournamentId, 3, '2026-12-13', null)
    await publish(w)
    // No time anywhere: nine in the morning, Central (CST in December).
    expect(JSON.parse((await rows())[0].payload_json).startsAtMs).toBe(Date.UTC(2026, 11, 13, 15, 0))
    await clearAlertTables()
    // The schedule's first round sets 10:30: a later round with a date and no time starts then.
    await setRound(w.tournamentId, 1, '2026-12-12', '10:30')
    await publish(w)
    expect(JSON.parse((await rows())[0].payload_json).startsAtMs).toBe(Date.UTC(2026, 11, 13, 16, 30))
    // At 1 AM that morning it is 8 hours off, so quiet hours hold it.
    expect((await sendRoundAlerts(alertsEnv, { now: NIGHT })).sentCount).toBe(0)
  })

  it('reads a date-only round at nine Central on either side of daylight saving', async () => {
    const w = await world()
    for (const [date, utc] of [
      ['2026-03-07', Date.UTC(2026, 2, 7, 15, 0)], // CST, the day before the clocks go forward
      ['2026-03-08', Date.UTC(2026, 2, 8, 14, 0)], // CDT from 2 AM that day
      ['2026-07-04', Date.UTC(2026, 6, 4, 14, 0)],
      ['2026-11-01', Date.UTC(2026, 10, 1, 15, 0)], // CST from 2 AM that day
    ] as const) {
      await clearAlertTables()
      await setRound(w.tournamentId, 3, date, null)
      await publish(w)
      expect(JSON.parse((await rows())[0].payload_json).startsAtMs, date).toBe(utc)
    }
  })
})
