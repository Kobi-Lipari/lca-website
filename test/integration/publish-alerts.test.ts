// test/integration/publish-alerts.test.ts
// The round-ready emails wired into a director's publish (WS07): `notify: true` queues one email per address for the
// sections this request published for the first time, sends them at once through waitUntil, and queues nothing for a
// publish that did not ask, a repeat, a take-back, a caller who may not publish, or while roundAlerts' server half is
// off. Every person and address is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestDelete as unpublish, onRequestGet as status, onRequestPost as publish } from '../../functions/api/admin/tournaments/[id]/rounds/[round]/publish'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { clearAlertTables } from './helpers/alertTables'

const flags = vi.hoisted(() => ({ publish: true, alerts: true }))
vi.mock('../../functions/utils/live/publishSwitch', () => ({ get PUBLISH_ROUNDS_ON() { return flags.publish } }))
vi.mock('../../functions/utils/live/alerts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/live/alerts')>()
  return {
    ...real,
    get ROUND_ALERTS_ON() { return flags.alerts },
    get FOLLOWER_ALERTS_ON() { return false },
  }
})

// Noon Central on a December Saturday: not quiet hours, so the immediate send goes whatever the clock of the machine says.
const NOON = Date.UTC(2026, 11, 12, 18, 0)
const KEY = { SIGNING_SECRET: 'example-made-up-signing-key-for-publish-alerts-01' }

interface Event {
  tournamentId: string
  open: string
  u1200: string
}

/** An event with two sections, each with two entered players (made-up addresses) and round 1 paired in both. */
async function event(): Promise<Event> {
  const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 25 }, { name: 'U1200', entryFee: 25 }], rounds: 3 })
  const sec = async (name: string) => (await env.DB.prepare('SELECT id FROM tournament_sections WHERE tournament_id = ? AND name = ? AND archived_at IS NULL').bind(tournamentId, name).first<{ id: string }>())!.id
  const open = await sec('Open')
  const u1200 = await sec('U1200')
  for (const [section, sectionId, names] of [['Open', open, ['Avery', 'Blake']], ['U1200', u1200, ['Casey', 'Drew']]] as const) {
    const ids: string[] = []
    for (const name of names) {
      const id = await seedMember({ fullName: `${name} Sample`, email: `${name.toLowerCase()}@sample.test.lca` })
      await env.DB.prepare('UPDATE members SET first_name = ? WHERE id = ?').bind(name, id).run()
      await seedRegistration({ tournamentId, memberId: id, section })
      ids.push(id)
    }
    await env.DB.prepare(
      `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result, section_id)
       VALUES (?, ?, 1, 1, ?, ?, ?, 'pending', ?)`,
    ).bind(`g-${tournamentId}-${section}`, tournamentId, section, ids[0], ids[1], sectionId).run()
  }
  return { tournamentId, open, u1200 }
}

const post = (e: Event, as: string | undefined, body?: unknown) =>
  invoke(publish, { method: 'POST', params: { id: e.tournamentId, round: '1' }, as, body, env: KEY })
const take = (e: Event, as: string, body?: unknown) =>
  invoke(unpublish, { method: 'DELETE', params: { id: e.tournamentId, round: '1' }, as, body, env: KEY })
const queued = async () => (await env.DB.prepare('SELECT email, status, dedupe_key FROM notifications ORDER BY email').all<{ email: string; status: string; dedupe_key: string }>()).results

beforeEach(async () => {
  resetHarness()
  flags.publish = true
  flags.alerts = true
  vi.stubGlobal('caches', undefined)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOON)
  await clearAlertTables()
  await env.DB.batch([env.DB.prepare('DELETE FROM round_publications'), env.DB.prepare('DELETE FROM mail_do_not_send')])
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('publish with the emails asked for', () => {
  it('queues one email per address with notify true and sends them at once', async () => {
    const e = await event()
    const admin = await seedAdmin()
    const res = await post(e, admin, { notify: true })
    expect(res.status).toBe(200)
    await flushWaitUntil()
    expect((await queued()).map((r) => [r.email, r.status])).toEqual([
      ['avery@sample.test.lca', 'sent'], ['blake@sample.test.lca', 'sent'], ['casey@sample.test.lca', 'sent'], ['drew@sample.test.lca', 'sent'],
    ])
    expect(emailOutbox.map((m) => m.to).sort()).toEqual(['avery@sample.test.lca', 'blake@sample.test.lca', 'casey@sample.test.lca', 'drew@sample.test.lca'])
  })

  it('queues nothing without notify, with notify false, or while the emails are switched off', async () => {
    const e = await event()
    const admin = await seedAdmin()
    await post(e, admin, { sectionIds: [e.open] })
    await post(e, admin, { sectionIds: [e.u1200], notify: false })
    await flushWaitUntil()
    expect(await queued()).toEqual([])
    expect(emailOutbox).toHaveLength(0)
    // The same ask with the server half off: published, nobody emailed.
    const f = await event()
    flags.alerts = false
    expect((await post(f, admin, { notify: true })).status).toBe(200)
    await flushWaitUntil()
    expect(await queued()).toEqual([])
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM round_publications WHERE tournament_id = ?').bind(f.tournamentId).first()).toEqual({ n: 2 })
  })

  it('is idempotent: a repeat publish, and a take-back then a publish again, queue and send nothing twice', async () => {
    const e = await event()
    const admin = await seedAdmin()
    await post(e, admin, { notify: true })
    await flushWaitUntil()
    expect(await queued()).toHaveLength(4)
    emailOutbox.length = 0
    // A repeat changes nothing, so the hook is not even called.
    await post(e, admin, { notify: true })
    await flushWaitUntil()
    expect(await queued()).toHaveLength(4)
    expect(emailOutbox).toHaveLength(0)
    // A take-back queues nothing, even when it asks.
    expect((await take(e, admin, { notify: true })).status).toBe(200)
    await flushWaitUntil()
    expect(await queued()).toHaveLength(4)
    // Publishing again makes the same keys, so no second email goes to anyone.
    await post(e, admin, { notify: true })
    await flushWaitUntil()
    expect(await queued()).toHaveLength(4)
    expect(emailOutbox).toHaveLength(0)
  })

  it('emails only the sections this request published for the first time', async () => {
    const e = await event()
    const admin = await seedAdmin()
    await post(e, admin, { sectionIds: [e.open], notify: true })
    await flushWaitUntil()
    expect((await queued()).map((r) => r.email)).toEqual(['avery@sample.test.lca', 'blake@sample.test.lca'])
    // Publishing every section afterwards emails the second section only: Open's people are not told twice.
    await post(e, admin, { notify: true })
    await flushWaitUntil()
    expect((await queued()).map((r) => r.email)).toEqual(['avery@sample.test.lca', 'blake@sample.test.lca', 'casey@sample.test.lca', 'drew@sample.test.lca'])
    expect(emailOutbox.map((m) => m.to).sort()).toEqual(['avery@sample.test.lca', 'blake@sample.test.lca', 'casey@sample.test.lca', 'drew@sample.test.lca'])
  })

  it('lets only someone who manages the event ask: anyone else gets 401 or 403 and nothing is queued', async () => {
    const e = await event()
    expect((await post(e, undefined, { notify: true })).status).toBe(401)
    expect((await post(e, await seedMember(), { notify: true })).status).toBe(403)
    await flushWaitUntil()
    expect(await queued()).toEqual([])
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM round_publications').first()).toEqual({ n: 0 })
  })

  it('says how many emails a publish would queue, and nothing when the emails are off', async () => {
    const e = await event()
    const admin = await seedAdmin()
    const ask = async () => (await (await invoke(status, { params: { id: e.tournamentId, round: '1' }, as: admin, env: KEY })).json<{ emailCount?: number | null }>()).emailCount
    expect(await ask()).toBe(4)
    await post(e, admin, { sectionIds: [e.open] })
    expect(await ask()).toBe(2)
    flags.alerts = false
    expect(await ask()).toBeNull()
  })
})

describe('publish at night', () => {
  it('queues the emails and holds them for morning, the same as any round email', async () => {
    const e = await event()
    vi.setSystemTime(Date.UTC(2026, 11, 13, 7, 0)) // 1 AM Central
    await post(e, await seedAdmin(), { notify: true })
    await flushWaitUntil()
    expect((await queued()).map((r) => r.status)).toEqual(['queued', 'queued', 'queued', 'queued'])
    expect(emailOutbox).toHaveLength(0)
  })
})
