// test/integration/observer-creates.test.ts
//
// LCA Observers create tournaments and run the ones they created (decision
// 18). With CREATION_ROLES_ON set, an lca_observer creates with the standing
// director's grant:
// - an LCA-run event is created (201) and the observer is written as its
//   first director, the row canManageTournament admits them by; naming a
//   club is refused with LCA_RUN_ONLY and writes nothing;
// - on that event the observer saves its setup, opens its entries and reads
//   its manage answer, as any director does;
// - on an event someone else made the observer is refused every write with
//   the plain 403 and still reads it, as every observer does; canManageTournament
//   has no blanket observer line;
// - an LCA admin who removes the observer as director takes the setup and the
//   entries with the row, and the observer reads the event as before; the
//   creator's delete of their hidden draft with no entries stays, as for a
//   tournament_director;
// - beyond their own creates, the grant brings what it brings a standing
//   director: named director of a club rep's club event, the Observer raises
//   its fee with the switch on (with it off, every director may, as today),
//   where an lca_officer named the same is refused; once their President seat
//   term ends, they still delete their own empty draft and raise a fee on an
//   event they direct;
// - an lca_officer creates nothing, and the observer still names no director;
// - the event gets a standing director's published-event review: the LCA
//   admins are told by email at its first publish.
// With CREATION_ROLES_ON unset, as it ships, the observer creates nothing.
// The constant is read through a getter on the mocked module, set for every
// case but the one that says otherwise, and put back after each.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FEES_NEED_PAYOUT_ACCOUNT, LCA_RUN_ONLY } from '../../domain/events/creation'
import { onRequestPost as createTournament } from '../../functions/api/admin/tournaments'
import { onRequestDelete as deleteTournament, onRequestPatch as patchTournament } from '../../functions/api/admin/tournaments/[id]'
import { onRequestGet as getManage } from '../../functions/api/admin/tournaments/[id]/manage'
import { onRequestPatch as patchRegistrationSettings } from '../../functions/api/admin/tournaments/[id]/registration'
import { onRequestDelete as removeDirector, onRequestPost as assignDirector } from '../../functions/api/admin/tournaments/[id]/directors'
import { canManageTournament } from '../../functions/utils/admin/permissions'
import { creatorGrant } from '../../functions/utils/events/creation'
import type { MemberRow } from '../../functions/types'
import { seedAdmin, seedClub, seedMember, seedPresident, seedTournament, seedTournamentDirector } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ rolesOn: false }))
vi.mock('../../functions/utils/events/creation', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/events/creation')>()
  return {
    ...real,
    get CREATION_ROLES_ON() {
      return flags.rolesOn
    },
  }
})

beforeEach(() => {
  resetHarness()
  flags.rolesOn = true
})
afterEach(() => {
  flags.rolesOn = false
  vi.restoreAllMocks()
})

let seq = 0

const create = (as: string, extra: Record<string, unknown> = {}) =>
  invoke(createTournament, {
    method: 'POST',
    as,
    body: { name: `Sample Winter Open ${++seq}`, location: 'Baton Rouge, LA', date: '2026-12-12', entryFee: 20, ...extra },
  })

async function createdId(as: string): Promise<string> {
  const res = await create(as)
  expect(res.status).toBe(201)
  return (await res.json<{ tournament: { id: string } }>()).tournament.id
}

async function memberRow(id: string): Promise<MemberRow> {
  const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(id).first<MemberRow>()
  if (!row) throw new Error(`no member ${id}`)
  return row
}

async function directorIds(tournamentId: string): Promise<string[]> {
  const { results } = await env.DB.prepare('SELECT member_id FROM tournament_directors WHERE tournament_id = ? ORDER BY member_id')
    .bind(tournamentId).all<{ member_id: string }>()
  return results.map((r) => r.member_id)
}

async function eventCount(): Promise<number> {
  return (await env.DB.prepare('SELECT COUNT(*) AS n FROM tournaments').first<{ n: number }>())?.n ?? 0
}

/** The id of the event's live section with this name. */
async function sectionId(tournamentId: string, name: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM tournament_sections WHERE tournament_id = ? AND name = ? AND archived_at IS NULL')
    .bind(tournamentId, name).first<{ id: string }>()
  if (!row) throw new Error(`no section ${name} on ${tournamentId}`)
  return row.id
}

/** A save that sets the event's Open section to $30, and what the section then charges. */
async function raiseToThirty(as: string, tournamentId: string): Promise<{ status: number; error?: string; fee: number | null }> {
  const id = await sectionId(tournamentId, 'Open')
  const res = await invoke(patchTournament, { method: 'PATCH', as, params: { id: tournamentId }, body: { sections: [{ id, name: 'Open', entryFee: 30 }] } })
  const body = await res.json<{ error?: string }>()
  const row = await env.DB.prepare('SELECT fee_regular FROM tournament_sections WHERE id = ?').bind(id).first<{ fee_regular: number | null }>()
  return { status: res.status, ...(body.error ? { error: body.error } : {}), fee: row?.fee_regular ?? null }
}

const deleteAs = (as: string, id: string) => invoke(deleteTournament, { method: 'DELETE', as, params: { id } })

const eventExists = async (id: string) => !!(await env.DB.prepare('SELECT 1 FROM tournaments WHERE id = ?').bind(id).first())

/** What the person gets from a setup save, opening entries and the manage answer on the event. */
async function runs(as: string, event: string) {
  const save = await invoke(patchTournament, { method: 'PATCH', as, params: { id: event }, body: { venue: `Sample Hall ${++seq}` } })
  const open = await invoke(patchRegistrationSettings, { method: 'PATCH', as, params: { id: event }, body: { registration_status: 'open' } })
  const manage = await invoke(getManage, { as, params: { id: event } })
  return { save: save.status, open: open.status, manage: manage.status }
}

describe('an LCA Observer creates an LCA-run event (decision 18)', () => {
  it('creates it with a fee, as a standing director may, and is written as its creator and its one director', async () => {
    const observer = await seedMember({ role: 'lca_observer', fullName: 'Player One' })
    const event = await createdId(observer)
    const row = await env.DB.prepare('SELECT club_id, created_by, is_visible, entry_fee FROM tournaments WHERE id = ?')
      .bind(event).first<{ club_id: string | null; created_by: string; is_visible: number; entry_fee: number }>()
    expect(row).toEqual({ club_id: null, created_by: observer, is_visible: 0, entry_fee: 20 })
    expect(await directorIds(event)).toEqual([observer])
    expect(await canManageTournament(env.DB, await memberRow(observer), event)).toBe(true)
  })

  it('is refused a club\'s event with LCA_RUN_ONLY, and nothing is written', async () => {
    const observer = await seedMember({ role: 'lca_observer' })
    const club = await seedClub()
    const before = await eventCount()
    const res = await create(observer, { clubId: club })
    expect(res.status).toBe(403)
    expect((await res.json<{ error: string }>()).error).toBe(LCA_RUN_ONLY)
    expect(await eventCount()).toBe(before)
  })

  it('creates nothing while CREATION_ROLES_ON is unset, as it ships', async () => {
    flags.rolesOn = false
    const observer = await seedMember({ role: 'lca_observer' })
    const before = await eventCount()
    const res = await create(observer)
    expect(res.status).toBe(403)
    expect(await eventCount()).toBe(before)
  })

  it('an LCA officer creates nothing: the decision names Observers alone', async () => {
    const officer = await seedMember({ role: 'lca_officer' })
    const before = await eventCount()
    expect((await create(officer)).status).toBe(403)
    expect(await eventCount()).toBe(before)
  })

  it('gets the published-event review a standing director\'s event gets: the LCA admins are told at the first publish', async () => {
    // The notice waits between one admin's email and the next; here the wait takes no time.
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((callback: () => void) => {
      queueMicrotask(callback)
      return 0
    }) as unknown as typeof setTimeout)
    await seedMember({ role: 'lca_admin', email: `review-${++seq}@example.org` })
    const observer = await seedMember({ role: 'lca_observer', fullName: 'Player One' })
    const event = await createdId(observer)
    expect(await creatorGrant(env.DB, event, true)).toBe('standing_director')
    const published = await invoke(patchTournament, { method: 'PATCH', as: observer, params: { id: event }, body: { isVisible: true } })
    expect(published.status).toBe(200)
    expect(emailOutbox.length).toBeGreaterThan(0)
    for (const email of emailOutbox) expect(email.subject).toContain('Published by Player One')
  })
})

describe('the Observer runs their own event and no one else\'s', () => {
  it('saves the setup, opens entries and reads the manage answer on the event they created', async () => {
    const observer = await seedMember({ role: 'lca_observer' })
    const event = await createdId(observer)
    expect(await runs(observer, event)).toEqual({ save: 200, open: 200, manage: 200 })
    const row = await env.DB.prepare('SELECT registration_status FROM tournaments WHERE id = ?').bind(event).first<{ registration_status: string }>()
    expect(row?.registration_status).toBe('open')
  })

  it('is refused every write on another person\'s event, and still reads it', async () => {
    const observer = await seedMember({ role: 'lca_observer' })
    await createdId(observer)
    const someone = await seedMember({ role: 'tournament_director' })
    const other = await seedTournament({ isVisible: false })
    await env.DB.prepare('UPDATE tournaments SET created_by = ? WHERE id = ?').bind(someone, other).run()
    const before = await env.DB.prepare('SELECT venue, registration_status FROM tournaments WHERE id = ?').bind(other).first()

    expect(await runs(observer, other)).toEqual({ save: 403, open: 403, manage: 200 })
    expect(await canManageTournament(env.DB, await memberRow(observer), other)).toBe(false)
    expect(await env.DB.prepare('SELECT venue, registration_status FROM tournaments WHERE id = ?').bind(other).first()).toEqual(before)
  })

  it('names no director, on their own event or another, as a standing director names none', async () => {
    const observer = await seedMember({ role: 'lca_observer' })
    const event = await createdId(observer)
    const other = await seedTournament({ isVisible: false, createdBy: await seedMember({ role: 'tournament_director' }) })
    const helper = await seedMember()
    for (const id of [event, other]) {
      const res = await invoke(assignDirector, { method: 'POST', as: observer, params: { id }, body: { memberId: helper } })
      expect(res.status, id).toBe(403)
    }
    expect(await directorIds(event)).toEqual([observer])
    expect(await directorIds(other)).toEqual([])
  })

  it('loses the setup and entries once removed as director; the creator\'s delete of an empty draft stays', async () => {
    const observer = await seedMember({ role: 'lca_observer' })
    const event = await createdId(observer)
    const removed = await invoke(removeDirector, { method: 'DELETE', as: await seedAdmin(), params: { id: event }, body: { memberId: observer } })
    expect(removed.status).toBe(200)
    expect(await directorIds(event)).toEqual([])
    expect(await runs(observer, event)).toEqual({ save: 403, open: 403, manage: 200 })
    // The creator's right on a hidden draft with no entries, the same for a tournament_director, is not a director's.
    expect((await deleteAs(observer, event)).status).toBe(200)
    expect(await eventExists(event)).toBe(false)
  })
})

describe('what the standing director\'s grant brings an Observer beyond their own creates (decision 18)', () => {
  /** A club rep's club event at $0, with an Observer an LCA admin has named its director. */
  async function clubEventDirectedByObserver(): Promise<{ observer: string; event: string }> {
    const club = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId: club })
    const event = await seedTournament({ name: 'Sample Club Quads', clubId: club, createdBy: rep, isVisible: false, sections: [{ name: 'Open', entryFee: 0 }] })
    const observer = await seedMember({ role: 'lca_observer' })
    const named = await invoke(assignDirector, { method: 'POST', as: await seedAdmin(), params: { id: event }, body: { memberId: observer } })
    expect(named.status).toBe(201)
    return { observer, event }
  }

  it('an Observer named director of a club rep\'s club event raises its fee from $0 to $30 with the creation switch on', async () => {
    const { observer, event } = await clubEventDirectedByObserver()
    expect(await raiseToThirty(observer, event)).toEqual({ status: 200, fee: 30 })
  })

  it('the same raise with the creation switch off goes through as well: while it is off, every director the manage check admits may set a fee, as today', async () => {
    flags.rolesOn = false
    const { observer, event } = await clubEventDirectedByObserver()
    expect(await raiseToThirty(observer, event)).toEqual({ status: 200, fee: 30 })
  })

  it('an LCA officer named director of the same event is refused the raise with the switch on, as the officer holds no grant', async () => {
    const { event } = await clubEventDirectedByObserver()
    const officer = await seedMember({ role: 'lca_officer' })
    await seedTournamentDirector(event, officer)
    expect(await raiseToThirty(officer, event)).toEqual({ status: 403, error: FEES_NEED_PAYOUT_ACCOUNT, fee: 0 })
  })

  it('the President seat\'s end for an Observer: they still delete their own hidden, entry-free, LCA-run draft and still raise a fee on an event they direct', async () => {
    const observer = await seedMember({ role: 'lca_observer' })
    await seedPresident(observer)
    expect(await creatorGrant(env.DB, await createdId(observer), true)).toBe('president')
    const directed = await createdId(observer)
    const draft = await createdId(observer)
    await env.DB.prepare("UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ? AND ended_at IS NULL").bind(observer).run()
    expect(await creatorGrant(env.DB, draft, true)).toBe('standing_director')

    expect(await raiseToThirty(observer, directed)).toEqual({ status: 200, fee: 30 })
    expect((await deleteAs(observer, draft)).status).toBe(200)
    expect(await eventExists(draft)).toBe(false)
  })
})
