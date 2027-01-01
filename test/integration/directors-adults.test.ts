// test/integration/directors-adults.test.ts
// A director is an adult's own account: a child's profile, which its guardian holds, is refused in words.
import { env } from 'cloudflare:test'
import { beforeEach, expect, it } from 'vitest'
import { NO_CHILD_DIRECTOR, onRequestPost as assignDirector } from '../../functions/api/admin/tournaments/[id]/directors'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(resetHarness)

it('refuses a child\'s profile as a director, writes nothing, and takes the guardian\'s own account', async () => {
  const admin = await seedAdmin()
  const parent = await seedMember()
  const child = await seedMember()
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
  const id = await seedTournament()
  const name = (memberId: string) => invoke(assignDirector, { method: 'POST', as: admin, params: { id }, body: { memberId } })
  const refused = await name(child)
  expect(refused.status).toBe(400)
  expect((await refused.json<{ error: string }>()).error).toBe(NO_CHILD_DIRECTOR)
  expect(await env.DB.prepare('SELECT 1 FROM tournament_directors WHERE tournament_id = ?').bind(id).first()).toBeNull()
  expect((await name(parent)).status).toBe(201)
})
