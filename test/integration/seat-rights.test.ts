// test/integration/seat-rights.test.ts
//
// What a board seat opens for a plain member account: the right starts and ends with the term, and every right over
// private information asks for the second sign-in step.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness } from './harness'
import { seedMember, seedSeat } from './factories'

import { onRequestPost as docPost } from '../../functions/api/governance/documents'
import { onRequestPut as docPut, onRequestDelete as docDelete } from '../../functions/api/governance/documents/[id]'

beforeEach(resetHarness)

/** A plain member who holds the seat with this link name now, the seat added when the database has none. */
async function holder(slug: string, role = 'member'): Promise<string> {
  const memberId = await seedMember({ role })
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>()
  if (!seat) await seedSeat({ slug }, [memberId])
  else {
    await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
      .bind(`term-${memberId}-${slug}`, seat.id, memberId).run()
  }
  return memberId
}

const endTerm = (memberId: string) => env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(memberId).run()

const addDocument = (as: string, aal?: 'aal1') => invoke(docPost as never, { method: 'POST', as, aal, body: { category: 'treasurer', title: 'Report', content: '<p>x</p>', year: 2026 } })

describe('board documents', () => {
  it.each(['president', 'secretary-treasurer'])('the %s seat adds, edits and removes them', async (slug) => {
    const who = await holder(slug)
    const added = await addDocument(who)
    expect(added.status).toBe(201)
    const { document } = await added.json<{ document: { id: string } }>()
    expect((await invoke(docPut as never, { method: 'PUT', as: who, params: { id: document.id }, body: { category: 'treasurer', title: 'Report, approved' } })).status).toBe(200)
    expect((await invoke(docDelete as never, { method: 'DELETE', as: who, params: { id: document.id } })).status).toBe(200)
  })

  it('asks a seat holder for the second step, and ends with the term', async () => {
    const who = await holder('secretary-treasurer')
    const refused = await addDocument(who, 'aal1')
    expect(refused.status).toBe(403)
    expect(await refused.json()).toMatchObject({ mfaRequired: true })
    await endTerm(who)
    expect((await addDocument(who)).status).toBe(403)
  })

  it.each(['vice-president', 'scholastic-director', 'webmaster', 'media-manager', 'uscf-delegate'])('the %s seat does not edit them', async (slug) => {
    expect((await addDocument(await holder(slug))).status).toBe(403)
  })
})
