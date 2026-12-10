// test/integration/result-reports.test.ts
//
// Result reports (WS07, resultReports) through the real handlers: each side can report; a third player (a guardian
// among them) gets 403, signed out 401; before the round starts and after a director's result it answers 409; a
// second report replaces the first and keeps it as replaced; the rate limit answers 429 in words; a report leaves
// tournament_games alone; and the director's confirm marks the reports accepted or overridden. Every person here is
// made up and nothing is sent anywhere.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as reportGet, onRequestPost as reportPost } from '../../functions/api/tournaments/[id]/games/[gameId]/report'
import { onRequestGet as queueGet } from '../../functions/api/admin/tournaments/[id]/reports'
import { onRequestPost as confirmPost } from '../../functions/api/admin/tournaments/[id]/games/[gameId]/confirm'
import { onRequestPatch as gamePatch } from '../../functions/api/admin/tournaments/[id]/games/[gameId]'
import { seedAdmin, seedMember, seedTournament, seedTournamentDirector } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/live/reports', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/live/reports')>()
  return {
    ...real,
    get RESULT_REPORTS_ON() {
      return flags.on
    },
  }
})

const KEY = { SIGNING_SECRET: 'example-made-up-signing-key-for-result-reports' }

interface Setup {
  event: string
  white: string
  black: string
  game: string
  sectionId: string
}

let seq = 0
async function setup(publishedAt: string | null = '2020-01-01 10:00:00'): Promise<Setup> {
  const event = await seedTournament()
  const white = await seedMember()
  const black = await seedMember()
  const section = await env.DB.prepare("SELECT id FROM tournament_sections WHERE tournament_id = ? AND name = 'Open'").bind(event).first<{ id: string }>()
  const game = `game-rr-${++seq}-${Date.now().toString(36)}`
  await env.DB.prepare(
    `INSERT INTO tournament_games (id, tournament_id, round, board, section, section_id, white_member_id, black_member_id, result)
     VALUES (?, ?, 1, 1, 'Open', ?, ?, ?, 'pending')`,
  ).bind(game, event, section!.id, white, black).run()
  if (publishedAt) {
    await env.DB.prepare('INSERT INTO round_publications (tournament_id, round, section_id, published_at) VALUES (?, 1, ?, ?)')
      .bind(event, section!.id, publishedAt).run()
  }
  return { event, white, black, game, sectionId: section!.id }
}

const report = (s: Setup, as: string | undefined, result: unknown, extra: object = {}) =>
  invoke(reportPost, { method: 'POST', params: { id: s.event, gameId: s.game }, as, body: { result }, env: KEY, ...extra })

const reportsOf = async (game: string) =>
  (await env.DB.prepare('SELECT reporter_member_id, result, status FROM result_reports WHERE game_id = ? ORDER BY id').bind(game).all<{ reporter_member_id: string; result: string; status: string }>()).results

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.prepare('DELETE FROM result_reports').run()
  await env.DB.prepare('DELETE FROM rate_limits').run()
})

describe('a player reports a result', () => {
  it('lets White and Black each report, and writes nothing public', async () => {
    const s = await setup()
    expect((await report(s, s.white, '1-0')).status).toBe(200)
    const answered = await report(s, s.black, '1/2-1/2')
    expect(answered.status).toBe(200)
    const body = await answered.json<{ side: string; confirmed: boolean; reports: { mine: boolean; status: string }[] }>()
    expect(body.side).toBe('black')
    expect(body.confirmed).toBe(false)
    expect(body.reports.map((r) => r.mine)).toEqual([false, true])
    const game = await env.DB.prepare('SELECT result, result_confirmed_by, result_confirmed_at FROM tournament_games WHERE id = ?').bind(s.game).first()
    expect(game).toEqual({ result: 'pending', result_confirmed_by: null, result_confirmed_at: null })
  })

  it('refuses a third player and a guardian with 403, a signed-out caller with 401, and a bad result with 400', async () => {
    const s = await setup()
    const stranger = await seedMember()
    expect((await report(s, stranger, '1-0')).status).toBe(403)
    expect((await report(s, undefined, '1-0')).status).toBe(401)
    expect((await report(s, s.white, '2-0')).status).toBe(400)
    expect((await report(s, s.white, '1-0 F')).status).toBe(400)
    expect(await reportsOf(s.game)).toEqual([])
    // A guardian is a member who is not a player of the game, whoever the child is.
    const guardian = await seedMember()
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(guardian, s.white).run()
    expect((await report(s, guardian, '1-0')).status).toBe(403)
  })

  it('answers 409 before the round starts and after a director has put a result on the game', async () => {
    const unpublished = await setup(null)
    const refused = await report(unpublished, unpublished.white, '1-0')
    expect(refused.status).toBe(409)
    const future = await setup('2999-01-01 10:00:00')
    expect((await report(future, future.white, '1-0')).status).toBe(409)
    const s = await setup()
    await env.DB.prepare("UPDATE tournament_games SET result = '0-1', result_confirmed_at = datetime('now') WHERE id = ?").bind(s.game).run()
    const late = await report(s, s.white, '1-0')
    expect(late.status).toBe(409)
    expect((await late.json<{ error: string }>()).error).toMatch(/TD/)
  })

  it('keeps a replaced report and holds one open report for a player', async () => {
    const s = await setup()
    await report(s, s.white, '1-0')
    await report(s, s.white, '0-1')
    const rows = await reportsOf(s.game)
    expect(rows.map((r) => [r.result, r.status])).toEqual([['1-0', 'replaced'], ['0-1', 'open']])
    const view = await invoke(reportGet, { params: { id: s.event, gameId: s.game }, as: s.black })
    const body = await view.json<{ reports: { result: string; mine: boolean }[] }>()
    expect(body.reports).toEqual([expect.objectContaining({ result: '0-1', mine: false })])
  })

  it('refuses past the hour\'s limit in words, counting each member apart', async () => {
    const s = await setup()
    let last = 200
    for (let i = 0; i < 21; i++) last = (await report(s, s.white, i % 2 ? '1-0' : '0-1')).status
    expect(last).toBe(429)
    const words = await (await report(s, s.white, '1-0')).json<{ error: string }>()
    expect(words.error).toMatch(/Try again/)
    expect((await report(s, s.black, '1-0')).status).toBe(200)
  })

  it('answers 404 before reading anything while the switch is unset, and keeps the other player from reading it', async () => {
    const s = await setup()
    flags.on = false
    expect((await report(s, s.white, '1-0')).status).toBe(404)
    expect((await invoke(queueGet, { params: { id: s.event }, as: await seedAdmin() })).status).toBe(404)
    flags.on = true
    expect((await invoke(reportGet, { params: { id: s.event, gameId: s.game }, as: await seedMember() })).status).toBe(403)
  })
})

describe('the director side', () => {
  it('lists open reports for a director and no one else, flagging a disagreement', async () => {
    const s = await setup()
    const td = await seedMember({ role: 'tournament_director' })
    await seedTournamentDirector(s.event, td)
    await report(s, s.white, '1-0')
    await report(s, s.black, '0-1')
    const seen = await invoke(queueGet, { params: { id: s.event }, as: td })
    expect(seen.status).toBe(200)
    const body = await seen.json<{ total: number; reports: { disagrees: boolean }[] }>()
    expect(body.total).toBe(2)
    expect(body.reports.every((r) => r.disagrees)).toBe(true)
    expect((await invoke(queueGet, { params: { id: s.event }, as: s.white })).status).toBe(403)
    expect((await invoke(queueGet, { params: { id: s.event } })).status).toBe(401)
  })

  it('confirming marks matching reports accepted and the rest overridden, and stamps the game', async () => {
    const s = await setup()
    const admin = await seedAdmin()
    await report(s, s.white, '1-0')
    await report(s, s.black, '0-1')
    const done = await invoke(confirmPost, { method: 'POST', params: { id: s.event, gameId: s.game }, as: admin, body: { result: '1-0' } })
    expect(done.status).toBe(200)
    expect(await done.json()).toEqual({ gameId: s.game, result: '1-0', accepted: 1, overridden: 1 })
    expect((await reportsOf(s.game)).map((r) => r.status)).toEqual(['accepted', 'overridden'])
    const game = await env.DB.prepare('SELECT result, result_confirmed_by AS by, result_confirmed_at AS at FROM tournament_games WHERE id = ?').bind(s.game).first<{ result: string; by: string; at: string }>()
    expect(game!.result).toBe('1-0')
    expect(game!.by).toBe(admin)
    expect(game!.at).toBeTruthy()
    const viewed = await invoke(reportGet, { params: { id: s.event, gameId: s.game }, as: s.white })
    expect(await viewed.json()).toMatchObject({ confirmed: true, result: '1-0' })
    expect((await invoke(confirmPost, { method: 'POST', params: { id: s.event, gameId: s.game }, as: s.white, body: { result: '1-0' } })).status).toBe(403)
  })

  it('the results entry settles reports too, and a result entered with none touches no report row', async () => {
    const s = await setup()
    const admin = await seedAdmin()
    await report(s, s.white, '0-1')
    const set = await invoke(gamePatch, { method: 'PATCH', params: { id: s.event, gameId: s.game }, as: admin, body: { result: '1/2-1/2' } })
    expect(set.status).toBe(200)
    expect((await reportsOf(s.game)).map((r) => r.status)).toEqual(['overridden'])

    const other = await setup()
    await invoke(gamePatch, { method: 'PATCH', params: { id: other.event, gameId: other.game }, as: admin, body: { result: '1-0' } })
    expect(await reportsOf(other.game)).toEqual([])
    const stamped = await env.DB.prepare('SELECT result_confirmed_by AS by FROM tournament_games WHERE id = ?').bind(other.game).first<{ by: string }>()
    expect(stamped!.by).toBe(admin)
    await invoke(gamePatch, { method: 'PATCH', params: { id: other.event, gameId: other.game }, as: admin, body: { result: 'pending' } })
    const cleared = await env.DB.prepare('SELECT result_confirmed_by AS by, result_confirmed_at AS at FROM tournament_games WHERE id = ?').bind(other.game).first()
    expect(cleared).toEqual({ by: null, at: null })
  })
})
