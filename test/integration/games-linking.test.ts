// test/integration/games-linking.test.ts — tying a game to its tournament game and linking it from the crosstable (WS15 part 7).
//
// - The picker, GET /api/me/tournament-games: every tournament game the
//   caller or a child they look after played or is playing, past and
//   current events, newest event first, the game being played now first.
// - Tying and linking: 403 for a game neither the caller nor a child they
//   look after played; 400 linking an untied game; 409 for a second linked
//   game for one tournament game, whose copy stays private.
// - GET /api/tournaments/:id/scanned-games lists the linked games, never the
//   private ones, with which rows show each; public, max-age=60, and private,
//   no-store for a hidden event its managers read.
// - Taking a game off: the owner, the event's directors and LCA admins,
//   the last two in the activity log; anyone else is refused.
// The opponent's notice and Hide, and the key game, wait for the
// notifications outbox, My LCA's Today and the event's finalize; they are
// not built here. Every person and event is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedTournament, seedTournamentDirector } from './factories'
import { seedChild, seedPairing, seedScannedGame } from './scannerFixtures'
import { onRequestPatch as gamePatch } from '../../functions/api/games/[id]'
import { onRequestGet as pickerGet } from '../../functions/api/me/tournament-games'
import { onRequestGet as eventGames } from '../../functions/api/tournaments/[id]/scanned-games'
import { onRequestPost as unlinkPost } from '../../functions/api/admin/tournaments/[id]/scanned-games/[scannedGameId]/unlink'

beforeEach(resetHarness)

const patch = (as: string, id: string, body: unknown) => invoke(gamePatch, { method: 'PATCH', as, params: { id }, body })
const unlink = (as: string | undefined, id: string, scannedGameId: string) => invoke(unlinkPost, { method: 'POST', as, params: { id, scannedGameId } })
const listed = (id: string, as?: string) => invoke(eventGames, { params: { id }, as })
const row = (id: string) => env.DB.prepare('SELECT * FROM scanned_games WHERE id = ?').bind(id).first<Record<string, unknown>>()

describe('the picker', () => {
  it('lists every tournament game of the caller and the children they look after, newest event first, the game being played now first', async () => {
    const parent = await seedMember({ fullName: 'Dana Example' })
    const child = await seedChild(parent, { fullName: 'Priya Shah' })
    const opponent = await seedMember({ fullName: 'Marcus Landry' })
    const past = await seedTournament({ name: 'Example Spring Open', date: '2026-03-14', status: 'completed' })
    const current = await seedTournament({ name: 'Example Fall Open', date: '2026-12-12', status: 'active' })
    const old1 = await seedPairing({ tournamentId: past, white: parent, black: opponent, round: 1, board: 3, result: '1-0' })
    const old2 = await seedPairing({ tournamentId: past, white: opponent, black: parent, round: 2, board: 1, result: '1/2-1/2' })
    const r1 = await seedPairing({ tournamentId: current, white: child, black: opponent, round: 1, board: 6, result: '0-1' })
    const r2 = await seedPairing({ tournamentId: current, white: opponent, black: child, round: 2, board: 4 })
    // Someone else's game in the same event is not listed.
    await seedPairing({ tournamentId: current, white: opponent, black: await seedMember(), round: 2, board: 1 })

    const res = await invoke(pickerGet, { as: parent })
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Cache-Control')).toBe('no-store')
    const { games } = await res.json<{ games: Array<Record<string, unknown>> }>()
    expect(games.map((g) => g.tournamentGameId)).toEqual([r2, r1, old2, old1])
    expect(games[0]).toEqual({
      tournamentGameId: r2, tournamentId: current, eventName: 'Example Fall Open', date: '2026-12-12', dateLabel: 'Sat, Dec 12',
      section: 'Open', round: 2, board: 4, colour: 'black', memberId: child, opponentName: 'Marcus Landry', result: 'pending',
      linked: false, current: true,
    })
    expect(games.filter((g) => g.current)).toHaveLength(1)
    expect(games[2]).toMatchObject({ memberId: parent, colour: 'black', result: '1/2-1/2', current: false })
    // The child sees their own games, and not the parent's.
    const own = await (await invoke(pickerGet, { as: child })).json<{ games: Array<{ tournamentGameId: string }> }>()
    expect(own.games.map((g) => g.tournamentGameId)).toEqual([r2, r1])
    expect((await invoke(pickerGet, {})).status).toBe(401)
  })
})

describe('tying and linking', () => {
  async function setup() {
    const owner = await seedMember({ fullName: 'Marcus Landry' })
    const opponent = await seedMember({ fullName: 'Priya Shah' })
    const tournamentId = await seedTournament({ name: 'Example Open' })
    const tg = await seedPairing({ tournamentId, white: owner, black: opponent, round: 4, board: 6, result: '1-0' })
    const { id } = await seedScannedGame({ memberId: owner })
    return { owner, opponent, tournamentId, tg, id }
  }

  it('ties a game to a tournament game the caller played, and refuses with 403 one neither they nor a child they look after played', async () => {
    const { owner, tournamentId, tg, id } = await setup()
    const other = await seedPairing({ tournamentId, white: await seedMember(), black: await seedMember(), round: 4, board: 7 })
    const refused = await patch(owner, id, { tournamentGameId: other })
    expect(refused.status).toBe(403)
    expect(await refused.json()).toEqual({ error: 'You can only pick a game you, or a child you look after, played.' })
    expect((await patch(owner, id, { linked: true, tournamentGameId: other })).status).toBe(403)
    expect(await row(id)).toMatchObject({ game_id: null, linked_at: null })
    const tied = await patch(owner, id, { tournamentGameId: tg })
    expect(tied.status).toBe(200)
    expect((await tied.json<{ game: Record<string, unknown> }>()).game).toMatchObject({ tournamentGameId: tg, linked: false })
  })

  it('a guardian ties a game to a child\'s tournament game, and the game is filed under the child', async () => {
    const parent = await seedMember()
    const child = await seedChild(parent)
    const tournamentId = await seedTournament()
    const tg = await seedPairing({ tournamentId, white: child, black: await seedMember() })
    const { id } = await seedScannedGame({ memberId: parent })
    expect((await patch(parent, id, { tournamentGameId: tg })).status).toBe(200)
    expect(await row(id)).toMatchObject({ game_id: tg, member_id: child })
  })

  it('refuses to link an untied game, links a tied one, and refuses a second linked game for the same tournament game with 409, whose copy stays private', async () => {
    const { owner, opponent, tournamentId, tg, id } = await setup()
    expect((await patch(owner, id, { linked: true })).status).toBe(400)
    const linked = await patch(owner, id, { tournamentGameId: tg, linked: true })
    expect(linked.status).toBe(200)
    expect((await linked.json<{ game: Record<string, unknown> }>()).game).toMatchObject({ linked: true, tournamentGameId: tg })
    expect(await row(id)).toMatchObject({ linked_by: owner })

    const theirs = await seedScannedGame({ memberId: opponent, gameId: tg })
    const second = await patch(opponent, theirs.id, { linked: true })
    expect(second.status).toBe(409)
    expect(await second.json()).toEqual({ error: 'This game is already on the crosstable' })
    expect(await row(theirs.id)).toMatchObject({ linked_at: null, share_slug: null })

    const res = await listed(tournamentId)
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Cache-Control')).toBe('public, max-age=60')
    const body = await res.json<{ games: Array<Record<string, unknown>>; keyGameId: string | null }>()
    expect(body).toEqual({
      games: [{
        id, tournamentGameId: tg, section: 'Open', round: 4, board: 6, whiteName: 'Marcus Landry', blackName: 'Priya Shah',
        result: null, moveCount: 3, pgn: expect.any(String), finalFen: expect.any(String), shownOn: { white: true, black: true },
      }],
      keyGameId: null,
    })
  })

  it('keeps linking closed while a move is left to check', async () => {
    const owner = await seedMember()
    const tournamentId = await seedTournament()
    const tg = await seedPairing({ tournamentId, white: owner, black: await seedMember() })
    const { id } = await seedScannedGame({ memberId: owner, gameId: tg, status: 'to_check', flagsOpen: 1, pgn: null })
    expect((await patch(owner, id, { linked: true })).status).toBe(409)
  })

  it('a tie that changes, or is undone, takes the game off the old crosstable', async () => {
    const { owner, tournamentId, tg, id } = await setup()
    await patch(owner, id, { tournamentGameId: tg, linked: true })
    const r5 = await seedPairing({ tournamentId, white: owner, black: await seedMember(), round: 5, board: 2 })
    expect((await (await patch(owner, id, { tournamentGameId: r5 })).json<{ game: Record<string, unknown> }>()).game).toMatchObject({ linked: false, tournamentGameId: r5 })
    await patch(owner, id, { linked: true })
    expect((await (await patch(owner, id, { tournamentGameId: null })).json<{ game: Record<string, unknown> }>()).game).toMatchObject({ linked: false, tournamentGameId: null })
    expect((await (await listed(tournamentId)).json<{ games: unknown[] }>()).games).toEqual([])
  })

  it('lists only linked games, and a game whose tournament game is gone is not listed', async () => {
    const { owner, tournamentId, tg, id } = await setup()
    // A private tied game is never listed.
    expect((await (await listed(tournamentId)).json<{ games: unknown[] }>()).games).toEqual([])
    await patch(owner, id, { tournamentGameId: tg, linked: true })
    await env.DB.prepare('DELETE FROM tournament_games WHERE id = ?').bind(tg).run()
    expect((await (await listed(tournamentId)).json<{ games: unknown[] }>()).games).toEqual([])
    expect(await row(id)).toMatchObject({ game_id: null })
  })

  it('shows the game on the owner\'s row only once the opponent has hidden it from theirs', async () => {
    const { owner, opponent, tournamentId, tg, id } = await setup()
    await patch(owner, id, { tournamentGameId: tg, linked: true })
    await env.DB.prepare("UPDATE scanned_games SET hidden_by_opponent_at = datetime('now'), hidden_by = ? WHERE id = ?").bind(opponent, id).run()
    const { games } = await (await listed(tournamentId)).json<{ games: Array<{ shownOn: unknown }> }>()
    expect(games[0].shownOn).toEqual({ white: true, black: false })
  })

  it('answers a hidden event only to the people who manage it, private and no-store', async () => {
    const tournamentId = await seedTournament({ isVisible: false })
    const director = await seedMember()
    await seedTournamentDirector(tournamentId, director)
    const signedOut = await listed(tournamentId)
    expect(signedOut.status).toBe(404)
    expect((await listed(tournamentId, await seedMember())).status).toBe(404)
    const managed = await listed(tournamentId, director)
    expect(managed.status).toBe(200)
    expect(managed.response.headers.get('Cache-Control')).toBe('private, no-store')
    expect((await listed('no-such-event')).status).toBe(404)
  })
})

describe('taking a game off the crosstable', () => {
  async function linkedGame() {
    const owner = await seedMember()
    const tournamentId = await seedTournament({ name: 'Example Open' })
    const tg = await seedPairing({ tournamentId, white: owner, black: await seedMember(), round: 2, board: 3 })
    const { id } = await seedScannedGame({ memberId: owner, gameId: tg, linked: true })
    return { owner, tournamentId, id }
  }
  const logRows = (id: string) => env.DB.prepare("SELECT actor_id, target_member_id, target_label, detail FROM admin_audit_log WHERE action = 'scanned_game_unlinked' AND json_extract(detail, '$.scanned_game_id') = ? ORDER BY rowid")
    .bind(id).all<Record<string, unknown>>()

  it('the owner takes it off, and the game stays private in My games', async () => {
    const { owner, id } = await linkedGame()
    const res = await patch(owner, id, { linked: false })
    expect((await res.json<{ game: Record<string, unknown> }>()).game).toMatchObject({ linked: false })
    expect(await row(id)).toMatchObject({ linked_at: null })
    expect((await logRows(id)).results).toEqual([])
  })

  it('the event\'s director and an LCA admin take it off, each removal in the activity log', async () => {
    const { owner, tournamentId, id } = await linkedGame()
    const director = await seedMember()
    await seedTournamentDirector(tournamentId, director)
    const res = await unlink(director, tournamentId, id)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ unlinked: true, id })
    expect(await row(id)).toMatchObject({ linked_at: null, game_id: expect.any(String), member_id: owner })
    // Already off: nothing to take off, and no second row.
    expect((await unlink(director, tournamentId, id)).status).toBe(404)

    await env.DB.prepare("UPDATE scanned_games SET linked_at = datetime('now') WHERE id = ?").bind(id).run()
    const admin = await seedAdmin()
    expect((await unlink(admin, tournamentId, id)).status).toBe(200)
    const { results } = await logRows(id)
    expect(results.map((r) => [r.actor_id, r.target_member_id, r.target_label, JSON.parse(String(r.detail))])).toEqual([
      [director, owner, 'Example Open', { tournament_id: tournamentId, scanned_game_id: id, section: 'Open', round: 2, board: 3 }],
      [admin, owner, 'Example Open', { tournament_id: tournamentId, scanned_game_id: id, section: 'Open', round: 2, board: 3 }],
    ])
  })

  it('refuses a director of another event, a member and the opponent, and signed out, writing nothing', async () => {
    const { tournamentId, id } = await linkedGame()
    const otherDirector = await seedMember()
    await seedTournamentDirector(await seedTournament(), otherDirector)
    for (const who of [otherDirector, await seedMember()]) {
      const res = await unlink(who, tournamentId, id)
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: 'Forbidden' })
    }
    expect((await unlink(undefined, tournamentId, id)).status).toBe(401)
    // A director names a game of another event: 404.
    const director = await seedMember()
    const elsewhere = await seedTournament()
    await seedTournamentDirector(elsewhere, director)
    expect((await unlink(director, elsewhere, id)).status).toBe(404)
    expect(await row(id)).toMatchObject({ linked_at: expect.any(String) })
    expect((await logRows(id)).results).toEqual([])
  })
})
