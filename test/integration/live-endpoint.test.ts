// test/integration/live-endpoint.test.ts
// GET /api/tournaments/:id/live (WS07): what a visitor can see of one event.
// A round shows after it is published; a result shows once a director has
// entered it; the ETag answers 304 until something visible changes; a player's
// report changes nothing; a hidden draft answers as the event endpoint does,
// private and never cached. Every name is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as liveGet } from '../../functions/api/tournaments/[id]/live'
import type { LiveResponse } from '../../domain/contracts/live'
import { seedAdmin, seedMember } from './factories'
import { invoke, resetHarness } from './harness'
import { publishRound, seedGame, seedPlayedEvent } from './liveFactories'

beforeEach(async () => {
  resetHarness()
  vi.stubGlobal('caches', undefined)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM result_reports'),
    env.DB.prepare('DELETE FROM round_publications'),
    env.DB.prepare('DELETE FROM tournament_games'),
  ])
})
afterEach(() => { vi.unstubAllGlobals() })

const read = (id: string, opts: Parameters<typeof invoke>[1] = {}) =>
  invoke(liveGet, { path: `/api/tournaments/${id}/live`, params: { id }, ...opts })

describe('GET /api/tournaments/:id/live', () => {
  it('answers 404 for an event that is not there', async () => {
    expect((await read('nope')).status).toBe(404)
  })

  it('shows only the rounds a director has published', async () => {
    const s = await seedPlayedEvent({ live: true })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    await seedGame(s, { round: 2, board: 1, white: s.players[1], black: s.players[2] })
    await publishRound(s, 1)
    const live = await (await read(s.tournamentId)).json<LiveResponse>()
    expect(live.games.map((g) => g.round)).toEqual([1])
    expect(live.publications).toHaveLength(1)
    expect(live.tournament.currentRound).toBe(1)
  })

  it('shows every game of a finished event that has no publication at all', async () => {
    const s = await seedPlayedEvent({ status: 'completed' })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1], result: '1-0' })
    const live = await (await read(s.tournamentId)).json<LiveResponse>()
    expect(live.games).toHaveLength(1)
    expect(live.progress).toEqual({ round: 1, confirmed: 1, total: 1 })
  })

  it('shows no game of an event under way before any round is published', async () => {
    const s = await seedPlayedEvent({ live: true })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    const live = await (await read(s.tournamentId)).json<LiveResponse>()
    expect(live.games).toEqual([])
  })

  it('keeps an undecided game pending and counts only entered results in the standings', async () => {
    const s = await seedPlayedEvent({ live: true })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1], result: '1-0' })
    await seedGame(s, { round: 1, board: 2, white: s.players[2], black: s.players[3] })
    await publishRound(s, 1)
    const live = await (await read(s.tournamentId)).json<LiveResponse>()
    expect(live.games.find((g) => g.board === 2)?.result).toBe('pending')
    expect(live.progress).toEqual({ round: 1, confirmed: 1, total: 2 })
    const top = live.standings.filter((r) => r.score === 1)
    expect(top.map((r) => r.member_id)).toEqual([s.players[0]])
  })

  it('answers 304 with the same ETag until something visible changes', async () => {
    const s = await seedPlayedEvent({ live: true })
    const gameId = await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    await publishRound(s, 1)
    const first = await read(s.tournamentId)
    const etag = first.response.headers.get('ETag')
    expect(etag).toMatch(/^"[0-9a-f]+"$/)
    expect(first.response.headers.get('Cache-Control')).toContain('s-maxage=5')
    const again = await read(s.tournamentId, { headers: { 'If-None-Match': etag as string } })
    expect(again.status).toBe(304)
    await env.DB.prepare(`UPDATE tournament_games SET result = '1-0' WHERE id = ?`).bind(gameId).run()
    const changed = await read(s.tournamentId, { headers: { 'If-None-Match': etag as string } })
    expect(changed.status).toBe(200)
    expect(changed.response.headers.get('ETag')).not.toBe(etag)
  })

  it('is unchanged by a player report: same version, same pairings', async () => {
    const s = await seedPlayedEvent({ live: true })
    const gameId = await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    await publishRound(s, 1)
    const before = await (await read(s.tournamentId)).json<LiveResponse>()
    await env.DB.prepare(
      `INSERT INTO result_reports (game_id, tournament_id, round, reporter_member_id, reporter_side, result) VALUES (?, ?, 1, ?, 'white', '1-0')`,
    ).bind(gameId, s.tournamentId, s.players[0]).run()
    const after = await (await read(s.tournamentId)).json<LiveResponse>()
    expect(after.version).toBe(before.version)
    expect(after.games).toEqual(before.games)
  })

  it('shows a renamed section under its new name without moving its games', async () => {
    const s = await seedPlayedEvent({ live: true })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    await publishRound(s, 1)
    await env.DB.prepare('UPDATE tournament_sections SET name = ? WHERE id = ?').bind('Championship', s.sectionId).run()
    const live = await (await read(s.tournamentId)).json<LiveResponse>()
    expect(live.games[0].section).toBe('Championship')
    expect(live.games[0].sectionId).toBe(s.sectionId)
  })

  it('answers a hidden draft only to the people who manage it, privately', async () => {
    const s = await seedPlayedEvent({ isVisible: false })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    expect((await read(s.tournamentId)).status).toBe(404)
    const someone = await seedMember()
    expect((await read(s.tournamentId, { as: someone })).status).toBe(404)
    const admin = await seedAdmin()
    const answer = await read(s.tournamentId, { as: admin })
    expect(answer.status).toBe(200)
    expect(answer.response.headers.get('Cache-Control')).toBe('private, no-store')
  })
})
