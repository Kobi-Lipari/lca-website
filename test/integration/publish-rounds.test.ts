// test/integration/publish-rounds.test.ts
// A director's publish of a round (WS07, WS08): who may, that it is idempotent and audited, that rounds go out in
// order, that a round with no pairings cannot be published, that taking one back works from the latest round, that
// the event's live state follows, that the live answer shows exactly what is published, and that the alerts seam is
// called only for a publish that changed something. The switch is turned on through a getter on the mocked module.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LiveResponse } from '../../domain/contracts/live'
import { onRequestGet as liveGet } from '../../functions/api/tournaments/[id]/live'
import { onRequestDelete as unpublish, onRequestGet as status, onRequestPost as publish } from '../../functions/api/admin/tournaments/[id]/rounds/[round]/publish'
import { onRequestDelete as deleteRound } from '../../functions/api/admin/tournaments/[id]/rounds/[round]'
import { publishHooks } from '../../functions/utils/live/publishHooks'
import { seedAdmin, seedMember, seedTournamentDirector } from './factories'
import { invoke, resetHarness } from './harness'
import { seedGame, seedPlayedEvent, type LiveSeed } from './liveFactories'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/live/publishSwitch', () => ({ get PUBLISH_ROUNDS_ON() { return flags.on } }))

const original = publishHooks.afterPublish
beforeEach(async () => {
  resetHarness()
  flags.on = true
  vi.stubGlobal('caches', undefined)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM round_publications'),
    env.DB.prepare('DELETE FROM tournament_games'),
    env.DB.prepare(`DELETE FROM admin_audit_log WHERE action IN ('round_publish','round_unpublish')`),
  ])
})
afterEach(() => { publishHooks.afterPublish = original; vi.unstubAllGlobals() })

/** An event with rounds 1 and 2 paired, nothing published. */
async function paired(): Promise<LiveSeed> {
  const s = await seedPlayedEvent()
  for (const round of [1, 2]) {
    await seedGame(s, { round, board: 1, white: s.players[0], black: s.players[1], result: round === 1 ? '1-0' : 'pending' })
    await seedGame(s, { round, board: 2, white: s.players[2], black: s.players[3], result: round === 1 ? '1/2-1/2' : 'pending' })
  }
  return s
}
const post = (s: LiveSeed, round: number, as?: string, body?: unknown) => invoke(publish, { method: 'POST', params: { id: s.tournamentId, round: String(round) }, as, body })
const del = (s: LiveSeed, round: number, as?: string, body?: unknown) => invoke(unpublish, { method: 'DELETE', params: { id: s.tournamentId, round: String(round) }, as, body })
const rows = async (s: LiveSeed) => (await env.DB.prepare('SELECT round, version, published_by FROM round_publications WHERE tournament_id = ? ORDER BY round').bind(s.tournamentId).all<{ round: number; version: number; published_by: string }>()).results
const tournament = (s: LiveSeed) => env.DB.prepare('SELECT live_state, current_round FROM tournaments WHERE id = ?').bind(s.tournamentId).first<{ live_state: string; current_round: number | null }>()
const liveRounds = async (s: LiveSeed) => {
  const answer = await (await invoke(liveGet, { params: { id: s.tournamentId } })).json<LiveResponse>()
  return [...new Set(answer.games.map((g) => g.round))]
}

describe('who may publish', () => {
  it('refuses a signed-out visitor, a member and a director of another event', async () => {
    const s = await paired()
    expect((await post(s, 1)).status).toBe(401)
    expect((await post(s, 1, await seedMember())).status).toBe(403)
    const other = await seedPlayedEvent()
    const director = await seedMember({ role: 'tournament_director' })
    await seedTournamentDirector(other.tournamentId, director)
    expect((await post(s, 1, director)).status).toBe(403)
    expect((await del(s, 1, director)).status).toBe(403)
    expect(await rows(s)).toEqual([])
  })

  it('lets the event\'s director and an admin, and answers 404 while the switch is off', async () => {
    const s = await paired()
    const director = await seedMember({ role: 'tournament_director' })
    await seedTournamentDirector(s.tournamentId, director)
    expect((await post(s, 1, director)).status).toBe(200)
    expect((await post(s, 2, await seedAdmin())).status).toBe(200)
    flags.on = false
    expect((await post(s, 1, director)).status).toBe(404)
    expect((await del(s, 2, director)).status).toBe(404)
  })
})

describe('publishing', () => {
  it('writes a row per section with pairings, records who, and sets the event live', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    const r = await post(s, 1, admin)
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ round: 1, changed: true, liveState: 'live', currentRound: 1, sections: [{ name: 'Open', published: true }] })
    expect(await rows(s)).toEqual([{ round: 1, version: 1, published_by: admin }])
    expect(await tournament(s)).toEqual({ live_state: 'live', current_round: 1 })
  })

  it('is idempotent: a repeat changes nothing, bumps no version, audits and calls the seam once', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    const hook = vi.fn(async () => {})
    publishHooks.afterPublish = hook
    await post(s, 1, admin, { notify: true })
    const again = await post(s, 1, admin, { notify: true })
    expect(again.status).toBe(200)
    expect(await again.json()).toMatchObject({ changed: false })
    expect(await rows(s)).toHaveLength(1)
    expect((await rows(s))[0].version).toBe(1)
    const audits = await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'round_publish'`).first<{ n: number }>()
    expect(audits!.n).toBe(1)
    expect(hook).toHaveBeenCalledTimes(1)
    expect(hook).toHaveBeenCalledWith(expect.anything(), { tournamentId: s.tournamentId, round: 1, sectionIds: [s.sectionId], notify: true })
  })

  it('passes notify false to the seam unless the request says true', async () => {
    const s = await paired()
    const hook = vi.fn(async () => {})
    publishHooks.afterPublish = hook
    await post(s, 1, await seedAdmin())
    expect(hook).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ notify: false }))
  })

  it('refuses a round with no pairings, a round past the event\'s last, and a bad round or body', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    const empty = await post(s, 3, admin)
    expect(empty.status).toBe(409)
    expect((await empty.json<{ error: string }>()).error).toContain('no pairings')
    expect((await post(s, 4, admin)).status).toBe(400)
    expect((await post(s, 0, admin)).status).toBe(400)
    expect((await invoke(publish, { method: 'POST', params: { id: s.tournamentId, round: '1' }, as: admin, rawBody: '{nope' })).status).toBe(400)
    expect((await post(s, 1, admin, { sectionIds: ['not-a-section'] })).status).toBe(400)
    expect((await invoke(publish, { method: 'POST', params: { id: 'missing', round: '1' }, as: admin })).status).toBe(404)
    expect(await rows(s)).toEqual([])
  })

  it('keeps rounds in order', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    const early = await post(s, 2, admin)
    expect(early.status).toBe(409)
    expect((await early.json<{ error: string }>()).error).toContain('Publish round 1 first')
    expect(await rows(s)).toEqual([])
    expect((await post(s, 1, admin)).status).toBe(200)
    expect((await post(s, 2, admin)).status).toBe(200)
    expect(await tournament(s)).toEqual({ live_state: 'live', current_round: 2 })
  })

  it('leaves a finished event alone', async () => {
    const s = await paired()
    await env.DB.prepare(`UPDATE tournaments SET live_state = 'finished' WHERE id = ?`).bind(s.tournamentId).run()
    expect((await post(s, 1, await seedAdmin())).status).toBe(409)
    expect(await rows(s)).toEqual([])
  })
})

describe('taking a round back', () => {
  it('works from the latest round, is idempotent, is audited and returns the event to idle at the last one', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    await post(s, 1, admin)
    await post(s, 2, admin)
    const blocked = await del(s, 1, admin)
    expect(blocked.status).toBe(409)
    expect((await blocked.json<{ error: string }>()).error).toContain('Round 2 is published')
    expect((await del(s, 2, admin)).status).toBe(200)
    expect(await tournament(s)).toEqual({ live_state: 'live', current_round: 1 })
    const again = await del(s, 2, admin)
    expect(await again.json()).toMatchObject({ changed: false })
    expect((await del(s, 1, admin, { force: true })).status).toBe(200)
    expect(await rows(s)).toEqual([])
    expect(await tournament(s)).toEqual({ live_state: 'idle', current_round: null })
    const n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'round_unpublish'`).first<{ n: number }>()
    expect(n!.n).toBe(2)
  })

  it('refuses a round with results entered unless force is passed, and says how many', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    await post(s, 1, admin)
    const refused = await del(s, 1, admin)
    expect(refused.status).toBe(409)
    expect((await refused.json<{ error: string }>()).error).toContain('2 results entered')
    expect(await rows(s)).toHaveLength(1)
    expect((await del(s, 1, admin, { force: false })).status).toBe(409)
    const forced = await del(s, 1, admin, { force: true })
    expect(forced.status).toBe(200)
    expect(await rows(s)).toEqual([])
  })

  it('does not count pending games or byes as results', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    await post(s, 2, admin).catch(() => {})
    await post(s, 1, admin)
    await post(s, 2, admin)
    expect(await (await invoke(status, { params: { id: s.tournamentId, round: '2' }, as: admin })).json()).toMatchObject({ resultsEntered: 0 })
    expect((await del(s, 2, admin)).status).toBe(200)
  })

  it('does not call the alerts seam', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    await post(s, 1, admin)
    const hook = vi.fn(async () => {})
    publishHooks.afterPublish = hook
    await del(s, 1, admin, { force: true })
    expect(hook).not.toHaveBeenCalled()
  })

  it('is what deleting a round already does too: a deleted round is no longer published', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    await post(s, 1, admin); await post(s, 2, admin)
    await invoke(deleteRound, { method: 'DELETE', params: { id: s.tournamentId, round: '2' }, as: admin, path: '/api/x?section=Open' })
    expect((await rows(s)).map((r) => r.round)).toEqual([1])
  })
})

describe('status and the live answer', () => {
  it('reports each section\'s state to a manager', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    await post(s, 1, admin)
    const r = await invoke(status, { params: { id: s.tournamentId, round: '1' }, as: admin })
    expect(await r.json()).toMatchObject({ round: 1, sections: [{ name: 'Open', published: true }] })
    expect((await invoke(status, { params: { id: s.tournamentId, round: '1' } })).status).toBe(401)
  })

  it('shows players exactly the published rounds, and none after a take-back', async () => {
    const s = await paired()
    const admin = await seedAdmin()
    expect(await liveRounds(s)).toEqual([])
    await post(s, 1, admin)
    expect(await liveRounds(s)).toEqual([1])
    await post(s, 2, admin)
    expect(await liveRounds(s)).toEqual([1, 2])
    await del(s, 2, admin)
    expect(await liveRounds(s)).toEqual([1])
    const answer = await (await invoke(liveGet, { params: { id: s.tournamentId } })).json<LiveResponse>()
    expect(answer.tournament.liveState).toBe('live')
    expect(answer.tournament.currentRound).toBe(1)
    expect(answer.publications.map((p) => p.round)).toEqual([1])
  })
})
