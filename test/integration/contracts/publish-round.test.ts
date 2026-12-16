// test/integration/contracts/publish-round.test.ts
// GET, POST and DELETE /api/admin/tournaments/:id/rounds/:round/publish keep their contracts
// (domain/contracts/live.ts): the real handlers, rows from the factories.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestDelete, onRequestGet, onRequestPost } from '../../../functions/api/admin/tournaments/[id]/rounds/[round]/publish'
import { seedAdmin } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'
import { seedGame, seedPlayedEvent } from '../liveFactories'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/live/publishSwitch', () => ({ get PUBLISH_ROUNDS_ON() { return flags.on } }))

beforeEach(async () => {
  resetHarness()
  await env.DB.batch([env.DB.prepare('DELETE FROM round_publications'), env.DB.prepare('DELETE FROM tournament_games')])
})
afterEach(() => { vi.unstubAllGlobals() })

describe('/api/admin/tournaments/:id/rounds/:round/publish', () => {
  it('answers each method with its contract, on a change and on a repeat', async () => {
    const s = await seedPlayedEvent()
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    const as = await seedAdmin()
    const params = { id: s.tournamentId, round: '1' }
    await expectContract(await invoke(onRequestGet, { params, as }), contracts['admin/tournaments/[id]/rounds/[round]/publish'].GET.response)
    await expectContract(await invoke(onRequestPost, { method: 'POST', params, as, body: { notify: false } }), contracts['admin/tournaments/[id]/rounds/[round]/publish'].POST.response)
    await expectContract(await invoke(onRequestPost, { method: 'POST', params, as }), contracts['admin/tournaments/[id]/rounds/[round]/publish'].POST.response)
    await expectContract(await invoke(onRequestDelete, { method: 'DELETE', params, as }), contracts['admin/tournaments/[id]/rounds/[round]/publish'].DELETE.response)
  })
})
