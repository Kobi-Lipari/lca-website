// test/integration/member-delete-approver.test.ts
//
// DELETE /api/admin/members/[id] for a member who approved a representative's
// club event through POST /api/admin/tournaments/[id]/approval (WS09
// checkpoint V's review), with REGION_EVENTS_ON set through a getter on its
// own module. Changed when the member delete was made safe (decision 95),
// and again by decision 111:
// - the approve writes a row in the activity log naming the LCA admin as the
//   one who acted, so the delete is refused with words that say so, and the
//   row, approved_by and approved_at stay as they were;
// - a member the activity log does not name, approver or not, is deleted,
//   approved_by is cleared and approved_at kept;
// - a member with a row in the activity log and no approval is refused the
//   same way, and the row keeps its link to them;
// - a member with an entry who has also played is refused with 409 and
//   keeps their account, the entry and the log line (on main before this
//   change, the entry was removed one statement at a time before the batch
//   failed). This shows a refusal changes nothing; the batch's own all or
//   nothing, with a row landing after the reads, is held by
//   test/integration/member-delete.test.ts's guard cases.
// The mail switches are set here through getters as well, at today's values,
// so the approve's email goes the same way whatever they ship as. Every club,
// person, address and event is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { onRequestPost as approval } from '../../functions/api/admin/tournaments/[id]/approval'
import { MEMBER_DELETE_WORDS } from '../../domain/membership/memberDelete'
import { seedAdmin, seedClub, seedMember, seedRegistration, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'
import { noWaits } from './mailRuns'

const flags = vi.hoisted(() => ({ regionOn: false, listsOn: false, sender: 'resend' as 'resend' | 'ses' }))
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get REGION_EVENTS_ON() {
      return flags.regionOn
    },
  }
})
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_SENDER() {
      return flags.sender
    },
  }
})

beforeEach(() => {
  resetHarness()
  flags.regionOn = true
  flags.listsOn = false
  flags.sender = 'resend'
  noWaits()
})
afterEach(() => {
  flags.regionOn = false
  vi.restoreAllMocks()
})

const REGION = 'Example Delta Region'
let seq = 0

const remove = (as: string, id: string) => invoke(memberDelete, { method: 'DELETE', as, params: { id } })
const exists = async (id: string) => (await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(id).first()) !== null
const approverOf = async (id: string) =>
  env.DB.prepare('SELECT approved_by, approved_at IS NOT NULL AS approved FROM tournaments WHERE id = ?').bind(id).first<{ approved_by: string | null; approved: number }>()

/** A representative's draft for a club in the region, marked for approval. */
async function draft(): Promise<string> {
  const n = ++seq
  const club = await seedClub({ name: `Example Chess Club ${n}` })
  await env.DB.prepare('UPDATE clubs SET region = ? WHERE id = ?').bind(REGION, club).run()
  const representative = await seedMember({ fullName: 'Player One', email: `player.one.${n}@example.org` })
  const seat = `seat-approver-${n}`
  await env.DB.prepare("INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active) VALUES (?, 'Example Region Representative', '', 99, ?, 'regional_rep', 1)").bind(seat, seat).run()
  await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(seat, REGION).run()
  await env.DB.prepare('INSERT INTO board_seat_assignments (id, seat_id, member_id) VALUES (?, ?, ?)').bind(`term-${seat}`, seat, representative).run()
  const id = await seedTournament({ name: `Example Winter Open ${n}`, date: '2026-12-12', clubId: club, createdBy: representative, entryFee: 0, sections: [{ name: 'Open', entryFee: 0 }], isVisible: false })
  await env.DB.prepare('UPDATE tournaments SET needs_lca_approval = 1 WHERE id = ?').bind(id).run()
  return id
}

describe('the member delete of an LCA admin who approved through the endpoint', () => {
  it('refuses an approver the activity log names, and leaves the line, approved_by and approved_at as they were (decision 111)', async () => {
    const deleter = await seedAdmin()
    const approver = await seedMember({ role: 'lca_admin', fullName: 'Player Two', email: 'player.two@example.org' })
    const event = await draft()
    expect((await invoke(approval, { method: 'POST', as: approver, params: { id: event }, body: { action: 'approve' } })).status).toBe(200)
    const logged = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit_log WHERE actor_id = ? AND action = 'tournament_approved'").bind(approver).first<{ n: number }>()
    expect(logged?.n).toBe(1)
    expect(await approverOf(event)).toEqual({ approved_by: approver, approved: 1 })

    const res = await remove(deleter, approver)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { error: string }).error).toBe(MEMBER_DELETE_WORDS.history)
    expect(await exists(approver)).toBe(true)
    expect(await approverOf(event)).toEqual({ approved_by: approver, approved: 1 })
    expect(await env.DB.prepare("SELECT actor_id, actor_label FROM admin_audit_log WHERE action = 'tournament_approved' AND target_label LIKE 'Example Winter Open%'").first())
      .toEqual({ actor_id: approver, actor_label: null })
  })

  it('deletes an approver the activity log does not name: approved_by is cleared and approved_at kept', async () => {
    const deleter = await seedAdmin()
    const approver = await seedMember({ role: 'lca_admin', fullName: 'Player Three', email: 'player.three@example.org' })
    const event = await draft()
    await env.DB.prepare("UPDATE tournaments SET approved_at = '2026-11-16 09:30:00', approved_by = ?, is_visible = 1 WHERE id = ?").bind(approver, event).run()
    const res = await remove(deleter, approver)
    expect(res.status).toBe(200)
    expect(await exists(approver)).toBe(false)
    expect(await env.DB.prepare('SELECT approved_by, approved_at FROM tournaments WHERE id = ?').bind(event).first()).toEqual({ approved_by: null, approved_at: '2026-11-16 09:30:00' })
  })
})

describe('a member the activity log names, since decision 111', () => {
  it('refuses them, saying why, and keeps the activity line linked to them', async () => {
    const deleter = await seedAdmin()
    const actor = await seedMember({ role: 'club_rep', fullName: 'Player Four', email: 'player.four@example.org' })
    await env.DB.prepare(
      "INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label) VALUES ('aud-example-1', ?, 'player.four@example.org', 'club_edit', 'Example Chess Club')",
    ).bind(actor).run()
    const res = await remove(deleter, actor)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { error: string }).error).toBe(MEMBER_DELETE_WORDS.history)
    expect(await exists(actor)).toBe(true)
    expect(await env.DB.prepare("SELECT actor_id, actor_email, actor_label, target_label FROM admin_audit_log WHERE id = 'aud-example-1'").first())
      .toEqual({ actor_id: actor, actor_email: 'player.four@example.org', actor_label: null, target_label: 'Example Chess Club' })
  })

  // On main before this change, the rows the delete removed one statement at a time went before the batch that failed,
  // so the member stayed and their entry was gone. Now a member who has played is refused before anything is written,
  // and keeps the account, the entry and the log line.
  it('refuses a member with an entry who has also played, and keeps the member and the entry', async () => {
    const deleter = await seedAdmin()
    const actor = await seedMember({ fullName: 'Player Five', email: 'player.five@example.org' })
    const event = await seedTournament({ name: 'Example Spring Swiss', date: '2027-03-13' })
    const entry = await seedRegistration({ tournamentId: event, memberId: actor })
    await env.DB.prepare(
      "INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label) VALUES ('aud-example-2', ?, 'player.five@example.org', 'club_edit', 'Example Chess Club')",
    ).bind(actor).run()
    await env.DB.prepare("INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result) VALUES ('game-example-2', ?, 1, 1, 'Open', ?, NULL, '1-0')").bind(event, actor).run()
    const res = await remove(deleter, actor)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { error: string }).error).toMatch(/^Nothing was changed\./)
    expect(await exists(actor)).toBe(true)
    expect(await env.DB.prepare('SELECT id FROM registrations WHERE id = ?').bind(entry).first()).toEqual({ id: entry })
    expect(await env.DB.prepare("SELECT actor_id FROM admin_audit_log WHERE id = 'aud-example-2'").first()).toEqual({ actor_id: actor })
  })
})
