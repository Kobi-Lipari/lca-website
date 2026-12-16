// test/integration/uscf-state.test.ts
// The player's state as US Chess holds it: the nightly rating check and the
// lookup made when an ID is added store it in members.uscf_state, and write
// null over an old one when US Chess gives none, so a changed ID never keeps
// the last player's state. The rating report carries it for each player,
// never the event's state, and the upload file writes it. The US Chess
// lookup is the harness's stand-in; no outside service is called. Every name
// and ID here is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { contracts } from '../../domain/contracts'
import { expectContract, invoke, resetHarness, uscfBehavior } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { snapshotMemberRatings } from '../../functions/utils/membership/ratingSnapshots'
import { refreshMemberUscfRating } from '../../functions/utils/uscf'
import { onRequestPatch as mePatch } from '../../functions/api/me'
import { onRequestGet as reportGet } from '../../functions/api/admin/tournaments/[id]/rating-report'
import { buildUploadFiles, defaultSettings, readDbfRaw } from '../../src/areas/events/uschessUpload'
import type { ApiRatingReport } from '../../src/lib/api'

beforeEach(resetHarness)

const rated = (more: { stateRep?: string; jurisdiction?: string } = {}) => ({
  ratings: [{ ratingSystem: 'R', rating: 1432, gamesPlayed: 20, isProvisional: false }],
  expirationDate: '2027-03-31',
  ...more,
})

const stateOf = async (id: string) =>
  (await env.DB.prepare('SELECT uscf_state FROM members WHERE id = ?').bind(id).first<{ uscf_state: string | null }>())?.uscf_state

describe('the nightly rating check', () => {
  it('stores the state from stateRep, else jurisdiction, in capitals', async () => {
    const one = await seedMember({ uscfId: '30000001' })
    const two = await seedMember({ uscfId: '30000002' })
    const three = await seedMember({ uscfId: '30000003' })
    uscfBehavior.members['30000001'] = rated({ stateRep: 'LA', jurisdiction: 'TX' })
    uscfBehavior.members['30000002'] = rated({ jurisdiction: 'ms' })
    uscfBehavior.members['30000003'] = rated({ stateRep: 'Louisiana' })
    await snapshotMemberRatings(env.DB)
    expect([await stateOf(one), await stateOf(two), await stateOf(three)]).toEqual(['LA', 'MS', null])
  })

  it('writes null over an old state when US Chess gives none', async () => {
    const one = await seedMember({ uscfId: '30000004' })
    await env.DB.prepare(`UPDATE members SET uscf_state = 'TX' WHERE id = ?`).bind(one).run()
    uscfBehavior.members['30000004'] = rated()
    await snapshotMemberRatings(env.DB)
    expect(await stateOf(one)).toBeNull()
  })

  it('keeps the state on file when US Chess cannot be reached', async () => {
    const one = await seedMember({ uscfId: '30000005' })
    await env.DB.prepare(`UPDATE members SET uscf_state = 'LA' WHERE id = ?`).bind(one).run()
    uscfBehavior.reachable = false
    await snapshotMemberRatings(env.DB)
    expect(await stateOf(one)).toBe('LA')
  })
})

describe('the lookup made when an ID is added', () => {
  it('stores the state, and a changed ID does not keep the old one', async () => {
    const me = await seedMember()
    uscfBehavior.members['30000006'] = rated({ stateRep: 'LA' })
    uscfBehavior.members['30000007'] = rated()
    expect((await invoke(mePatch, { method: 'PATCH', as: me, body: { uscfId: '30000006' } })).status).toBe(200)
    expect(await stateOf(me)).toBe('LA')
    expect((await invoke(mePatch, { method: 'PATCH', as: me, body: { uscfId: '30000007' } })).status).toBe(200)
    expect(await stateOf(me)).toBeNull()
  })

  it('refreshMemberUscfRating writes null for an ID US Chess does not know, and nothing when it is down', async () => {
    const one = await seedMember({ uscfId: '30000008' })
    await env.DB.prepare(`UPDATE members SET uscf_state = 'AL' WHERE id = ?`).bind(one).run()
    uscfBehavior.reachable = false
    await refreshMemberUscfRating(env.DB, one, '30000008')
    expect(await stateOf(one)).toBe('AL')
    uscfBehavior.reachable = true
    await refreshMemberUscfRating(env.DB, one, '30000008')
    expect(await stateOf(one)).toBeNull()
    uscfBehavior.members['30000008'] = rated({ jurisdiction: 'FL' })
    await refreshMemberUscfRating(env.DB, one, '30000008')
    expect(await stateOf(one)).toBe('FL')
  })
})

describe('the rating report', () => {
  it('carries each player\'s own state, null when unknown, and the upload file writes it', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ isRated: true, rounds: 1, date: '2026-11-02', sections: [{ name: 'Open', entryFee: 20 }] })
    await env.DB.prepare(`UPDATE tournaments SET location = 'Kenner, LA' WHERE id = ?`).bind(tournamentId).run()
    const one = await seedMember({ fullName: 'Player One', uscfId: '30000011', uscfRating: 1600 })
    const two = await seedMember({ fullName: 'Player Two', uscfId: '30000012', uscfRating: 1500 })
    await env.DB.prepare(`UPDATE members SET uscf_state = 'TX' WHERE id = ?`).bind(one).run()
    await seedRegistration({ tournamentId, memberId: one, section: 'Open' })
    await seedRegistration({ tournamentId, memberId: two, section: 'Open' })
    await env.DB.prepare(
      `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result)
       VALUES (?, ?, 1, 1, 'Open', ?, ?, '1-0')`,
    ).bind(`state-game-${tournamentId}`, tournamentId, one, two).run()

    const res = await invoke(reportGet, { as: admin, params: { id: tournamentId } })
    expect(res.status).toBe(200)
    const body = await expectContract(res, contracts['admin/tournaments/[id]/rating-report'].GET.response)
    expect(body.sections[0].players.map((p) => [p.name, p.state])).toEqual([['Player One', 'TX'], ['Player Two', null]])

    const report = body as unknown as ApiRatingReport
    const settings = { ...defaultSettings(report), affiliateId: 'A6012345', chiefTdId: '87654321', zip: '70065' }
    const rows = readDbfRaw(buildUploadFiles(report, settings, new Date(2026, 10, 3)).tdexport).rows
    // Player Two has no state on file: blank, not the event's LA.
    expect(rows.map((r) => r.D_STATE)).toEqual(['TX', '  '])
  })
})
