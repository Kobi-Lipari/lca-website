// test/integration/contracts/result-reports.test.ts
// The three result report endpoints keep their contracts (domain/contracts/resultReports.ts) through the real
// handlers, refusals included. Everything here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema } from '../../../domain/contracts'
import { onRequestGet as reportGet, onRequestPost as reportPost } from '../../../functions/api/tournaments/[id]/games/[gameId]/report'
import { onRequestGet as queueGet } from '../../../functions/api/admin/tournaments/[id]/reports'
import { onRequestPost as confirmPost } from '../../../functions/api/admin/tournaments/[id]/games/[gameId]/confirm'
import { seedAdmin, seedMember, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

vi.mock('../../../functions/utils/live/reports', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/live/reports')>()
  return { ...real, get RESULT_REPORTS_ON() { return true } }
})

const KEY = { SIGNING_SECRET: 'example-made-up-signing-key-for-report-contracts' }

beforeEach(() => resetHarness())

async function game() {
  const event = await seedTournament()
  const white = await seedMember()
  const black = await seedMember()
  const section = await env.DB.prepare("SELECT id FROM tournament_sections WHERE tournament_id = ? AND name = 'Open'").bind(event).first<{ id: string }>()
  const id = `game-contract-${event}`
  await env.DB.prepare(
    `INSERT INTO tournament_games (id, tournament_id, round, board, section, section_id, white_member_id, black_member_id, result)
     VALUES (?, ?, 1, 1, 'Open', ?, ?, ?, 'pending')`,
  ).bind(id, event, section!.id, white, black).run()
  await env.DB.prepare("INSERT INTO round_publications (tournament_id, round, section_id, published_at) VALUES (?, 1, ?, '2020-01-01 10:00:00')").bind(event, section!.id).run()
  return { event, white, black, id }
}

describe('result reports keep their contracts', () => {
  it('answers the report, the view, the queue and the confirm as contracted', async () => {
    const g = await game()
    const admin = await seedAdmin()
    const params = { id: g.event, gameId: g.id }
    const sent = await invoke(reportPost, { method: 'POST', params, as: g.white, body: { result: '1-0' }, env: KEY })
    await expectContract(sent, contracts['tournaments/[id]/games/[gameId]/report'].POST.response)
    await expectContract(await invoke(reportGet, { params, as: g.black }), contracts['tournaments/[id]/games/[gameId]/report'].GET.response)
    const queue = await expectContract(await invoke(queueGet, { params: { id: g.event }, as: admin }), contracts['admin/tournaments/[id]/reports'].GET.response)
    expect(queue.total).toBe(1)
    expect(contracts['admin/tournaments/[id]/games/[gameId]/confirm'].POST.request.safeParse({ result: '1-0' }).success).toBe(true)
    await expectContract(await invoke(confirmPost, { method: 'POST', params, as: admin, body: { result: '1-0' } }), contracts['admin/tournaments/[id]/games/[gameId]/confirm'].POST.response)
  })

  it('answers refusals with the error body, and a bad body with its fields', async () => {
    const g = await game()
    const params = { id: g.event, gameId: g.id }
    await expectContract(await invoke(reportPost, { method: 'POST', params, as: await seedMember(), body: { result: '1-0' }, env: KEY }), errorBodySchema)
    await expectContract(await invoke(reportPost, { method: 'POST', params, as: g.white, body: { result: 'win' }, env: KEY }), fieldErrorBodySchema)
    await expectContract(await invoke(queueGet, { params: { id: g.event }, as: g.white }), errorBodySchema)
  })

  it('is strict: an unknown key or result is refused', () => {
    const answer = contracts['tournaments/[id]/games/[gameId]/report'].GET.response
    const body = { gameId: 'g', side: 'white', confirmed: false, result: null, reports: [{ result: '1-0', status: 'open', reportedAt: '2026-12-01 10:00:00', mine: true }] }
    expect(answer.safeParse(body).success).toBe(true)
    expect(answer.safeParse({ ...body, email: 'x' }).success).toBe(false)
    expect(answer.safeParse({ ...body, reports: [{ ...body.reports[0], result: 'win' }] }).success).toBe(false)
  })
})
