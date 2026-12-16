// test/integration/name-parts.test.ts
//
// A member's first and last name, stored beside the one-line full name by
// every path that writes a name, through the real handlers on the database
// built from the migrations:
// - a first sign-in makes the row from the sign-in's own record: typed parts
//   are kept and confirmed, a one-line name is split by the rules, and a
//   name taken from the address is a guess to check;
// - PATCH /api/me, the admin's name fix and a parent's add and edit of a
//   child take firstName and lastName, which win over fullName and are
//   confirmed, the full name written from them; or one line, which is kept
//   as given, trimmed, as before, with the parts the rules make of it beside
//   it, 'auto' when sure and 'check' when not;
// - saving the same line again never undoes parts a person typed;
// - parts that are not text, or empty, or too long, are refused with words,
//   and the placeholder of an account made ahead is refused as parts too.
// Every name and address here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { onRequestPatch as namePatch } from '../../functions/api/admin/members/[id]/name'
import { onRequestPatch as mePatch, onRequestPost as mePost } from '../../functions/api/me'
import { onRequestPost as childrenPost } from '../../functions/api/me/children'
import { onRequestPatch as childPatch } from '../../functions/api/me/children/[id]'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { seedAdmin, seedMember } from './factories'
import { authBehavior, invoke, resetHarness } from './harness'

beforeEach(resetHarness)
afterEach(() => {
  authBehavior.extraMetadata = {}
})

interface NameRow {
  full_name: string
  first_name: string | null
  last_name: string | null
  name_check: string | null
}

async function nameOf(id: string): Promise<NameRow> {
  return (await env.DB.prepare('SELECT full_name, first_name, last_name, name_check FROM members WHERE id = ?').bind(id).first<NameRow>())!
}

const row = (full_name: string, first_name: string | null, last_name: string | null, name_check: string | null): NameRow =>
  ({ full_name, first_name, last_name, name_check })

describe('a first sign-in', () => {
  it('keeps the first and last name the sign-up form gave, confirmed', async () => {
    authBehavior.extraMetadata = { full_name: 'Ava de la Sample', first_name: ' Ava ', last_name: 'de la Sample' }
    const res = await invoke(mePost, { method: 'POST', as: 'new-ava' })
    expect(res.status).toBe(201)
    expect(await nameOf('new-ava')).toEqual(row('Ava de la Sample', 'Ava', 'de la Sample', 'confirmed'))
  })

  it('keeps a one-line name as given, with the parts the rules make of it', async () => {
    authBehavior.extraMetadata = { full_name: ' Sample, Ben ' }
    await invoke(mePost, { method: 'POST', as: 'new-ben' })
    expect(await nameOf('new-ben')).toEqual(row('Sample, Ben', 'Ben', 'Sample', 'auto'))
  })

  it('keeps an unsure one-line name as given, with a guess to check', async () => {
    authBehavior.extraMetadata = { full_name: 'CARA SAMPLE' }
    await invoke(mePost, { method: 'POST', as: 'new-cara' })
    expect(await nameOf('new-cara')).toEqual(row('CARA SAMPLE', 'Cara', 'Sample', 'check'))
  })

  it('guesses from the address when the record has no name, and marks it to check', async () => {
    authBehavior.extraMetadata = { full_name: '' }
    await invoke(mePost, { method: 'POST', as: 'dana.sample' })
    // The harness's address is <id>@test.lca, so the line is the part before the @.
    expect(await nameOf('dana.sample')).toEqual(row('dana.sample', 'Dana', 'Sample', 'check'))
  })

  it('keeps no parts for the placeholder of an account made ahead', async () => {
    authBehavior.extraMetadata = { full_name: PAST_MEMBER_NAME }
    await invoke(mePost, { method: 'POST', as: 'new-past' })
    expect(await nameOf('new-past')).toEqual(row(PAST_MEMBER_NAME, null, null, null))
  })
})

describe('PATCH /api/me', () => {
  it('stores typed parts as confirmed, and the full name from them', async () => {
    const id = await seedMember({ fullName: 'Old Name' })
    const res = await invoke(mePatch, { method: 'PATCH', as: id, body: { firstName: 'Ava Marie', lastName: ' Sample ' } })
    expect(res.status).toBe(200)
    expect((await res.json<{ member: NameRow }>()).member).toMatchObject(row('Ava Marie Sample', 'Ava Marie', 'Sample', 'confirmed'))
    expect(await nameOf(id)).toEqual(row('Ava Marie Sample', 'Ava Marie', 'Sample', 'confirmed'))
  })

  it('lets the parts win over a one-line name sent with them', async () => {
    const id = await seedMember({ fullName: 'Old Name' })
    await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: 'Something Else', firstName: 'Ava', lastName: 'Sample' } })
    expect(await nameOf(id)).toEqual(row('Ava Sample', 'Ava', 'Sample', 'confirmed'))
  })

  it('keeps a one-line name as given, sure or not, with the parts beside it', async () => {
    const id = await seedMember({ fullName: 'Old Name' })
    await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: ' Ava sample ' } })
    expect(await nameOf(id)).toEqual(row('Ava sample', 'Ava', 'Sample', 'auto'))
    await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: 'Ava Sample Jr.' } })
    expect(await nameOf(id)).toEqual(row('Ava Sample Jr.', 'Ava', 'Sample Jr.', 'check'))
  })

  it('keeps typed parts when the same one line is saved again', async () => {
    const id = await seedMember({ fullName: 'Old Name' })
    await invoke(mePatch, { method: 'PATCH', as: id, body: { firstName: 'Ava', lastName: 'de la Sample' } })
    const res = await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: ' Ava de la  Sample', uscfId: '' } })
    expect(res.status).toBe(200)
    expect(await nameOf(id)).toEqual(row('Ava de la Sample', 'Ava', 'de la Sample', 'confirmed'))
  })

  it('keeps the name, parts and all, when none is sent', async () => {
    const id = await seedMember({ fullName: 'Old Name' })
    await invoke(mePatch, { method: 'PATCH', as: id, body: { firstName: 'Ava', lastName: 'Sample' } })
    await invoke(mePatch, { method: 'PATCH', as: id, body: { uscfId: '12345678' } })
    expect(await nameOf(id)).toEqual(row('Ava Sample', 'Ava', 'Sample', 'confirmed'))
  })

  it('takes one part empty, for a person with one name', async () => {
    const id = await seedMember({ fullName: 'Old Name' })
    const res = await invoke(mePatch, { method: 'PATCH', as: id, body: { firstName: '', lastName: 'Sample' } })
    expect(res.status).toBe(200)
    expect(await nameOf(id)).toEqual(row('Sample', '', 'Sample', 'confirmed'))
  })

  it('refuses parts that are both empty, not text, too long, or the placeholder, and changes nothing', async () => {
    const id = await seedMember({ fullName: 'Old Name' })
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ firstName: ' ', lastName: '' }, 'A name is required'],
      [{ firstName: 'Ava', lastName: 7 }, 'A first or last name must be text'],
      [{ firstName: 'A'.repeat(60), lastName: 'B'.repeat(41) }, 'Name must be 100 characters or fewer'],
      [{ firstName: 'Past member', lastName: '(name to be added)' }, 'Enter your name.'],
    ]
    for (const [body, words] of cases) {
      const res = await invoke(mePatch, { method: 'PATCH', as: id, body })
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: words })
    }
    expect(await nameOf(id)).toEqual(row('Old Name', null, null, null))
  })
})

describe("the admin's name fix", () => {
  it('stores typed parts as confirmed and logs the change', async () => {
    const admin = await seedAdmin()
    const id = await seedMember({ fullName: 'AVA SAMPLE' })
    const res = await invoke(namePatch, { method: 'PATCH', as: admin, params: { id }, body: { firstName: 'Ava', lastName: 'Sample' } })
    expect(res.status).toBe(200)
    expect(await nameOf(id)).toEqual(row('Ava Sample', 'Ava', 'Sample', 'confirmed'))
    const log = await env.DB.prepare("SELECT detail FROM admin_audit_log WHERE action = 'name_change' AND target_member_id = ?").bind(id).all<{ detail: string }>()
    expect(log.results!.map((r) => JSON.parse(r.detail))).toEqual([{ from: 'AVA SAMPLE', to: 'Ava Sample' }])
  })

  it('confirms parts with the same full name, and logs that too', async () => {
    const admin = await seedAdmin()
    const id = await seedMember({ fullName: 'Ava Marie Sample' })
    await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: 'Ava Marie Sample' } })
    expect(await nameOf(id)).toEqual(row('Ava Marie Sample', 'Ava Marie', 'Sample', 'check'))
    const res = await invoke(namePatch, { method: 'PATCH', as: admin, params: { id }, body: { firstName: 'Ava', lastName: 'Marie Sample' } })
    expect(res.status).toBe(200)
    expect(await nameOf(id)).toEqual(row('Ava Marie Sample', 'Ava', 'Marie Sample', 'confirmed'))
    const log = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'name_change' AND target_member_id = ?").bind(id).first<{ n: number }>()
    expect(log!.n).toBe(1)
  })

  it('changes and logs nothing when the same parts are sent again', async () => {
    const admin = await seedAdmin()
    const id = await seedMember({ fullName: 'Old Name' })
    await invoke(namePatch, { method: 'PATCH', as: admin, params: { id }, body: { firstName: 'Ava', lastName: 'Sample' } })
    await invoke(namePatch, { method: 'PATCH', as: admin, params: { id }, body: { firstName: 'Ava', lastName: 'Sample' } })
    const log = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'name_change' AND target_member_id = ?").bind(id).first<{ n: number }>()
    expect(log!.n).toBe(1)
  })

  it('splits a one-line name, and still refuses none and the placeholder', async () => {
    const admin = await seedAdmin()
    const id = await seedMember({ fullName: 'Old Name' })
    await invoke(namePatch, { method: 'PATCH', as: admin, params: { id }, body: { fullName: 'Sample, Ava' } })
    expect(await nameOf(id)).toEqual(row('Sample, Ava', 'Ava', 'Sample', 'auto'))
    const none = await invoke(namePatch, { method: 'PATCH', as: admin, params: { id }, body: {} })
    expect(none.status).toBe(400)
    expect(await none.json()).toEqual({ error: 'A name is required' })
    const placeholder = await invoke(namePatch, { method: 'PATCH', as: admin, params: { id }, body: { fullName: PAST_MEMBER_NAME } })
    expect(placeholder.status).toBe(400)
    expect(await placeholder.json()).toEqual({ error: 'Enter a real name.' })
  })
})

describe("a parent's children", () => {
  it('adds a child with typed parts, confirmed, or a one-line name, split', async () => {
    const parent = await seedMember({ fullName: 'Parent Sample' })
    const typed = await invoke(childrenPost, { method: 'POST', as: parent, body: { firstName: 'Eli', lastName: 'Van Sample' } })
    expect(typed.status).toBe(201)
    const lined = await invoke(childrenPost, { method: 'POST', as: parent, body: { fullName: 'fay sample' } })
    expect(lined.status).toBe(201)
    const { results } = await env.DB.prepare('SELECT full_name, first_name, last_name, name_check FROM members WHERE guardian_id = ? ORDER BY created_at, rowid').bind(parent).all<NameRow>()
    expect(results).toEqual([row('Eli Van Sample', 'Eli', 'Van Sample', 'confirmed'), row('fay sample', 'Fay', 'Sample', 'check')])
  })

  it('refuses a child with no name', async () => {
    const parent = await seedMember({ fullName: 'Parent Sample' })
    const res = await invoke(childrenPost, { method: 'POST', as: parent, body: { firstName: '', lastName: ' ' } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'A name is required' })
  })

  it("edits a child's name, and keeps typed parts when the same line comes again", async () => {
    const parent = await seedMember({ fullName: 'Parent Sample' })
    await invoke(childrenPost, { method: 'POST', as: parent, body: { firstName: 'Gus', lastName: 'St. Sample' } })
    const child = (await env.DB.prepare('SELECT id FROM members WHERE guardian_id = ?').bind(parent).first<{ id: string }>())!.id
    await invoke(childPatch, { method: 'PATCH', as: parent, params: { id: child }, body: { fullName: 'Gus St. Sample' } })
    expect(await nameOf(child)).toEqual(row('Gus St. Sample', 'Gus', 'St. Sample', 'confirmed'))
    await invoke(childPatch, { method: 'PATCH', as: parent, params: { id: child }, body: { firstName: 'Gus', lastName: 'Sample' } })
    expect(await nameOf(child)).toEqual(row('Gus Sample', 'Gus', 'Sample', 'confirmed'))
    await invoke(childPatch, { method: 'PATCH', as: parent, params: { id: child }, body: { uscfId: null } })
    expect(await nameOf(child)).toEqual(row('Gus Sample', 'Gus', 'Sample', 'confirmed'))
  })
})
