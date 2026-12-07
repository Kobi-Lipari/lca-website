// test/integration/name-checks.test.ts
//
// Admin's "Names to check" (nameParts), GET and POST
// /api/admin/members/names, through the real handlers on the database built
// from the migrations:
// - role safety: signed out 401, a member 403, an LCA admin 404 while
//   NAME_PARTS_ON is unset, before the body or the database is read;
// - GET answers the counts and the names to check, by last name, with why
//   each needs a check, a walk-in marked, and nothing else; a name confirmed
//   through the admin's name fix leaves the list;
// - POST splits the names stored before the parts existed, 200 at a time,
//   from where the last request stopped: a sure split is kept as 'auto' and
//   written again from its parts, an unsure one as 'check' with its line
//   kept, the placeholder of an account made ahead keeps no parts, a name
//   that already has parts is left alone, and a run is one line in the
//   activity log with its counts summed;
// - a body its contract refuses is 400.
// NAME_PARTS_ON is false in the tree. It is read here through a getter on the
// mocked module, set for every case unless the case says otherwise. Every
// name and address here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nameChecksResponseSchema, namesSplitResponseSchema } from '../../domain/contracts/members'
import { NAMES_SPLIT_PER_REQUEST } from '../../domain/members/nameCheck'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { onRequestGet as namesGet, onRequestPost as namesPost } from '../../functions/api/admin/members/names'
import { onRequestPatch as namePatch } from '../../functions/api/admin/members/[id]/name'
import { SPLIT_LINE_LABEL, splitLineId } from '../../functions/utils/admin/nameChecks'
import { seedAdmin, seedMember } from './factories'
import { expectContract, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ namesOn: true }))
vi.mock('../../functions/utils/admin/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/admin/switches')>()
  return {
    ...real,
    get NAME_PARTS_ON() {
      return flags.namesOn
    },
  }
})

beforeEach(() => {
  resetHarness()
  flags.namesOn = true
})
afterEach(() => {
  flags.namesOn = true
})

const RUN = 'run-0000-1111-2222-3333'

async function setName(id: string, fullName: string, first: string | null, last: string | null, check: string | null) {
  await env.DB.prepare('UPDATE members SET full_name = ?, first_name = ?, last_name = ?, name_check = ? WHERE id = ?').bind(fullName, first, last, check, id).run()
}

async function nameOf(id: string) {
  return env.DB.prepare('SELECT full_name, first_name, last_name, name_check FROM members WHERE id = ?').bind(id).first()
}

describe('who may', () => {
  it('answers 401 signed out, 403 to a member, and 404 to an LCA admin while the switch is off', async () => {
    const member = await seedMember()
    const admin = await seedAdmin()
    for (const handler of [namesGet, namesPost]) {
      const method = handler === namesGet ? 'GET' : 'POST'
      expect((await invoke(handler, { method, body: method === 'POST' ? { runId: RUN } : undefined })).status).toBe(401)
      expect((await invoke(handler, { method, as: member, body: method === 'POST' ? { runId: RUN } : undefined })).status).toBe(403)
    }
    flags.namesOn = false
    expect((await invoke(namesGet, { as: admin })).status).toBe(404)
    // Refused before the body is read: a body the contract would refuse is 404 too, and nothing is split.
    const other = await seedMember({ fullName: 'Sample, Ava' })
    expect((await invoke(namesPost, { method: 'POST', as: admin, body: { runId: 'x' } })).status).toBe(404)
    expect((await invoke(namesPost, { method: 'POST', as: admin, body: { runId: RUN } })).status).toBe(404)
    expect(await nameOf(other)).toMatchObject({ full_name: 'Sample, Ava', first_name: null })
  })
})

describe('GET: the names to check', () => {
  it('answers the counts and the names to check by last name, with why, and a walk-in marked', async () => {
    const admin = await seedAdmin()
    await setName(admin, 'Admin Sample', 'Admin', 'Sample', 'confirmed')
    const ben = await seedMember({ fullName: 'Ben Marie Testwood', email: 'ben@example.org' })
    await setName(ben, 'Ben Marie Testwood', 'Ben Marie', 'Testwood', 'check')
    const ava = await seedMember({ fullName: 'AVA ABLE', email: 'ava@example.org' })
    await setName(ava, 'AVA ABLE', 'Ava', 'Able', 'check')
    const walkIn = await seedMember({ fullName: 'Cy de la Sample', role: 'guest', email: 'walkin@example.org' })
    await setName(walkIn, 'Cy de la Sample', 'Cy', 'de la Sample', 'check')
    const sure = await seedMember({ fullName: 'Dee Sample' })
    await setName(sure, 'Dee Sample', 'Dee', 'Sample', 'auto')
    await seedMember({ fullName: 'Not Split Yet' })
    await seedMember({ fullName: PAST_MEMBER_NAME })

    const res = await invoke(namesGet, { as: admin })
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Cache-Control')).toBe('no-store')
    const body = await expectContract(res, nameChecksResponseSchema)
    expect(body.toCheck).toBe(3)
    // Every row the factories made has no parts, the placeholder aside.
    const unsplit = await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE first_name IS NULL AND last_name IS NULL AND full_name != ?').bind(PAST_MEMBER_NAME).first<{ n: number }>()
    expect(body.notSplit).toBe(unsplit!.n)
    expect(body.members).toEqual([
      { id: ava, fullName: 'AVA ABLE', firstName: 'Ava', lastName: 'Able', email: 'ava@example.org', walkIn: false, doubts: ['allCapitals'] },
      { id: walkIn, fullName: 'Cy de la Sample', firstName: 'Cy', lastName: 'de la Sample', email: 'walkin@example.org', walkIn: true, doubts: ['manyWords', 'particle'] },
      { id: ben, fullName: 'Ben Marie Testwood', firstName: 'Ben Marie', lastName: 'Testwood', email: 'ben@example.org', walkIn: false, doubts: ['manyWords'] },
    ])
  })

  it('drops a name once the admin confirms it through the name fix', async () => {
    const admin = await seedAdmin()
    const ava = await seedMember({ fullName: 'Ava Marie Sample' })
    await setName(ava, 'Ava Marie Sample', 'Ava Marie', 'Sample', 'check')
    const before = await expectContract(await invoke(namesGet, { as: admin }), nameChecksResponseSchema)
    expect(before.members.map((m) => m.id)).toContain(ava)
    const fixed = await invoke(namePatch, { method: 'PATCH', as: admin, params: { id: ava }, body: { firstName: 'Ava', lastName: 'Marie Sample' } })
    expect(fixed.status).toBe(200)
    const body = await expectContract(await invoke(namesGet, { as: admin }), nameChecksResponseSchema)
    expect(body.toCheck).toBe(before.toCheck - 1)
    expect(body.members.map((m) => m.id)).not.toContain(ava)
    expect(await nameOf(ava)).toEqual({ full_name: 'Ava Marie Sample', first_name: 'Ava', last_name: 'Marie Sample', name_check: 'confirmed' })
  })
})

describe('POST: the split step', () => {
  it('splits every stored name, a request at a time, and leaves alone what it should', async () => {
    const admin = await seedAdmin()
    const splitBefore = await env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE name_check IN ('auto', 'check')").first<{ n: number }>()
    // More names than one request reads, so the run takes more than one request.
    const many: string[] = []
    for (let i = 0; i < NAMES_SPLIT_PER_REQUEST + 5; i++) many.push(await seedMember({ fullName: `Player Number${String.fromCharCode(97 + (i % 26))}` }))
    const comma = await seedMember({ fullName: 'Sample, Ava' })
    const unsure = await seedMember({ fullName: 'ava marie sample' })
    const placeholder = await seedMember({ fullName: PAST_MEMBER_NAME })
    const typed = await seedMember({ fullName: 'Ben de Sample' })
    await setName(typed, 'Ben de Sample', 'Ben', 'de Sample', 'confirmed')

    let after: string | undefined
    let requests = 0
    const totals = { sure: 0, toCheck: 0 }
    do {
      const res = await invoke(namesPost, { method: 'POST', as: admin, body: after === undefined ? { runId: RUN } : { runId: RUN, after } })
      expect(res.status).toBe(200)
      const answer = await expectContract(res, namesSplitResponseSchema)
      totals.sure += answer.sure
      totals.toCheck += answer.toCheck
      after = answer.next ?? undefined
      requests++
    } while (after !== undefined)
    expect(requests).toBeGreaterThanOrEqual(2)

    expect(await nameOf(comma)).toEqual({ full_name: 'Ava Sample', first_name: 'Ava', last_name: 'Sample', name_check: 'auto' })
    expect(await nameOf(unsure)).toEqual({ full_name: 'ava marie sample', first_name: 'Ava Marie', last_name: 'Sample', name_check: 'check' })
    expect(await nameOf(placeholder)).toEqual({ full_name: PAST_MEMBER_NAME, first_name: null, last_name: null, name_check: null })
    expect(await nameOf(typed)).toEqual({ full_name: 'Ben de Sample', first_name: 'Ben', last_name: 'de Sample', name_check: 'confirmed' })
    for (const id of many) expect(await nameOf(id)).toMatchObject({ first_name: 'Player', name_check: 'auto' })

    const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE first_name IS NULL AND last_name IS NULL AND full_name != ?').bind(PAST_MEMBER_NAME).first<{ n: number }>()
    expect(left!.n).toBe(0)
    const all = await env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE name_check IN ('auto', 'check')").first<{ n: number }>()
    expect(totals.sure + totals.toCheck).toBe(all!.n - splitBefore!.n)

    // One line in the activity log for the run, with the counts summed and no name.
    const { results } = await env.DB.prepare("SELECT id, target_member_id, target_label, detail FROM admin_audit_log WHERE action = 'names_split' AND actor_id = ?").bind(admin).all<{ id: string; target_member_id: string | null; target_label: string; detail: string }>()
    expect(results).toHaveLength(1)
    expect(results![0]).toMatchObject({ id: splitLineId(admin, RUN), target_member_id: null, target_label: SPLIT_LINE_LABEL })
    expect(JSON.parse(results![0].detail)).toEqual(totals)
  })

  it('a second run changes nothing and writes no line', async () => {
    const admin = await seedAdmin()
    await seedMember({ fullName: 'Sample, Ava' })
    const run = async (runId: string) => {
      let after: string | undefined
      do {
        const answer = await expectContract(await invoke(namesPost, { method: 'POST', as: admin, body: after === undefined ? { runId } : { runId, after } }), namesSplitResponseSchema)
        after = answer.next ?? undefined
      } while (after !== undefined)
    }
    await run(RUN)
    const rows = async () => (await env.DB.prepare('SELECT id, full_name, first_name, last_name, name_check FROM members ORDER BY id').all()).results
    const before = await rows()
    await run('run-4444-5555-6666-7777')
    expect(await rows()).toEqual(before)
    const lines = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'names_split' AND id = ?").bind(splitLineId(admin, 'run-4444-5555-6666-7777')).first<{ n: number }>()
    expect(lines!.n).toBe(0)
  })

  it('refuses a body its contract refuses', async () => {
    const admin = await seedAdmin()
    for (const body of [{}, { runId: 'short' }, { runId: RUN, after: 7 }, { runId: RUN, after: 'x'.repeat(201) }]) {
      expect((await invoke(namesPost, { method: 'POST', as: admin, body })).status).toBe(400)
    }
  })
})
