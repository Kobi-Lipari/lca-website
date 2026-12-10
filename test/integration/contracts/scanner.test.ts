// test/integration/contracts/scanner.test.ts
//
// Each of the scanner's endpoints (WS15) to its contract in
// domain/contracts/scanner.ts, one case for each route and method, on the
// database every integration test runs on, with the reading service stubbed
// by the harness: the upload's 202 and its 429 and 403; a job's state; My
// games with a tournament card and a game outside tournaments; the picker;
// one game read, changed and removed; a shared game; a guardian's OK; an
// event's linked games; and a director taking a game off. The refusals are
// the shared error body, or the two bodies of their own the scanner adds.
// Every person and event here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema, membershipRequiredBodySchema, scanLimitBodySchema } from '../../../domain/contracts'
import { scanDay } from '../../../domain/scanner/scanDay'
import { onRequestGet as jobGet } from '../../../functions/api/scan/jobs/[id]'
import { onRequestGet as myGames } from '../../../functions/api/me/games'
import { onRequestGet as picker } from '../../../functions/api/me/tournament-games'
import { onRequestDelete as gameDelete, onRequestGet as gameGet, onRequestPatch as gamePatch } from '../../../functions/api/games/[id]'
import { onRequestGet as sharedGet } from '../../../functions/api/games/shared/[slug]'
import { onRequestPut as sharingPut } from '../../../functions/api/me/children/[id]/game-sharing'
import { onRequestGet as eventGames } from '../../../functions/api/tournaments/[id]/scanned-games'
import { onRequestPost as unlinkPost } from '../../../functions/api/admin/tournaments/[id]/scanned-games/[scannedGameId]/unlink'
import { seedMember, seedTournament, seedTournamentDirector } from '../factories'
import { expectContract, flushWaitUntil, invoke, resetHarness } from '../harness'
import { postScan, seedChild, seedPairing, seedScannedGame } from '../scannerFixtures'

beforeEach(resetHarness)

describe('POST /api/scan/jobs, to its contract', () => {
  it('answers 202 with the job, its draft and the scans left, and its refusals in their bodies', async () => {
    const member = await seedMember()
    const created = await postScan(member, [{}, {}])
    expect(created.status).toBe(202)
    const body = await expectContract(created, contracts['scan/jobs'].POST.response)
    expect(body.scansLeftToday).toBe(18)
    expect(contracts['scan/jobs'].POST.request.safeParse({ gameId: 'tg-1' }).success).toBe(true)
    expect(contracts['scan/jobs'].POST.request.safeParse({ kind: 'director' }).success).toBe(false)
    await flushWaitUntil()

    await env.DB.prepare('UPDATE scan_usage SET count = 20 WHERE member_id = ? AND day = ?').bind(member, scanDay()).run()
    const limited = await postScan(member)
    expect(limited.status).toBe(429)
    await expectContract(limited, scanLimitBodySchema)

    const notMember = await postScan(await seedMember({ membershipStatus: 'expired' }))
    expect(notMember.status).toBe(403)
    await expectContract(notMember, membershipRequiredBodySchema)
    await expectContract(await postScan(undefined), errorBodySchema)
  })
})

describe('GET /api/scan/jobs/:id, to its contract', () => {
  it('answers the job\'s state, and 404 in the shared body to anyone else', async () => {
    const member = await seedMember()
    const { jobId } = await (await postScan(member)).json<{ jobId: string }>()
    await flushWaitUntil()
    const res = await invoke(jobGet, { as: member, params: { id: jobId } })
    expect(await expectContract(res, contracts['scan/jobs/[id]'].GET.response)).toMatchObject({ status: 'read', stage: 'ready' })
    await expectContract(await invoke(jobGet, { as: await seedMember(), params: { id: jobId } }), errorBodySchema)
  })
})

describe('GET /api/me/games, to its contract', () => {
  it('answers the profiles, a tournament card with its slots, and the games outside tournaments', async () => {
    const parent = await seedMember({ fullName: 'Dana Example' })
    const child = await seedChild(parent, { fullName: 'Priya Shah' })
    const tournamentId = await seedTournament({ name: 'Example Open', date: '2026-10-24', rounds: 3 })
    const r1 = await seedPairing({ tournamentId, white: child, black: await seedMember({ fullName: 'Marcus Landry' }), round: 1, board: 6, result: '1-0' })
    await seedPairing({ tournamentId, white: await seedMember(), black: child, round: 2, board: 4 })
    await seedScannedGame({ memberId: child, gameId: r1 })
    await seedScannedGame({ memberId: parent, status: 'to_check', flagsOpen: 2, pgn: null })
    const body = await expectContract(await invoke(myGames, { as: parent }), contracts['me/games'].GET.response)
    expect(body.tournaments).toHaveLength(1)
    expect(body.tournaments[0]).toMatchObject({ memberId: child, section: 'Open', rounds: 3, roundsScanned: 1 })
    expect(body.tournaments[0].slots.map((s) => [s.round, s.colour, s.gameId !== null])).toEqual([[1, 'white', true], [2, 'black', false], [3, null, false]])
    expect(body.otherGames).toHaveLength(1)
    expect(body.scansLeftToday).toBe(20)
  })
})

describe('GET /api/me/tournament-games, to its contract', () => {
  it('answers the caller\'s tournament games', async () => {
    const member = await seedMember()
    const tournamentId = await seedTournament({ date: '2026-10-24' })
    await seedPairing({ tournamentId, white: member, black: await seedMember() })
    const body = await expectContract(await invoke(picker, { as: member }), contracts['me/tournament-games'].GET.response)
    expect(body.games).toHaveLength(1)
  })
})

describe('/api/games/:id, to its contracts', () => {
  it('GET answers the game; PATCH answers it changed; PATCH with Keep in My games unticked and DELETE answer it removed', async () => {
    const member = await seedMember()
    const { id } = await seedScannedGame({ memberId: member })
    await expectContract(await invoke(gameGet, { as: member, params: { id } }), contracts['games/[id]'].GET.response)
    const changed = await invoke(gamePatch, { method: 'PATCH', as: member, params: { id }, body: { shared: true, details: { round: 2 } } })
    expect(await expectContract(changed, contracts['games/[id]'].PATCH.response)).toMatchObject({ game: { round: 2, shared: true } })
    expect(contracts['games/[id]'].PATCH.request.safeParse({ fixes: [{ ply: 3 }], flagsOpen: 0 }).success).toBe(true)
    const removed = await invoke(gamePatch, { method: 'PATCH', as: member, params: { id }, body: { keepInMyGames: false } })
    await expectContract(removed, contracts['games/[id]'].PATCH.response)
    const other = await seedScannedGame({ memberId: member })
    await expectContract(await invoke(gameDelete, { method: 'DELETE', as: member, params: { id: other.id } }), contracts['games/[id]'].DELETE.response)
    await expectContract(await invoke(gameGet, { as: member, params: { id } }), errorBodySchema)
  })
})

describe('GET /api/games/shared/:slug, to its contract', () => {
  it('answers the shared game, never the photo, and 404 in the shared body once off', async () => {
    const member = await seedMember()
    const { id } = await seedScannedGame({ memberId: member, shareSlug: 'abcdefghijkmnpqr' })
    expect(id).toBeTruthy()
    const body = await expectContract(await invoke(sharedGet, { params: { slug: 'abcdefghijkmnpqr' } }), contracts['games/shared/[slug]'].GET.response)
    expect(Object.keys(body.game)).not.toContain('photo')
    await expectContract(await invoke(sharedGet, { params: { slug: 'zzzzzzzzzzzzzzzz' } }), errorBodySchema)
  })
})

describe('PUT /api/me/children/:id/game-sharing, to its contract', () => {
  it('answers the OK given and taken away', async () => {
    const parent = await seedMember()
    const child = await seedChild(parent)
    const put = (allowed: boolean) => invoke(sharingPut, { method: 'PUT', as: parent, params: { id: child }, body: { allowed } })
    expect(await expectContract(await put(true), contracts['me/children/[id]/game-sharing'].PUT.response)).toMatchObject({ allowed: true })
    expect(await expectContract(await put(false), contracts['me/children/[id]/game-sharing'].PUT.response)).toMatchObject({ allowed: false, allowedAt: null })
    expect(contracts['me/children/[id]/game-sharing'].PUT.request.safeParse({ allowed: 'yes' }).success).toBe(false)
  })
})

describe('GET /api/tournaments/:id/scanned-games, to its contract', () => {
  it('answers the event\'s linked games and the key game', async () => {
    const owner = await seedMember()
    const tournamentId = await seedTournament()
    const tg = await seedPairing({ tournamentId, white: owner, black: await seedMember() })
    await seedScannedGame({ memberId: owner, gameId: tg, linked: true })
    const body = await expectContract(await invoke(eventGames, { params: { id: tournamentId } }), contracts['tournaments/[id]/scanned-games'].GET.response)
    expect(body.games).toHaveLength(1)
    await expectContract(await invoke(eventGames, { params: { id: 'no-such-event' } }), errorBodySchema)
  })
})

describe('POST /api/admin/tournaments/:id/scanned-games/:scannedGameId/unlink, to its contract', () => {
  it('answers the game taken off, and its refusals in the shared body', async () => {
    const owner = await seedMember()
    const tournamentId = await seedTournament()
    const director = await seedMember()
    await seedTournamentDirector(tournamentId, director)
    const tg = await seedPairing({ tournamentId, white: owner, black: await seedMember() })
    const { id } = await seedScannedGame({ memberId: owner, gameId: tg, linked: true })
    const route = contracts['admin/tournaments/[id]/scanned-games/[scannedGameId]/unlink'].POST
    await expectContract(await invoke(unlinkPost, { method: 'POST', as: owner, params: { id: tournamentId, scannedGameId: id } }), errorBodySchema)
    await expectContract(await invoke(unlinkPost, { method: 'POST', as: director, params: { id: tournamentId, scannedGameId: id } }), route.response)
    await expectContract(await invoke(unlinkPost, { method: 'POST', as: director, params: { id: tournamentId, scannedGameId: id } }), errorBodySchema)
  })
})
