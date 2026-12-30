// test/integration/seat-rights.test.ts
//
// What a board seat opens for a plain member account: the right starts and ends with the term, and none of these
// rights asks for the second sign-in step, which is asked of LCA admins.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedClub, seedMember, seedSeat, seedTournament } from './factories'
import { onRequestGet as directorsGet } from '../../functions/api/admin/tournaments/[id]/directors'

import { onRequestPost as docPost } from '../../functions/api/governance/documents'
import { onRequestPut as docPut, onRequestDelete as docDelete } from '../../functions/api/governance/documents/[id]'
import { onRequestGet as inboxList } from '../../functions/api/board/tickets'
import {
  onRequestDelete as ticketDelete, onRequestGet as ticketGet, onRequestPatch as ticketPatch, onRequestPost as ticketPost,
} from '../../functions/api/board/tickets/[id]'
import { onRequestGet as membersGet } from '../../functions/api/admin/members'
import { onRequestGet as exportGet } from '../../functions/api/admin/members/export'
import { onRequestGet as settingsGet, onRequestPatch as settingsPatch } from '../../functions/api/admin/site-settings'
import { onRequestGet as publicSettings } from '../../functions/api/site-settings'
import { onRequestGet as adminSupport } from '../../functions/api/admin/support'
import { onRequestGet as manageGet } from '../../functions/api/admin/tournaments/[id]/manage'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettings'
import { seatStepRefusal } from '../../functions/utils/auth'
import { onRequestPatch as supportPatch, onRequestPost as supportPost } from '../../functions/api/admin/support/[id]'
import { onRequestGet as announceGet, onRequestPost as announcePost } from '../../functions/api/admin/tournaments/[id]/announce'
import { onRequestGet as ratingReport } from '../../functions/api/admin/tournaments/[id]/rating-report'
import { onRequestPatch as rolePatch } from '../../functions/api/admin/members/[id]/role'
import { onRequestGet as moneyGet } from '../../functions/api/admin/money'
import { onRequestPatch as clubPatch } from '../../functions/api/admin/clubs/[id]'
import { onRequestPost as regionPost } from '../../functions/api/workspace/region'

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare(`DELETE FROM site_settings WHERE key = 'setting.seatSecondStep'`).run()
  clearSiteSettingsCache()
})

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

  it('asks a seat holder for no second step, and ends with the term', async () => {
    const who = await holder('secretary-treasurer')
    expect((await addDocument(who, 'aal1')).status).toBe(201)
    await endTerm(who)
    expect((await addDocument(who)).status).toBe(403)
  })

  it.each(['vice-president', 'scholastic-director', 'webmaster', 'media-manager', 'uscf-delegate'])('the %s seat does not edit them', async (slug) => {
    expect((await addDocument(await holder(slug))).status).toBe(403)
  })
})

/** A message filed with the seat, or with no seat (the general inbox). */
async function ticket(slug: string | null): Promise<string> {
  const id = `ticket-${crypto.randomUUID().slice(0, 8)}`
  const seatId = slug ? (await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>())!.id : null
  await env.DB.prepare(`INSERT INTO support_tickets (id, name, email, subject, seat_id) VALUES (?, 'Writer', 'writer@sample.test.lca', 'Question', ?)`).bind(id, seatId).run()
  return id
}

const inbox = async (as: string, aal?: 'aal1') => {
  const res = await invoke(inboxList as never, { as, aal })
  return { status: res.status, body: await res.json<{ tickets: Array<{ id: string; can_reply: boolean; can_delete: boolean }> }>() }
}
const openOne = (as: string, id: string, aal?: 'aal1') => invoke(ticketGet as never, { as, aal, params: { id } })
const reply = (as: string, id: string) => invoke(ticketPost as never, { method: 'POST', as, params: { id }, body: { body: 'Thank you.' } })
const resolve = (as: string, id: string) => invoke(ticketPatch as never, { method: 'PATCH', as, params: { id }, body: { status: 'resolved' } })
const remove = (as: string, id: string) => invoke(ticketDelete as never, { method: 'DELETE', as, params: { id } })

describe('the board inbox by seat', () => {
  beforeEach(async () => { await env.DB.batch([env.DB.prepare('DELETE FROM support_messages'), env.DB.prepare('DELETE FROM support_tickets')]) })

  it('the President reads and answers every seat and the general inbox, and deletes only their own', async () => {
    const vice = await holder('vice-president')
    const president = await holder('president')
    const theirs = await ticket('vice-president')
    const general = await ticket(null)
    const own = await ticket('president')

    const listed = await inbox(president)
    expect(listed.body.tickets.map((t) => t.id).sort()).toEqual([theirs, general, own].sort())
    expect(listed.body.tickets.find((t) => t.id === theirs)).toMatchObject({ can_reply: true, can_delete: false })
    for (const id of [theirs, general]) {
      expect((await reply(president, id)).status).toBe(201)
      expect((await resolve(president, id)).status).toBe(200)
      expect((await remove(president, id)).status).toBe(403)
    }
    expect((await remove(president, own)).status).toBe(200)
    expect((await openOne(vice, theirs)).status).toBe(200)
  })

  it('the Secretary - Treasurer has their own seat and the general inbox, and no other seat', async () => {
    await holder('vice-president')
    const officer = await holder('secretary-treasurer')
    const theirs = await ticket('vice-president')
    const general = await ticket(null)
    expect((await inbox(officer)).body.tickets.map((t) => t.id)).toEqual([general])
    expect((await reply(officer, general)).status).toBe(201)
    expect((await remove(officer, general)).status).toBe(403)
    expect((await openOne(officer, theirs)).status).toBe(403)
  })

  it('asks the President for no second step', async () => {
    await holder('vice-president')
    const president = await holder('president')
    const theirs = await ticket('vice-president')
    const general = await ticket(null)
    expect((await inbox(president, 'aal1')).body.tickets.map((t) => t.id).sort()).toEqual([theirs, general].sort())
    expect((await openOne(president, theirs, 'aal1')).status).toBe(200)
  })

  it.each(['vice-president', 'scholastic-director', 'webmaster', 'uscf-delegate'])('the %s seat has its own inbox alone', async (slug) => {
    const who = await holder(slug)
    const own = await ticket(slug)
    const general = await ticket(null)
    const listed = await inbox(who, 'aal1')
    expect(listed.body.tickets.map((t) => t.id)).toEqual([own])
    expect((await openOne(who, general)).status).toBe(403)
  })
})

describe('a regional representative names a director', () => {
  async function regionRep(): Promise<{ rep: string; clubId: string }> {
    const rep = await seedMember()
    const seatId = await seedSeat({ slug: `region-${crypto.randomUUID().slice(0, 8)}` }, [rep])
    await env.DB.prepare(`UPDATE board_members SET category = 'regional_rep' WHERE id = ?`).bind(seatId).run()
    await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(seatId, 'Acadiana Test').run()
    const clubId = await seedClub()
    await env.DB.prepare(`UPDATE clubs SET region = 'Acadiana Test' WHERE id = ?`).bind(clubId).run()
    return { rep, clubId }
  }
  const find = (as: string, event: string, text: string) => invoke(directorsGet as never, { path: `/api/admin/tournaments/${event}/directors?find=${text}`, as, params: { id: event } })

  it('finds a person by name alone on an event they drafted, and on no other', async () => {
    const { rep, clubId } = await regionRep()
    await seedMember({ fullName: 'Quillon Example', email: 'quillon@sample.test.lca' })
    const drafted = await seedTournament({ clubId })
    await env.DB.prepare('UPDATE tournaments SET created_by = ? WHERE id = ?').bind(rep, drafted).run()
    const answer = await find(rep, drafted, 'quillon')
    expect(answer.status).toBe(200)
    expect(await answer.json()).toEqual({ members: [{ id: expect.any(String), full_name: 'Quillon Example' }] })

    // Two of one name are told apart by US Chess ID alone, and one without an ID shows nothing.
    const one = await seedMember({ fullName: 'Twinned Sample', email: 'first@sample.test.lca', uscfId: '11112222' })
    const two = await seedMember({ fullName: 'Twinned Sample', email: 'second@sample.test.lca' })
    await env.DB.prepare('UPDATE members SET uscf_id = NULL WHERE id = ?').bind(two).run()
    const twins = await (await find(rep, drafted, 'twinned')).response.text()
    expect(twins).not.toMatch(/@|first|second/)
    expect((JSON.parse(twins) as { members: unknown[] }).members).toEqual(expect.arrayContaining([
      { id: one, full_name: 'Twinned Sample', uscf_id: '11112222' }, { id: two, full_name: 'Twinned Sample' },
    ]))

    const other = await seedTournament({ clubId })
    expect((await find(rep, other, 'quillon')).status).toBe(403)
    expect((await find(await seedMember(), drafted, 'quillon')).status).toBe(403)
  })
})

describe('the member list by seat', () => {
  const list = (as: string, aal?: 'aal1') => invoke(membersGet as never, { as, aal })
  const download = (as: string, aal?: 'aal1') => invoke(exportGet as never, { path: '/api/admin/members/export?type=full&children=1', as, aal })

  it('the Secretary - Treasurer lists and downloads, on a password, while the term lasts', async () => {
    const who = await holder('secretary-treasurer')
    const listed = await list(who, 'aal1')
    expect(listed.status).toBe(200)
    const { members } = await listed.json<{ members: Array<Record<string, unknown>> }>()
    expect(members[0]).toHaveProperty('email')
    expect(members[0]).not.toHaveProperty('role')
    expect((await download(who, 'aal1')).status).toBe(200)
    await endTerm(who)
    expect((await list(who)).status).toBe(403)
    expect((await download(who)).status).toBe(403)
  })

  it.each(['president', 'vice-president', 'scholastic-director', 'webmaster', 'media-manager', 'uscf-delegate'])('the %s seat does neither', async (slug) => {
    const who = await holder(slug)
    expect((await list(who)).status).toBe(403)
    expect((await download(who)).status).toBe(403)
  })

  it.each(['lca_observer', 'lca_officer'])('a %s downloads nothing', async (role) => {
    expect((await download(await seedMember({ role }))).status).toBe(403)
  })
})

describe('the authenticator switch', () => {
  beforeEach(async () => { await env.DB.batch([env.DB.prepare('DELETE FROM support_messages'), env.DB.prepare('DELETE FROM support_tickets')]) })

  const turn = async (value: 'on' | 'off', as?: string, aal?: 'aal1') => invoke(settingsPatch as never, { method: 'PATCH', as: as ?? await seedAdmin(), aal, body: { name: 'seatSecondStep', value } })
  const published = async () => (await (await invoke(publicSettings as never, {})).json<{ seatSecondStep?: boolean }>()).seatSecondStep
  const list = (as: string, aal?: 'aal1') => invoke(membersGet as never, { as, aal })
  const download = (as: string, aal?: 'aal1') => invoke(exportGet as never, { path: '/api/admin/members/export?type=emails', as, aal })

  it('starts off, is an LCA admin\'s alone to change, and each change is logged', async () => {
    const admin = await seedAdmin()
    const page = await (await invoke(settingsGet as never, { as: admin })).json<{ settings: Array<{ name: string; value: string }> }>()
    expect(page.settings.find((x) => x.name === 'seatSecondStep')?.value).toBe('off')
    expect(await published()).toBeUndefined()
    for (const slug of ['president', 'secretary-treasurer']) expect((await turn('on', await holder(slug))).status).toBe(403)
    expect((await turn('on', await seedMember({ role: 'lca_observer' }))).status).toBe(403)
    expect((await turn('on', admin, 'aal1')).status).toBe(403)

    expect((await turn('on', admin)).status).toBe(200)
    expect(await published()).toBe(true)
    expect((await turn('off', admin)).status).toBe(200)
    const { results } = await env.DB.prepare(`SELECT detail FROM admin_audit_log WHERE action = 'site_setting_set' AND actor_id = ? ORDER BY rowid`).bind(admin).all<{ detail: string }>()
    expect((results ?? []).map((r) => JSON.parse(r.detail))).toMatchObject([{ setting: 'seatSecondStep', from: 'Off', to: 'On' }, { from: 'On', to: 'Off' }])
  })

  it('on: the President keeps their own inbox on a password and needs the code for the rest', async () => {
    await holder('vice-president')
    const president = await holder('president')
    const own = await ticket('president')
    const theirs = await ticket('vice-president')
    const general = await ticket(null)
    await turn('on')
    expect((await inbox(president, 'aal1')).body.tickets.map((t) => t.id)).toEqual([own])
    for (const id of [theirs, general]) expect((await openOne(president, id, 'aal1')).status).toBe(403)
    expect((await inbox(president)).body.tickets).toHaveLength(3)
    const refused = await addDocument(president, 'aal1')
    expect(await refused.json()).toMatchObject({ mfaRequired: true })
    expect((await addDocument(president)).status).toBe(201)
  })

  it('on: the Secretary - Treasurer needs the code for the member list, its download, documents and the general inbox', async () => {
    const officer = await holder('secretary-treasurer')
    const general = await ticket(null)
    await turn('on')
    for (const call of [list, download, addDocument]) expect((await call(officer, 'aal1')).status).toBe(403)
    // Their own seat's inbox stays open; the general inbox waits for the code.
    expect((await inbox(officer, 'aal1')).body.tickets).toEqual([])
    expect((await openOne(officer, general, 'aal1')).status).toBe(403)
    for (const call of [list, download]) expect((await call(officer)).status).toBe(200)
    await turn('off')
    for (const call of [list, download, inbox]) expect((await call(officer, 'aal1')).status).toBe(200)
  })

  it.each(['lca_observer', 'lca_officer'])('a %s needs the code while it is on, and not while it is off', async (role) => {
    const who = await seedMember({ role })
    const draft = await seedTournament({ clubId: await seedClub(), isVisible: false })
    const reads = async (aal?: 'aal1') => [
      (await invoke(adminSupport as never, { as: who, aal })).status,
      (await list(who, aal)).status,
      (await invoke(manageGet as never, { as: who, aal, params: { id: draft } })).status,
      (await invoke(inboxList as never, { as: who, aal })).status,
    ]
    expect(await reads('aal1')).toEqual([200, 200, 200, 200])
    await turn('on')
    expect(await reads('aal1')).toEqual([403, 403, 403, 403])
    expect(await reads()).toEqual([200, 200, 200, 200])
  })

  it('leaves a seat that opens nothing private alone, and the shared check answers null when off', async () => {
    const vice = await holder('vice-president')
    await ticket('vice-president')
    const password = new Request('https://site.test/', { headers: { Authorization: 'Bearer a.e30.c' } })
    expect(await seatStepRefusal(password, env as never)).toBeNull()
    await turn('on')
    expect((await seatStepRefusal(password, env as never))?.status).toBe(403)
    expect((await inbox(vice, 'aal1')).status).toBe(200)
  })
})

describe.each(['lca_observer', 'lca_officer'])('a %s reads and changes nothing', (role) => {
  it('answers and resolves no message, emails no entrants and downloads nothing', async () => {
    await holder('vice-president')
    const who = await seedMember({ role })
    const id = await ticket('vice-president')
    const event = await seedTournament()
    expect((await openOne(who, id)).status).toBe(200)
    for (const call of [reply, resolve, remove]) expect((await call(who, id)).status).toBe(403)
    const params = { id }
    expect((await invoke(supportPost as never, { method: 'POST', as: who, params, body: { body: 'No.' } })).status).toBe(403)
    expect((await invoke(supportPatch as never, { method: 'PATCH', as: who, params, body: { status: 'resolved' } })).status).toBe(403)
    const eventCall = { as: who, params: { id: event } }
    expect((await invoke(announcePost as never, { method: 'POST', ...eventCall, body: { subject: 'S', body: 'B' } })).status).toBe(403)
    expect((await invoke(announceGet as never, eventCall)).status).toBe(403)
    expect((await invoke(ratingReport as never, eventCall)).status).toBe(403)
  })

  it('keeps the rights of an event they direct', async () => {
    const who = await seedMember({ role })
    const event = await seedTournament()
    await env.DB.prepare('INSERT INTO tournament_directors (tournament_id, member_id) VALUES (?, ?)').bind(event, who).run()
    expect((await invoke(announceGet as never, { as: who, params: { id: event } })).status).toBe(200)
  })
})

describe('LCA Officer is retired', () => {
  it('is given to nobody new', async () => {
    const admin = await seedAdmin()
    const target = await seedMember()
    const res = await invoke(rolePatch as never, { method: 'PATCH', as: admin, params: { id: target }, body: { role: 'lca_officer' } })
    expect(res.status).toBe(400)
  })
})

describe('the Money page and the authenticator switch', () => {
  const money = (as: string, query = '', aal?: 'aal1') => invoke(moneyGet as never, { as, aal, path: `/api/admin/money?${query}` })
  const turn = async (value: 'on' | 'off') => invoke(settingsPatch as never, { method: 'PATCH', as: await seedAdmin(), body: { name: 'seatSecondStep', value } })

  it.each(['president', 'secretary-treasurer'])('asks the holder of the %s seat for the code only while the switch is on, the download among it', async (slug) => {
    const officer = await holder(slug)
    for (const query of ['', 'format=csv']) expect((await money(officer, query, 'aal1')).status).toBe(200)
    await turn('on')
    for (const query of ['', 'format=csv']) {
      const refused = await money(officer, query, 'aal1')
      expect(refused.status).toBe(403)
      expect(await refused.response.json()).toMatchObject({ mfaRequired: true })
      expect((await money(officer, query)).status).toBe(200)
    }
    await turn('off')
    expect((await money(officer, '', 'aal1')).status).toBe(200)
  })
})

describe('a regional representative adds a club', () => {
  const add = (as: string, region: string, name: string) => invoke(regionPost as never, { method: 'POST', as, aal: 'aal1', body: { name, city: `${name} Town`, region, addAnyway: true } })

  it.each(['member', 'lca_observer'])('by the seat, whatever the account (%s), switch on or off', async (role) => {
    const rep = await seedMember({ role })
    const seatId = await seedSeat({ slug: `region-${crypto.randomUUID().slice(0, 8)}` }, [rep])
    await env.DB.prepare(`UPDATE board_members SET category = 'regional_rep' WHERE id = ?`).bind(seatId).run()
    await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(seatId, 'Lafayette / South Central').run()
    expect((await add(rep, 'Lafayette / South Central', `Sample One ${role}`)).status).toBe(201)
    await invoke(settingsPatch as never, { method: 'PATCH', as: await seedAdmin(), body: { name: 'seatSecondStep', value: 'on' } })
    expect((await add(rep, 'Lafayette / South Central', `Sample Two ${role}`)).status).toBe(201)
  })
})

describe('a regional representative corrects a club\'s name', () => {
  const rename = (as: string, id: string, name: string) => invoke(clubPatch as never, { method: 'PATCH', as, aal: 'aal1', params: { id }, body: { name } })
  const club = async (id: string) => (await env.DB.prepare('SELECT name, slug FROM clubs WHERE id = ?').bind(id).first<{ name: string; slug: string | null }>())!

  it('in a region their own seat covers, keeping the page address and recording it, and nowhere else', async () => {
    const rep = await seedMember()
    const seatId = await seedSeat({ slug: 'sample-rep' }, [rep])
    await env.DB.prepare("UPDATE board_members SET category = 'regional_rep' WHERE id = ?").bind(seatId).run()
    await env.DB.prepare("INSERT INTO seat_regions (seat_id, region) VALUES (?, 'Sample North')").bind(seatId).run()
    const inside = await seedClub({ name: 'Sample Chess Clbu' })
    const outside = await seedClub({ name: 'Other Sample Club' })
    await env.DB.prepare("UPDATE clubs SET region = 'Sample North' WHERE id = ?").bind(inside).run()
    await env.DB.prepare("UPDATE clubs SET region = 'Sample South' WHERE id = ?").bind(outside).run()
    const before = await club(inside)

    expect((await rename(rep, inside, '  Sample Chess Club ')).status).toBe(200)
    expect(await club(inside)).toEqual({ name: 'Sample Chess Club', slug: before.slug })
    const row = await env.DB.prepare("SELECT detail FROM admin_audit_log WHERE action = 'club_edit' AND actor_id = ?").bind(rep).first<{ detail: string }>()
    expect(JSON.parse(row!.detail)).toMatchObject({ club_id: inside, fields: ['name'], name_before: 'Sample Chess Clbu' })

    expect((await rename(rep, inside, 'x'.repeat(101))).status).toBe(400)
    expect((await rename(rep, inside, '   ')).status).toBe(400)
    expect([401, 403]).toContain((await rename(rep, outside, 'Renamed')).status)
    expect([401, 403]).toContain((await rename(await seedMember(), inside, 'Renamed')).status)
    const clubRep = await seedMember({ role: 'club_rep', clubId: inside })
    expect((await rename(clubRep, inside, 'Renamed')).status).toBe(403)
    expect((await club(inside)).name).toBe('Sample Chess Club')
    expect((await club(outside)).name).toBe('Other Sample Club')
  })
})
