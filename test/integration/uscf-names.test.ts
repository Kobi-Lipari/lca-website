// test/integration/uscf-names.test.ts
//
// Admin's "US Chess names" (functions/utils/membership/uscfNames.ts): a US Chess ID saved on a profile, at a first sign-in
// and on a child has its name compared with the member's, the ones that differ are listed for an LCA admin, one can be
// marked as fine, and a lookup that fails never holds up or refuses the save. Every name and ID is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../domain/contracts'
import { onRequestPatch as mePatch, onRequestPost as mePost } from '../../functions/api/me'
import { onRequestPost as childPost } from '../../functions/api/me/children'
import { onRequestPatch as childPatch } from '../../functions/api/me/children/[id]'
import { onRequestGet as namesGet, onRequestPost as namesPost } from '../../functions/api/admin/members/uscf-names'
import { upsertMemberFromAuth } from '../../functions/utils/admin/members'
import { snapshotMemberRatings } from '../../functions/utils/membership/ratingSnapshots'
import { LOOKUP_WAIT_MS, refreshUscfBriefly } from '../../functions/utils/uscf'
import { seedAdmin, seedMember } from './factories'
import { expectContract, invoke, resetHarness, uscfBehavior } from './harness'

const list = contracts['admin/members/uscf-names'].GET
const mark = contracts['admin/members/uscf-names'].POST
let n = 0
const newId = () => `7${String(++n).padStart(7, '0')}`
/** An ID US Chess knows under this name. */
function player(firstName: string, lastName: string): string {
  const id = newId()
  uscfBehavior.members[id] = { firstName, lastName, ratings: [{ ratingSystem: 'R', rating: 1200 }] } as (typeof uscfBehavior.members)[string]
  return id
}
const row = (memberId: string) => env.DB.prepare('SELECT uscf_id, uscf_name, state FROM uscf_name_checks WHERE member_id = ?').bind(memberId).first()
async function listed() {
  const res = await invoke(namesGet, { as: await seedAdmin(), aal: 'aal2' })
  expect(res.status).toBe(200)
  return expectContract(res, list.response)
}
const saveId = (as: string, uscfId: string | null, extra: object = {}) => invoke(mePatch, { as, method: 'PATCH', body: { uscfId, ...extra } })

beforeEach(async () => {
  resetHarness()
  uscfBehavior.reachable = true
  await env.DB.prepare('DELETE FROM uscf_name_checks').run()
})

describe('an ID saved on My Profile', () => {
  it('is listed when the names differ, with US Chess\'s name, and not when they go together', async () => {
    const other = await seedMember({ fullName: 'Ava Sample', email: 'ava.names@test.lca' })
    const uscfId = player('ROBERT', 'TESTWOOD')
    const saved = await saveId(other, uscfId)
    expect(saved.status).toBe(200)
    expect(((await saved.json()) as { member: { uscf_id: string; uscf_rating: number } }).member).toMatchObject({ uscf_id: uscfId, uscf_rating: 1200 })
    const nick = await seedMember({ fullName: 'Mike Sample' })
    expect((await saveId(nick, player('Michael', 'Sample'))).status).toBe(200)
    expect(await row(nick)).toBeNull()

    const answer = await listed()
    expect(answer).toMatchObject({ total: 1, members: [{ id: other, fullName: 'Ava Sample', email: 'ava.names@test.lca', uscfId, uscfName: 'Robert Testwood', guardian: null }] })
  })

  it('leaves the list by itself once the name or the ID is put right', async () => {
    const one = await seedMember({ fullName: 'Ava Sample' })
    await saveId(one, player('Robert', 'Testwood'))
    const two = await seedMember({ fullName: 'Cy Sample' })
    await saveId(two, player('Ann', 'Testwood'))
    expect((await listed()).total).toBe(2)
    await invoke(mePatch, { as: one, method: 'PATCH', body: { fullName: 'Robert Testwood' } })
    await saveId(two, player('Cy', 'Sample'))
    expect(await listed()).toEqual({ total: 0, members: [] })
  })

  it('is listed when US Chess knows no such ID', async () => {
    const member = await seedMember({ fullName: 'Ava Sample' })
    expect((await saveId(member, newId())).status).toBe(200)
    expect((await listed()).members[0]).toMatchObject({ id: member, uscfName: null })
  })

  it('is refused as before, and not looked at, when another account holds it', async () => {
    const uscfId = player('Robert', 'Testwood')
    await seedMember({ fullName: 'Robert Testwood', uscfId })
    const member = await seedMember({ fullName: 'Ava Sample' })
    expect((await saveId(member, uscfId)).status).toBe(409)
    expect(await row(member)).toBeNull()
  })
})

describe('a lookup that does not answer', () => {
  it('leaves the save as made, and the nightly run compares the name later', async () => {
    const member = await seedMember({ fullName: 'Ava Sample' })
    const uscfId = player('Robert', 'Testwood')
    uscfBehavior.reachable = false
    const res = await saveId(member, uscfId)
    expect(res.status).toBe(200)
    expect(((await res.json()) as { member: { uscf_id: string } }).member.uscf_id).toBe(uscfId)
    expect(await row(member)).toMatchObject({ state: 'waiting' })
    expect((await listed()).total).toBe(0)

    uscfBehavior.reachable = true
    await snapshotMemberRatings(env.DB, { stampUnanswered: true })
    expect((await listed()).members.map((m) => m.id)).toEqual([member])
  })

  it('that is slow holds the answer a short time only', async () => {
    const underneath = globalThis.fetch
    let answer: (r: Response) => void = () => {}
    globalThis.fetch = (() => new Promise<Response>((done) => { answer = done })) as typeof fetch
    vi.useFakeTimers()
    const work: Promise<unknown>[] = []
    try {
      const member = await seedMember({ fullName: 'Ava Sample' })
      let done = false
      const waiting = refreshUscfBriefly({ env: { DB: env.DB }, waitUntil: (w) => { work.push(w) } }, member, '70000099').then(() => { done = true })
      await vi.advanceTimersByTimeAsync(LOOKUP_WAIT_MS - 1)
      expect(done).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      await waiting
      expect(done).toBe(true)
    } finally {
      vi.useRealTimers()
      answer(Response.json({}, { status: 503 }))
      await Promise.all(work)
      globalThis.fetch = underneath
    }
  })

  it('and a database without the table leave the save as made', async () => {
    await env.DB.prepare('ALTER TABLE uscf_name_checks RENAME TO uscf_name_checks_away').run()
    try {
      const member = await seedMember({ fullName: 'Ava Sample' })
      expect((await saveId(member, player('Robert', 'Testwood'))).status).toBe(200)
      expect((await env.DB.prepare('SELECT uscf_rating FROM members WHERE id = ?').bind(member).first<{ uscf_rating: number }>())!.uscf_rating).toBe(1200)
    } finally {
      await env.DB.prepare('ALTER TABLE uscf_name_checks_away RENAME TO uscf_name_checks').run()
    }
  })
})

describe('a first sign-in and a child', () => {
  it('compares the ID given at sign-up', async () => {
    const id = `first-${newId()}`
    await upsertMemberFromAuth(env.DB, { id, email: 'first.names@test.lca', user_metadata: { full_name: 'Ava Sample', uscf_id: player('Robert', 'Testwood') } })
    expect(await row(id)).toMatchObject({ state: 'waiting' })
    await snapshotMemberRatings(env.DB, { stampUnanswered: true })
    expect((await listed()).members.map((m) => m.id)).toEqual([id])
    // A sign-in after the first looks nothing up again.
    expect((await invoke(mePost, { as: id, method: 'POST' })).status).toBe(201)
    expect(await row(id)).toMatchObject({ state: 'differs' })
  })

  it('compares a child\'s ID, added or changed, and names the parent', async () => {
    const parent = await seedMember({ fullName: 'Robert Testwood' })
    const own = player('Robert', 'Testwood')
    expect((await invoke(childPost, { as: parent, method: 'POST', body: { fullName: 'Ava Testwood', uscfId: own } })).status).toBe(201)
    const child = (await env.DB.prepare('SELECT id FROM members WHERE guardian_id = ?').bind(parent).first<{ id: string }>())!.id
    expect((await listed()).members).toMatchObject([{ id: child, uscfName: 'Robert Testwood', guardian: 'Robert Testwood' }])
    expect((await invoke(childPatch, { as: parent, method: 'PATCH', params: { id: child }, body: { uscfId: player('Ava', 'Testwood') } })).status).toBe(200)
    expect((await listed()).total).toBe(0)
  })
})

describe('marking one as fine', () => {
  it('takes it off the list for that ID, once, with a line in the activity log, and another ID is compared anew', async () => {
    const admin = await seedAdmin()
    const member = await seedMember({ fullName: 'Ava Sample' })
    const uscfId = player('Robert', 'Testwood')
    await saveId(member, uscfId)
    const body = { memberId: member, uscfId }
    expect(mark.request.safeParse(body).success).toBe(true)
    const res = await invoke(namesPost, { as: admin, aal: 'aal2', method: 'POST', body })
    expect(res.status).toBe(200)
    await expectContract(res, mark.response)
    expect((await listed()).total).toBe(0)
    expect((await invoke(namesPost, { as: admin, aal: 'aal2', method: 'POST', body })).status).toBe(404)
    const lines = await env.DB.prepare("SELECT actor_id, target_label, detail FROM admin_audit_log WHERE action = 'uscf_name_fine' AND target_member_id = ?").bind(member).all()
    expect(lines.results).toEqual([{ actor_id: admin, target_label: 'Ava Sample', detail: JSON.stringify({ uscf_id: uscfId }) }])

    // Taken off and put on again, the same ID is still fine; another one is not.
    await saveId(member, null)
    await saveId(member, uscfId)
    expect((await listed()).total).toBe(0)
    await saveId(member, player('Ann', 'Testwood'))
    expect((await listed()).total).toBe(1)
  })

  it('and the list are an LCA admin\'s alone', async () => {
    const member = await seedMember()
    for (const [who, status] of [[undefined, 401], [member, 403], [await seedMember({ role: 'club_rep' }), 403], [await seedMember({ role: 'lca_observer' }), 403]] as const) {
      expect((await invoke(namesGet, { ...(who ? { as: who } : {}) })).status).toBe(status)
      expect((await invoke(namesPost, { ...(who ? { as: who } : {}), method: 'POST', body: { memberId: member, uscfId: '70000001' } })).status).toBe(status)
    }
  })
})
