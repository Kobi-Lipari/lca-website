// test/integration/contracts/live.test.ts
// GET /api/tournaments/:id/live and GET /api/live/now keep their contracts
// (domain/contracts/live.ts): the real handlers, rows from the factories.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as liveGet } from '../../../functions/api/tournaments/[id]/live'
import { onRequestGet as nowGet } from '../../../functions/api/live/now'
import { zonedParts } from '../../../domain/format/date'
import { expectContract, invoke, resetHarness } from '../harness'
import { publishRound, seedGame, seedPlayedEvent } from '../liveFactories'

beforeEach(async () => {
  resetHarness()
  vi.stubGlobal('caches', undefined)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM round_publications'),
    env.DB.prepare('DELETE FROM tournament_games'),
    env.DB.prepare(`UPDATE tournaments SET live_state = 'idle', current_round = NULL`),
  ])
})
afterEach(() => { vi.unstubAllGlobals() })

const today = () => {
  const p = zonedParts(Date.now())!
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

describe('GET /api/tournaments/:id/live', () => {
  it('answers its contract with a round published, one result in and one not', async () => {
    const s = await seedPlayedEvent({ live: true, date: today() })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1], result: '1/2-1/2' })
    await seedGame(s, { round: 1, board: 2, white: s.players[2], black: s.players[3] })
    await seedGame(s, { round: 1, board: 3, white: s.players[0], black: null, result: 'bye' })
    await publishRound(s, 1)
    await expectContract(
      await invoke(liveGet, { path: `/api/tournaments/${s.tournamentId}/live`, params: { id: s.tournamentId } }),
      contracts['tournaments/[id]/live'].GET.response,
    )
  })

  it('answers its contract before anything is published', async () => {
    const s = await seedPlayedEvent()
    await expectContract(
      await invoke(liveGet, { path: `/api/tournaments/${s.tournamentId}/live`, params: { id: s.tournamentId } }),
      contracts['tournaments/[id]/live'].GET.response,
    )
  })
})

describe('GET /api/live/now', () => {
  it('answers its contract with an event being played', async () => {
    const s = await seedPlayedEvent({ live: true, date: today(), name: 'Sample Today Open' })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    await publishRound(s, 1)
    await expectContract(await invoke(nowGet, { path: '/api/live/now' }), contracts['live/now'].GET.response)
  })
})
