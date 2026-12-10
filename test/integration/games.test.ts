// test/integration/games.test.ts — GET, PATCH and DELETE /api/games/:id, the photo, and the shared link (WS15).
//
// - Who may open a game: its profile's own login and that profile's
//   guardians; a stranger, an LCA admin and the opponent get the same 404 as
//   an unknown id; signed out 401.
// - PATCH: fixes read back by a second device's GET; details; whose game;
//   keep the photo; Keep this game in My games unticked, which removes the
//   game and its photo so GET /api/me/games no longer lists it; the share
//   link on, off and on again with a new link; the PGN written once no move
//   is left to check, and refused with 400 unless it replays as legal moves.
// - The photo: private, no-store, for the owner alone, and 410 "Photo not
//   kept" once it is gone.
// - DELETE with the photo, and with another player's copy of the same sheet
//   still holding the upload's photos.
// Every person is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { inBucket, PHOTO, SAMPLE_PGN, seedChild, seedPairing, seedScannedGame } from './scannerFixtures'
import { onRequestDelete as gameDelete, onRequestGet as gameGet, onRequestPatch as gamePatch } from '../../functions/api/games/[id]'
import { onRequestGet as photoGet } from '../../functions/api/games/[id]/photos/[page]'
import { onRequestGet as sharedGet } from '../../functions/api/games/shared/[slug]'
import { onRequestGet as myGames } from '../../functions/api/me/games'

beforeEach(resetHarness)

const get = (as: string | undefined, id: string) => invoke(gameGet, { as, params: { id } })
const patch = (as: string | undefined, id: string, body: unknown) => invoke(gamePatch, { method: 'PATCH', as, params: { id }, body })
const remove = (as: string | undefined, id: string) => invoke(gameDelete, { method: 'DELETE', as, params: { id } })
const photo = (as: string | undefined, id: string, page = '1') => invoke(photoGet, { as, params: { id, page } })
const shared = (slug: string) => invoke(sharedGet, { params: { slug } })
const row = (id: string) => env.DB.prepare('SELECT * FROM scanned_games WHERE id = ?').bind(id).first<Record<string, unknown>>()

interface Detail { game: Record<string, unknown> & { shareSlug: string | null; fixes: unknown[] | null } }

describe('who may open a game', () => {
  it('its owner and the owner\'s guardian read it; a stranger, an LCA admin and the opponent get 404; signed out 401', async () => {
    const parent = await seedMember()
    const child = await seedChild(parent)
    const opponent = await seedMember()
    const tournamentId = await seedTournament()
    const tg = await seedPairing({ tournamentId, white: child, black: opponent })
    const { id } = await seedScannedGame({ memberId: child, gameId: tg })

    for (const who of [child, parent]) {
      const res = await get(who, id)
      expect(res.status, who).toBe(200)
      expect(res.response.headers.get('Cache-Control')).toBe('no-store')
      expect((await res.json<Detail>()).game).toMatchObject({ id, memberId: child, junior: true, sharingAllowed: false })
    }
    for (const who of [await seedMember(), await seedAdmin(), opponent]) {
      const res = await get(who, id)
      expect(res.status, who).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found' })
    }
    expect((await get(undefined, id)).status).toBe(401)
    expect((await get(parent, 'no-such-game')).status).toBe(404)
    // The same for a change and a delete: nothing is written.
    expect((await patch(opponent, id, { details: { whiteName: 'Someone Else' } })).status).toBe(404)
    expect((await remove(await seedAdmin(), id)).status).toBe(404)
    expect(await row(id)).toMatchObject({ white_name: 'Player One' })
  })
})

describe('PATCH /api/games/:id', () => {
  it('keeps the fixes, read back by a second device, with the moves left to check', async () => {
    const member = await seedMember()
    const { id } = await seedScannedGame({ memberId: member, status: 'to_check', flagsOpen: null, pgn: null })
    const fixes = [{ ply: 13, san: 'Qxd7' }, { ply: 25, cut: true }]
    const res = await patch(member, id, { fixes, flagsOpen: 1 })
    expect(res.status).toBe(200)
    const second = await (await get(member, id)).json<Detail>()
    expect(second.game).toMatchObject({ fixes, flagsOpen: 1, state: 'to_check' })
  })

  it('changes the details, and refuses a detail that is not one', async () => {
    const member = await seedMember()
    const { id } = await seedScannedGame({ memberId: member })
    const res = await patch(member, id, { details: { whiteName: 'Marcus Landry', round: 4, board: 6, playedOn: '2026-10-24', result: '1/2-1/2', eventName: 'Club night' } })
    expect(res.status).toBe(200)
    expect((await res.json<Detail>()).game).toMatchObject({ whiteName: 'Marcus Landry', round: 4, board: 6, playedOn: '2026-10-24', result: '1/2-1/2', eventName: 'Club night' })
    expect((await patch(member, id, { details: { result: '½-½' } })).status).toBe(400)
    expect((await patch(member, id, { details: { round: 0 } })).status).toBe(400)
  })

  it('files a game under the caller or a child they look after, and refuses anyone else with 403', async () => {
    const parent = await seedMember()
    const child = await seedChild(parent)
    const { id } = await seedScannedGame({ memberId: parent })
    expect((await patch(parent, id, { memberId: child })).status).toBe(200)
    expect(await row(id)).toMatchObject({ member_id: child })
    const refused = await patch(parent, id, { memberId: await seedMember() })
    expect(refused.status).toBe(403)
    expect(await row(id)).toMatchObject({ member_id: child })
  })

  it('writes the PGN only once no move is left to check, and only when it replays as legal moves', async () => {
    const member = await seedMember()
    const { id } = await seedScannedGame({ memberId: member, status: 'to_check', flagsOpen: 2, pgn: null })
    const early = await patch(member, id, { pgn: SAMPLE_PGN })
    expect(early.status).toBe(409)
    expect(await early.json()).toEqual({ error: 'Resolve every move marked Check this first.' })
    const illegal = await patch(member, id, { flagsOpen: 0, pgn: '1. e4 e5 2. Ke3 Nc6 *' })
    expect(illegal.status).toBe(400)
    expect((await illegal.json<{ error: string }>()).error).toMatch(/^This PGN does not replay as legal moves\./)
    // A refusal writes nothing, the flags sent with it included.
    expect(await row(id)).toMatchObject({ flags_open: 2, pgn: null })
    const done = await patch(member, id, { flagsOpen: 0, pgn: SAMPLE_PGN })
    expect(done.status).toBe(200)
    expect((await done.json<Detail>()).game).toMatchObject({ state: 'checked', pgn: SAMPLE_PGN, moveCount: 3, finalFen: expect.stringMatching(/^r1bqkbnr/) })
  })

  it('turns the share link on, off and on again with a new link; the old link answers 404 at once', async () => {
    const member = await seedMember()
    const { id } = await seedScannedGame({ memberId: member })
    const on = await (await patch(member, id, { shared: true })).json<Detail>()
    const first = on.game.shareSlug as string
    expect(first).toMatch(/^[a-km-np-z2-9]{16}$/)
    const open = await shared(first)
    expect(open.status).toBe(200)
    expect(open.response.headers.get('Cache-Control')).toBe('no-store')
    expect(await open.json()).toEqual({
      game: {
        whiteName: 'Player One', blackName: 'Player Two', eventName: null, section: null, round: null, board: null, playedOn: null,
        result: null, pgn: SAMPLE_PGN, finalFen: expect.any(String), moveCount: 3,
      },
    })
    // On again while on keeps the same link.
    expect((await (await patch(member, id, { shared: true })).json<Detail>()).game.shareSlug).toBe(first)
    expect((await (await patch(member, id, { shared: false })).json<Detail>()).game.shareSlug).toBeNull()
    expect((await shared(first)).status).toBe(404)
    const again = (await (await patch(member, id, { shared: true })).json<Detail>()).game.shareSlug as string
    expect(again).not.toBe(first)
    expect((await shared(again)).status).toBe(200)
    expect((await shared(first)).status).toBe(404)
    expect((await shared('not a slug')).status).toBe(404)
  })

  it('keeps sharing closed while a move is left to check', async () => {
    const member = await seedMember()
    const { id } = await seedScannedGame({ memberId: member, status: 'to_check', flagsOpen: 1, pgn: null })
    expect((await patch(member, id, { shared: true })).status).toBe(409)
    expect(await row(id)).toMatchObject({ share_slug: null })
  })

  it('keeps the photo with the game, and lets it go again', async () => {
    const member = await seedMember()
    const { id, jobId } = await seedScannedGame({ memberId: member, photos: true, pages: 2 })
    const kept = await patch(member, id, { keepPhoto: true })
    expect((await kept.json<Detail>()).game).toMatchObject({ photoKept: true, photoAvailable: true, photoDeletesOn: null })
    expect(await inBucket(`kept/${id}/1`)).toBe(true)
    expect(await inBucket(`kept/${id}/2`)).toBe(true)
    // The upload's own copies stay until their 30 days are up.
    expect(await inBucket(`scans/${jobId}/1`)).toBe(true)
    const dropped = await patch(member, id, { keepPhoto: false })
    expect((await dropped.json<Detail>()).game).toMatchObject({ photoKept: false })
    expect(await inBucket(`kept/${id}/1`)).toBe(false)
  })

  it('answers 410 "Photo not kept" when asked to keep a photo already gone', async () => {
    const member = await seedMember()
    const { id, jobId } = await seedScannedGame({ memberId: member })
    await env.DB.prepare("UPDATE scan_jobs SET photos_deleted_at = datetime('now') WHERE id = ?").bind(jobId).run()
    const res = await patch(member, id, { keepPhoto: true })
    expect(res.status).toBe(410)
    expect(await res.json()).toEqual({ error: 'Photo not kept' })
  })

  it('with Keep this game in My games unticked, removes the game and its photo, and My games no longer lists it', async () => {
    const member = await seedMember()
    const { id, jobId } = await seedScannedGame({ memberId: member, photos: true, keepPhoto: true })
    expect((await (await invoke(myGames, { as: member })).json<{ otherGames: Array<{ id: string }> }>()).otherGames.map((g) => g.id)).toEqual([id])
    const res = await patch(member, id, { keepInMyGames: false })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ removed: true, id })
    expect(await row(id)).toBeNull()
    expect(await inBucket(`kept/${id}/1`)).toBe(false)
    expect(await inBucket(`scans/${jobId}/1`)).toBe(false)
    expect((await (await invoke(myGames, { as: member })).json<{ otherGames: unknown[] }>()).otherGames).toEqual([])
  })
})

describe('GET /api/games/:id/photos/:page', () => {
  it('answers the photo privately to the owner and the guardian, and 404 to anyone else', async () => {
    const parent = await seedMember()
    const child = await seedChild(parent)
    const { id } = await seedScannedGame({ memberId: child, photos: true, pages: 2 })
    for (const who of [child, parent]) {
      const res = await photo(who, id, '2')
      expect(res.status).toBe(200)
      expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
      expect(res.response.headers.get('Content-Type')).toBe('image/jpeg')
      expect(res.response.headers.get('X-Content-Type-Options')).toBe('nosniff')
      expect(await res.response.text()).toBe(`${PHOTO}-2`)
    }
    expect((await photo(await seedAdmin(), id)).status).toBe(404)
    expect((await photo(child, id, '3')).status).toBe(404)
    expect((await photo(undefined, id)).status).toBe(401)
  })

  it('answers 410 "Photo not kept" after the 30 days, and the kept copy while kept', async () => {
    const member = await seedMember()
    const gone = await seedScannedGame({ memberId: member, photos: true })
    await env.DB.prepare("UPDATE scan_jobs SET photos_deleted_at = datetime('now') WHERE id = ?").bind(gone.jobId).run()
    const res = await photo(member, gone.id)
    expect(res.status).toBe(410)
    expect(await res.json()).toEqual({ error: 'Photo not kept' })
    expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
    // The game itself still opens, with the moves read.
    expect((await (await get(member, gone.id)).json<Detail>()).game).toMatchObject({ photoAvailable: false, pgn: SAMPLE_PGN })

    const kept = await seedScannedGame({ memberId: member, photos: true, keepPhoto: true })
    await env.DB.prepare("UPDATE scan_jobs SET photos_deleted_at = datetime('now') WHERE id = ?").bind(kept.jobId).run()
    expect((await photo(member, kept.id)).status).toBe(200)
  })
})

describe('DELETE /api/games/:id', () => {
  it('removes the game, its kept photo and the upload\'s photos, and takes a linked game off the crosstable first', async () => {
    const member = await seedMember()
    const tournamentId = await seedTournament()
    const tg = await seedPairing({ tournamentId, white: member, black: await seedMember() })
    const { id, jobId } = await seedScannedGame({ memberId: member, photos: true, keepPhoto: true, gameId: tg, linked: true })
    const res = await remove(member, id)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ removed: true, id })
    expect(await row(id)).toBeNull()
    expect(await env.DB.prepare('SELECT id FROM scan_jobs WHERE id = ?').bind(jobId).first()).toBeNull()
    expect(await inBucket(`kept/${id}/1`)).toBe(false)
    expect(await inBucket(`scans/${jobId}/1`)).toBe(false)
  })

  it('leaves the upload\'s photos while the other player\'s copy of the same sheet still uses them', async () => {
    const one = await seedMember()
    const two = await seedMember()
    const { id, jobId } = await seedScannedGame({ memberId: one, photos: true })
    // A director's sheet puts a copy in each player's My games: a second game on the same job.
    await env.DB.prepare("INSERT INTO scanned_games (id, job_id, member_id, status) VALUES ('other-copy', ?, ?, 'to_check')").bind(jobId, two).run()
    expect((await remove(one, id)).status).toBe(200)
    expect(await inBucket(`scans/${jobId}/1`)).toBe(true)
    expect(await row('other-copy')).not.toBeNull()
    expect((await photo(two, 'other-copy')).status).toBe(200)
  })
})
