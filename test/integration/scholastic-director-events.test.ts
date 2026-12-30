// test/integration/scholastic-director-events.test.ts
// The Scholastic Director seat creates and runs LCA scholastic events, free ones for now. The seat is the grant: the
// account is a plain member. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { FEES_NEED_PAYOUT_ACCOUNT, SCHOLASTIC_FREE_ONLY } from '../../domain/events/creation'
import { onRequestPost as createTournament, SCHOLASTIC_WORDS_NEEDED } from '../../functions/api/admin/tournaments'
import { onRequestPatch as patchTournament } from '../../functions/api/admin/tournaments/[id]'
import { onRequestGet as directorsGet } from '../../functions/api/admin/tournaments/[id]/directors'
import { seedAdmin, seedClub, seedMember } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'

let director: string
let member: string
let clubId: string

beforeEach(async () => {
  resetHarness()
  if (!director) {
    director = await seedMember()
    member = await seedMember()
    clubId = await seedClub()
    // The seat is one the migrations seed.
    const added = await env.DB.prepare(
      `INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at)
       SELECT 'term-scholastic', id, ?, datetime('now') FROM board_members WHERE slug = 'scholastic-director'`,
    ).bind(director).run()
    expect(added.meta.changes).toBe(1)
  }
})

const create = (as: string, extra: Record<string, unknown> = {}) =>
  invoke(createTournament, {
    method: 'POST',
    as,
    body: { name: 'Sample Scholastic Open', location: 'Baton Rouge, LA', date: '2027-03-13', entryFee: 0, ...extra },
  })

async function createdId(extra: Record<string, unknown> = {}): Promise<string> {
  const res = await create(director, extra)
  expect(res.status).toBe(201)
  return (await res.json<{ tournament: { id: string } }>()).tournament.id
}

const patch = (id: string, body: Record<string, unknown>) => invoke(patchTournament, { method: 'PATCH', as: director, params: { id }, body })

describe('the Scholastic Director seat', () => {
  it('creates a free LCA scholastic event and runs it as its director', async () => {
    const id = await createdId()
    const row = await env.DB.prepare('SELECT club_id, created_by, requires_lca_membership, is_visible FROM tournaments WHERE id = ?').bind(id).first()
    expect(row).toEqual({ club_id: null, created_by: director, requires_lca_membership: 1, is_visible: 0 })
    expect(await env.DB.prepare('SELECT member_id FROM tournament_directors WHERE tournament_id = ?').bind(id).first()).toEqual({ member_id: director })
    expect((await patch(id, { isVisible: true, description: 'Made-up words.' })).status).toBe(200)
    expect((await invoke(directorsGet, { as: director, params: { id } })).status).toBe(200)
  })

  it('tells each LCA admin once when the event is first published, and no one for an admin\'s own publish', async () => {
    const admin = await seedAdmin()
    const told = () => emailOutbox.filter((m) => m.subject.startsWith('Scholastic event published: '))
    const admins = await env.DB.prepare("SELECT COUNT(DISTINCT lower(email)) AS n FROM members WHERE role = 'lca_admin'").first<{ n: number }>()

    const id = await createdId()
    expect(told()).toHaveLength(0)
    for (const body of [{ isVisible: true }, { description: 'Made-up words.' }, { isVisible: false }, { isVisible: true }]) {
      expect((await patch(id, body)).status).toBe(200)
    }
    await flushWaitUntil()
    expect(told()).toHaveLength(admins!.n)

    const byAdmin = await createdId()
    emailOutbox.length = 0
    expect((await invoke(patchTournament, { method: 'PATCH', as: admin, params: { id: byAdmin }, body: { isVisible: true } })).status).toBe(200)
    await flushWaitUntil()
    expect(told()).toHaveLength(0)
  })

  it('takes scholastic words from a section name too', async () => {
    await createdId({ name: 'Sample Spring Open', sections: [{ name: 'K-8', entryFee: 0 }] })
  })

  it('is refused a fee, at the create and at every later save', async () => {
    for (const extra of [{ entryFee: 10 }, { sections: [{ name: 'K-12', entryFee: 5 }] }]) {
      const res = await create(director, extra)
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: SCHOLASTIC_FREE_ONLY })
    }
    const id = await createdId()
    for (const body of [{ sections: [{ name: 'Open', entryFee: 10 }] }, { sections: [{ name: 'Open', entryFee: 0, fees: { late: 5 } }] }]) {
      const res = await patch(id, body)
      expect(res.status, JSON.stringify(body)).toBe(403)
      expect(await res.json()).toEqual({ error: SCHOLASTIC_FREE_ONLY })
    }
    expect(FEES_NEED_PAYOUT_ACCOUNT).not.toBe(SCHOLASTIC_FREE_ONLY)
  })

  it('creates nothing that is not scholastic, and nothing for a club', async () => {
    const plain = await create(director, { name: 'Sample Winter Open' })
    expect(plain.status).toBe(400)
    expect(await plain.json()).toEqual({ error: SCHOLASTIC_WORDS_NEEDED })
    expect((await create(director, { clubId })).status).toBe(403)
  })

  it('ends with the term, and gives a plain member nothing', async () => {
    expect((await create(member)).status).toBe(403)
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(director).run()
    expect((await create(director)).status).toBe(403)
  })
})
