// A result sent with the result the sender saw (the console's outbox): the board
// is changed when it still holds that, or already holds what is being set; when
// it holds something else, nothing changes and the answer is 409 with what it
// holds. A director's choice over such a conflict is written to the audit log.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'

import { onRequestPost as generatePost } from '../../functions/api/admin/tournaments/[id]/generate-pairings'
import { onRequestPatch as resultPatch } from '../../functions/api/admin/tournaments/[id]/games/[gameId]'

beforeEach(resetHarness)

async function oneGame() {
  const admin = await seedAdmin()
  const tournamentId = await seedTournament({ rounds: 2, sections: [{ name: 'Open', entryFee: 0 }] })
  for (let i = 0; i < 4; i++) await seedRegistration({ tournamentId, memberId: await seedMember({ uscfRating: 1800 - i * 50 }), section: 'Open' })
  expect((await invoke(generatePost, { method: 'POST', as: admin, params: { id: tournamentId }, body: { round: 1, section: 'Open' } })).status).toBe(201)
  const game = (await env.DB.prepare('SELECT id FROM tournament_games WHERE tournament_id = ? ORDER BY board').bind(tournamentId).first<{ id: string }>())!
  const patch = (body: Record<string, unknown>) => invoke(resultPatch, { method: 'PATCH', as: admin, params: { id: tournamentId, gameId: game.id }, body })
  const held = async () => (await env.DB.prepare('SELECT result FROM tournament_games WHERE id = ?').bind(game.id).first<{ result: string }>())!.result
  return { patch, held, tournamentId, gameId: game.id }
}

describe('a result sent with the result it was entered over', () => {
  it('is set when the board still holds that result', async () => {
    const { patch, held } = await oneGame()
    expect((await patch({ result: '1-0', expectedResult: 'pending' })).status).toBe(200)
    expect(await held()).toBe('1-0')
  })

  it('is a harmless resend when the board already holds what is being set', async () => {
    const { patch, held } = await oneGame()
    await patch({ result: '1-0' })
    expect((await patch({ result: '1-0', expectedResult: 'pending' })).status).toBe(200)
    expect(await held()).toBe('1-0')
  })

  it('changes nothing and answers 409 with the board\'s result when another result was entered meanwhile', async () => {
    const { patch, held } = await oneGame()
    await patch({ result: '1/2-1/2' })
    const res = await patch({ result: '1-0', expectedResult: 'pending' })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ error: expect.any(String), current: { result: '1/2-1/2' } })
    expect(await held()).toBe('1/2-1/2')
  })

  it('names who set the board\'s result last, and when, in the 409, when the audit log knows', async () => {
    const { patch } = await oneGame()
    // A result sent from an outbox is logged with the director who sent it.
    expect((await patch({ result: '1/2-1/2', expectedResult: 'pending' })).status).toBe(200)
    const res = await patch({ result: '1-0', expectedResult: 'pending' })
    expect(res.status).toBe(409)
    const body = (await res.json()) as { current: { result: string; enteredBy?: string; enteredAt?: string } }
    expect(body.current.result).toBe('1/2-1/2')
    expect(body.current.enteredBy).toEqual(expect.any(String))
    expect(body.current.enteredBy).not.toContain('@')
    expect(Number.isNaN(Date.parse(body.current.enteredAt!))).toBe(false)
  })

  it('leaves the names out of the 409 when nothing in the audit log says', async () => {
    const { patch } = await oneGame()
    await patch({ result: '1/2-1/2' })
    const res = await patch({ result: '1-0', expectedResult: 'pending' })
    expect(((await res.json()) as { current: Record<string, unknown> }).current).toEqual({ result: '1/2-1/2' })
  })

  it('still sets a result sent without one, as before', async () => {
    const { patch, held } = await oneGame()
    await patch({ result: '0-1' })
    expect((await patch({ result: '1-0' })).status).toBe(200)
    expect(await held()).toBe('1-0')
  })

  it('writes the director\'s choice over a conflict to the audit log', async () => {
    const { patch, tournamentId } = await oneGame()
    await patch({ result: '1/2-1/2' })
    expect((await patch({ result: '1-0', expectedResult: '1/2-1/2', resolved: { choice: 'used_mine', mine: '1-0', theirs: '1/2-1/2' } })).status).toBe(200)
    const row = await env.DB.prepare("SELECT detail FROM admin_audit_log WHERE action = 'pairing_edit' ORDER BY rowid DESC LIMIT 1").first<{ detail: string }>()
    expect(JSON.parse(row!.detail)).toMatchObject({ tournament_id: tournamentId, kind: 'result_conflict', choice: 'used_mine', mine: '1-0', theirs: '1/2-1/2' })
  })
})
