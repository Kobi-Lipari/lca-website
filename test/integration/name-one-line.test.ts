// test/integration/name-one-line.test.ts
//
// A name is one line (validateFullName, functions/utils/admin/members.ts). A member could once save a name with a line
// break in it, PATCH /api/me, and a parent a child's, POST /api/me/children; the second line then began a row of its
// own in the rating report a director downloads, where a spreadsheet could read it as a formula. Both are refused,
// and nothing is stored. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPatch as mePatch } from '../../functions/api/me'
import { onRequestPost as childrenPost } from '../../functions/api/me/children'
import { seedMember } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(resetHarness)

const BROKEN = ["Ann Lee\n=cmd|'/c calc'!A1", 'Ann\r\nLee', 'Ann\u0000Lee', 'Ann\u2028Lee']

describe('a name with a line break or a control character is refused', () => {
  it('on a member\'s own profile, as one line and as two parts', async () => {
    const member = await seedMember({ fullName: 'Ann Lee' })
    for (const fullName of BROKEN) {
      const result = await invoke(mePatch, { as: member, method: 'PATCH', body: { fullName } })
      expect(result.status, JSON.stringify(fullName)).toBe(400)
      expect(await result.json()).toEqual({ error: 'A name cannot hold a line break' })
    }
    expect(await env.DB.prepare('SELECT full_name FROM members WHERE id = ?').bind(member).first()).toEqual({ full_name: 'Ann Lee' })
    // The two parts are tidied as they always were: a line break between words becomes a space.
    expect((await invoke(mePatch, { as: member, method: 'PATCH', body: { firstName: 'Ann', lastName: 'Lee\nSmith' } })).status).toBe(200)
    expect(await env.DB.prepare('SELECT full_name FROM members WHERE id = ?').bind(member).first()).toEqual({ full_name: 'Ann Lee Smith' })
    // A plain name is saved as before.
    expect((await invoke(mePatch, { as: member, method: 'PATCH', body: { fullName: 'Ann Marie Lee' } })).status).toBe(200)
  })

  it('on a child a parent adds', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const result = await invoke(childrenPost, { as: parent, method: 'POST', body: { fullName: BROKEN[0] } })
    expect(result.status).toBe(400)
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE guardian_id = ?').bind(parent).first()).toEqual({ n: 0 })
  })
})
