// test/integration/child-remove-log.test.ts
//
// A guardian's own removal of a child account (DELETE /api/me/children/[id])
// when an activity log line names the child as its target, as when an LCA
// admin renamed the profile. Before decision 95 the line's foreign key
// refused the delete. Now the line stays, its words kept in target_label,
// and loses the link, in the batch and in the one a database before
// migration 0066 runs instead. Lines about anyone else stay as they were.
// Every name and address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestDelete as childDelete } from '../../functions/api/me/children/[id]'
import { laggingDb } from './clubTables'
import { seedAdmin, seedMember } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(() => {
  resetHarness()
  vi.restoreAllMocks()
})

let seq = 0

async function childOf(guardian: string, name: string): Promise<string> {
  const id = `child-example-log-${++seq}`
  await env.DB.prepare("INSERT INTO members (id, email, full_name, guardian_id) VALUES (?, 'family@example.org', ?, ?)").bind(id, name, guardian).run()
  return id
}

async function lineAbout(actor: string, target: string, label: string): Promise<string> {
  const id = `aud-child-example-${++seq}`
  await env.DB.prepare("INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail) VALUES (?, ?, 'admin@example.org', 'child_rename', ?, ?, '{\"from\":\"Kid One\"}')")
    .bind(id, actor, target, label).run()
  return id
}

const lineOf = (id: string) =>
  env.DB.prepare('SELECT action, target_member_id, target_label, detail FROM admin_audit_log WHERE id = ?').bind(id).first<Record<string, string | null>>()

describe('a guardian removes a child an activity line names', () => {
  it('removes the child, keeps the line with its words, and empties only its link', async () => {
    const admin = await seedAdmin()
    const guardian = await seedMember({ fullName: 'Player Guardian', email: 'guardian@example.org' })
    const kid = await childOf(guardian, 'Player Kid')
    const other = await childOf(guardian, 'Player Other Kid')
    const about = await lineAbout(admin, kid, 'Player Kid')
    const aboutOther = await lineAbout(admin, other, 'Player Other Kid')

    const res = await invoke(childDelete, { method: 'DELETE', as: guardian, params: { id: kid } })
    expect(res.status).toBe(200)
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(kid).first()).toBeNull()
    expect(await lineOf(about)).toEqual({ action: 'child_rename', target_member_id: null, target_label: 'Player Kid', detail: '{"from":"Kid One"}' })
    expect(await lineOf(aboutOther)).toMatchObject({ target_member_id: other, target_label: 'Player Other Kid' })
  })

  it('does the same before migration 0066 has run, in the batch that runs without the club tables', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const admin = await seedAdmin()
    const guardian = await seedMember({ fullName: 'Player Guardian Two', email: 'guardian.two@example.org' })
    const kid = await childOf(guardian, 'Player Kid Two')
    const about = await lineAbout(admin, kid, 'Player Kid Two')

    const res = await invoke(childDelete, { method: 'DELETE', as: guardian, params: { id: kid }, env: { DB: laggingDb({ name: 'club_rep_requests', kind: 'table' }) } })
    expect(res.status).toBe(200)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(kid).first()).toBeNull()
    expect(await lineOf(about)).toMatchObject({ target_member_id: null, target_label: 'Player Kid Two' })
  })

  it('leaves the line as it was when someone else asks, and the child stays', async () => {
    const admin = await seedAdmin()
    const guardian = await seedMember({ fullName: 'Player Guardian Three', email: 'guardian.three@example.org' })
    const stranger = await seedMember({ fullName: 'Player Stranger', email: 'stranger@example.org' })
    const kid = await childOf(guardian, 'Player Kid Three')
    const about = await lineAbout(admin, kid, 'Player Kid Three')

    expect((await invoke(childDelete, { method: 'DELETE', as: stranger, params: { id: kid } })).status).toBe(404)
    expect(await lineOf(about)).toMatchObject({ target_member_id: kid })
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(kid).first()).not.toBeNull()
  })
})
