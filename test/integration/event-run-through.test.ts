// test/integration/event-run-through.test.ts
// What one whole event showed up when it was run from entry to final standings: an unpaid household order can be found
// again, an extra round can be published, a completed event reads as finished, a player who withdrew without a game is
// not ranked, and a result conflict is answered whatever the length of the game's id. Every name is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LiveResponse } from '../../domain/contracts/live'
import { householdCheckoutInfoResponseSchema } from '../../domain/contracts/registration'
import { onRequestPatch as setResult } from '../../functions/api/admin/tournaments/[id]/games/[gameId]'
import { onRequestDelete as deleteRound } from '../../functions/api/admin/tournaments/[id]/rounds/[round]'
import { onRequestPost as publish } from '../../functions/api/admin/tournaments/[id]/rounds/[round]/publish'
import { onRequestGet as checkoutInfo, onRequestPost as startOrder } from '../../functions/api/registrations/household'
import { onRequestPost as payNow } from '../../functions/api/registrations/[id]/pay'
import { onRequestGet as liveGet } from '../../functions/api/tournaments/[id]/live'
import { onRequestGet as manageGet } from '../../functions/api/admin/tournaments/[id]/manage'
import { onRequestGet as publicGet } from '../../functions/api/tournaments/[id]'
import { finishedEvents } from '../../functions/utils/results/archive'
import { liveNowEvents } from '../../functions/utils/live/liveNow'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'
import { publishRound, seedGame, seedPlayedEvent, type LiveSeed } from './liveFactories'

vi.mock('../../functions/utils/registration/checkout', () => ({ HOUSEHOLD_CHECKOUT_ON: true }))
vi.mock('../../functions/utils/live/publishSwitch', () => ({ PUBLISH_ROUNDS_ON: true }))

beforeEach(() => { resetHarness(); vi.stubGlobal('caches', undefined) })
afterEach(() => vi.unstubAllGlobals())

const live = async (s: LiveSeed) => (await invoke(liveGet, { params: { id: s.tournamentId } })).json<LiveResponse>()

describe('an order whose payment page was closed', () => {
  it('is named to its payer for that event alone, and Pay now leads back to it', async () => {
    const payer = await seedMember({ membershipStatus: 'active' })
    const t = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }] })
    const order = await (await invoke(startOrder, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: 'closed-page-1', players: [{ section: 'Open' }] } })).json<{ orderId: string }>()

    const info = async (as: string, id: string) => householdCheckoutInfoResponseSchema.parse(
      await (await invoke(checkoutInfo, { as, path: `/api/registrations/household?tournamentId=${id}` })).json())
    expect((await info(payer, t)).openOrderId).toBe(order.orderId)
    expect((await info(payer, await seedTournament())).openOrderId).toBeNull()
    expect((await info(await seedMember(), t)).openOrderId).toBeNull()

    const entry = await env.DB.prepare('SELECT id FROM registrations WHERE tournament_id = ? AND member_id = ?').bind(t, payer).first<{ id: string }>()
    const answer = await invoke(payNow, { method: 'POST', as: payer, params: { id: entry!.id } })
    expect(answer.status).toBe(200)
    expect((await answer.json<{ paymentUrl: string }>()).paymentUrl).toContain(`/tournaments/${t}/register?order=${order.orderId}`)
    // Someone else who may act for the entry did not make the order, so is told whose it is to pay.
    expect((await invoke(payNow, { method: 'POST', as: await seedAdmin(), params: { id: entry!.id } })).status).toBe(409)

    await env.DB.prepare(`UPDATE registration_orders SET status = 'review' WHERE id = ?`).bind(order.orderId).run()
    expect((await info(payer, t)).openOrderId).toBeNull()
    expect((await invoke(payNow, { method: 'POST', as: payer, params: { id: entry!.id } })).status).toBe(409)
  })
})

describe('an extra round', () => {
  it('can be published once it is paired, and not before', async () => {
    const s = await seedPlayedEvent({ rounds: 1 })
    const admin = await seedAdmin()
    const post = (round: number) => invoke(publish, { method: 'POST', params: { id: s.tournamentId, round: String(round) }, as: admin })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1], result: '1/2-1/2' })
    expect((await post(1)).status).toBe(200)
    expect((await post(2)).status).toBe(400)
    await seedGame(s, { round: 2, board: 1, white: s.players[1], black: s.players[0] })
    expect((await post(2)).status).toBe(200)
    expect((await live(s)).games.map((g) => g.round)).toEqual([1, 2])
  })

  it('orders the two who played it everywhere standings are read, and changes no score', async () => {
    const s = await seedPlayedEvent({ rounds: 1 })
    const admin = await seedAdmin()
    const [first, second, third, fourth] = s.players
    await seedGame(s, { round: 1, board: 1, white: first, black: fourth, result: '1-0' })
    await seedGame(s, { round: 1, board: 2, white: second, black: third, result: '1-0' })
    const prizes = { place: [{ amount: 100, label: 'Trophy' }, { amount: 50 }] }
    await env.DB.prepare('UPDATE tournament_sections SET prizes_json = ? WHERE id = ?').bind(JSON.stringify(prizes), s.sectionId).run()
    await seedGame(s, { round: 2, board: 1, white: second, black: first, result: '1-0' })
    await env.DB.prepare(`UPDATE tournaments SET status = 'completed', date = '2026-10-24', end_date = NULL, is_rated = 1 WHERE id = ?`).bind(s.tournamentId).run()

    type Row = { member_id: string; score: number; placeLabel: string; playoff?: true }
    type Answer = { standings: Row[]; prizes: Array<{ member_id: string; cash: number; items: string[] }> }
    const manage = await (await invoke(manageGet, { as: admin, params: { id: s.tournamentId } })).json<Answer>()
    const open = await (await invoke(publicGet, { params: { id: s.tournamentId } })).json<Answer>()
    for (const standings of [manage.standings, open.standings, (await live(s)).standings as Row[]]) {
      expect(standings.slice(0, 2).map((r) => [r.member_id, r.score, r.placeLabel, r.playoff])).toEqual([[second, 1, '1', true], [first, 1, '2', true]])
      expect(standings.slice(2).every((r) => r.score === 0 && r.placeLabel === '3-4' && !('playoff' in r))).toBe(true)
    }
    // Cash is still split by score; the trophy goes to the playoff's winner.
    for (const list of [manage.prizes, open.prizes]) {
      expect(list.map((p) => [p.member_id, p.cash, p.items])).toEqual([[second, 75, ['Trophy (1st)']], [first, 75, []]])
    }
    const archived = (await finishedEvents(env.DB, { limit: 50 })).find((e) => e.id === s.tournamentId)
    expect(archived?.winners).toEqual([{ section: 'Open', names: ['Blake Sample'] }])
  })
})

describe('a published round that is deleted', () => {
  it('leaves the event on the latest round still published, and not live once none is', async () => {
    const s = await seedPlayedEvent()
    const admin = await seedAdmin()
    const params = (round: number) => ({ id: s.tournamentId, round: String(round) })
    for (const round of [1, 2]) {
      await seedGame(s, { round, board: 1, white: s.players[0], black: s.players[round], result: '1-0' })
      expect((await invoke(publish, { method: 'POST', params: params(round), as: admin })).status).toBe(200)
    }
    const remove = (round: number) => invoke(deleteRound, { method: 'DELETE', params: params(round), path: `/api/admin/tournaments/${s.tournamentId}/rounds/${round}?section=Open`, as: admin })
    expect((await remove(2)).status).toBe(200)
    expect((await live(s)).tournament).toMatchObject({ currentRound: 1, liveState: 'live' })
    expect((await remove(1)).status).toBe(200)
    expect((await live(s)).tournament).toMatchObject({ currentRound: null, liveState: 'idle' })
  })
})

describe('a completed event', () => {
  it('reads as finished, is no longer being played, and ranks nobody who withdrew without a game', async () => {
    const s = await seedPlayedEvent({ live: true, currentRound: 1 })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1], result: '1-0' })
    await publishRound(s, 1)
    // Players 2 (played) and 4 (never did) both withdrew.
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = '2026-10-24T15:00:00Z' WHERE tournament_id = ? AND member_id IN (?, ?)`)
      .bind(s.tournamentId, s.players[1], s.players[3]).run()
    expect((await live(s)).tournament.liveState).toBe('live')

    await env.DB.prepare(`UPDATE tournaments SET status = 'completed' WHERE id = ?`).bind(s.tournamentId).run()
    const done = await live(s)
    expect(done.tournament.liveState).toBe('finished')
    expect(done.standings.map((r) => r.member_id).sort()).toEqual([s.players[0], s.players[1], s.players[2]].sort())
    expect((await liveNowEvents(env.DB, Date.now())).map((e) => e.tournamentId)).not.toContain(s.tournamentId)
  })
})

describe('a result conflict', () => {
  it('is answered with what the board holds and who set it, for an id longer than a LIKE pattern may be', async () => {
    const s = await seedPlayedEvent()
    const director = await seedAdmin()
    const id = `game-a-spring-open-with-a-long-name-at-the-practice-hall-${s.tournamentId}-r1-b1`
    await env.DB.prepare(
      `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result, section_id) VALUES (?, ?, 1, 1, 'Open', ?, ?, 'pending', ?)`,
    ).bind(id, s.tournamentId, s.players[0], s.players[1], s.sectionId).run()
    const set = (result: string, expectedResult: string) => invoke(setResult, { method: 'PATCH', as: director, params: { id: s.tournamentId, gameId: id }, body: { result, expectedResult } })
    expect((await set('1-0', 'pending')).status).toBe(200)
    const clash = await set('0-1', 'pending')
    expect(clash.status).toBe(409)
    expect(await clash.json()).toMatchObject({ current: { result: '1-0', enteredBy: expect.any(String) } })
  })
})
