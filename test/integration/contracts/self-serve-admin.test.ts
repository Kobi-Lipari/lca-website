// test/integration/contracts/self-serve-admin.test.ts
// The self-serve admin endpoints keep their contracts (domain/contracts/selfServe.ts), through the real handlers:
// external tournaments added by hand, the merged groups of external events with the "not the same" answer, and
// inviting a member. The sign-in service's two admin calls are answered here and the mail goes to the harness's catch
// point, so no outside service is called. Every name and address is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema, fieldErrorsBodySchema } from '../../../domain/contracts'
import { onRequestGet as mergesGet, onRequestPost as mergesPost, onRequestDelete as mergesDelete } from '../../../functions/api/admin/event-merges'
import { onRequestGet as eventsGet, onRequestPost as eventsPost } from '../../../functions/api/admin/manual-events'
import { onRequestDelete as eventDelete, onRequestPut as eventPut } from '../../../functions/api/admin/manual-events/[id]'
import { onRequestPost as invitePost } from '../../../functions/api/admin/members/invite'
import { seedAdmin, seedClub, seedMember } from '../factories'
import { emailOutbox, expectContract, invoke, resetHarness } from '../harness'

const list = { GET: contracts['admin/manual-events'].GET, POST: contracts['admin/manual-events'].POST }
const one = { PUT: contracts['admin/manual-events/[id]'].PUT, DELETE: contracts['admin/manual-events/[id]'].DELETE }
const merges = { GET: contracts['admin/event-merges'].GET, POST: contracts['admin/event-merges'].POST, DELETE: contracts['admin/event-merges'].DELETE }
const invite = { POST: contracts['admin/members/invite'].POST }

const good = {
  name: 'Bayou Spring Open 2027', start_date: '2027-03-06', end_date: '2027-03-07', organizer: 'Made Up Chess Club',
  city: 'Lafayette', state: 'LA', venue: 'Made Up Hall', rating_system: 'US Chess regular', eligibility: 'Open', contact: 'td@example.org',
  link: 'https://example.org/bayou',
}

let underneath: typeof fetch
let created: string[] = []
beforeEach(() => {
  resetHarness()
  created = []
  underneath = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)
    if (url.origin === 'https://test-supabase.local' && request.method === 'POST') {
      const body = (await request.json()) as { email: string }
      if (url.pathname === '/auth/v1/admin/users') {
        created.push(body.email)
        return Response.json({ id: crypto.randomUUID(), aud: 'authenticated', email: body.email, user_metadata: {}, app_metadata: {} })
      }
      if (url.pathname === '/auth/v1/admin/generate_link') {
        return Response.json({ action_link: 'https://test-supabase.local/auth/v1/verify?token=made-up', email_otp: '1', hashed_token: 'h', verification_type: 'magiclink', redirect_to: '' })
      }
    }
    return underneath(input, init)
  }) as typeof fetch
})
afterEach(() => { globalThis.fetch = underneath })

describe('manual events', () => {
  it('add, list, change and remove, each keeping its contract and leaving an audit line', async () => {
    const admin = await seedAdmin()
    const add = await invoke(eventsPost, { method: 'POST', as: admin, body: good })
    expect(add.status).toBe(201)
    const { event } = await expectContract(add, list.POST.response) as { event: { id: string } }
    expect(event.id.startsWith('manual-')).toBe(true)

    const read = await invoke(eventsGet, { as: admin })
    const answer = await expectContract(read, list.GET.response) as { events: { id: string }[]; scope: unknown }
    expect(answer.events.map((e) => e.id)).toContain(event.id)
    expect(answer.scope).toEqual({ kind: 'all' })

    const put = await invoke(eventPut, { method: 'PUT', as: admin, params: { id: event.id }, body: { ...good, city: 'Baton Rouge' } })
    expect(put.status).toBe(200)
    await expectContract(put, one.PUT.response)
    const row = await env.DB.prepare('SELECT city FROM manual_events WHERE id = ?').bind(event.id).first<{ city: string }>()
    expect(row?.city).toBe('Baton Rouge')

    const del = await invoke(eventDelete, { method: 'DELETE', as: admin, params: { id: event.id } })
    expect(del.status).toBe(200)
    await expectContract(del, one.DELETE.response)
    const audits = await env.DB.prepare("SELECT action FROM admin_audit_log WHERE actor_id = ? AND action LIKE 'manual_event_%' ORDER BY rowid").bind(admin).all<{ action: string }>()
    expect(audits.results.map((r) => r.action)).toEqual(['manual_event_add', 'manual_event_edit', 'manual_event_remove'])
  })

  it('answers a bad form with the words for each field, and a missing event with 404', async () => {
    const admin = await seedAdmin()
    const bad = await invoke(eventsPost, { method: 'POST', as: admin, body: { ...good, name: '', link: 'javascript:alert(1)', state: 'Louisiana' } })
    expect(bad.status).toBe(400)
    const body = fieldErrorsBodySchema.parse(await bad.json())
    expect(Object.keys(body.errors).sort()).toEqual(['link', 'name', 'state'])
    const missing = await invoke(eventPut, { method: 'PUT', as: admin, params: { id: 'manual-none' }, body: good })
    expect(missing.status).toBe(404)
    expect(errorBodySchema.safeParse(await missing.json()).success).toBe(true)
  })

  it('lets a club rep add in their state only, change only their own, and keeps everyone else out', async () => {
    const club = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId: club })
    const other = await seedMember({ role: 'club_rep', clubId: club })
    const plain = await seedMember()
    const outOfState = await invoke(eventsPost, { method: 'POST', as: rep, body: { ...good, state: 'TX' } })
    expect(outOfState.status).toBe(400)
    expect(fieldErrorsBodySchema.parse(await outOfState.json()).errors.state).toContain('LA')
    const ok = await invoke(eventsPost, { method: 'POST', as: rep, body: good })
    expect(ok.status).toBe(201)
    const { event } = (await ok.json()) as { event: { id: string } }
    expect((await invoke(eventPut, { method: 'PUT', as: other, params: { id: event.id }, body: good })).status).toBe(403)
    expect((await invoke(eventDelete, { method: 'DELETE', as: other, params: { id: event.id } })).status).toBe(403)
    expect((await invoke(eventsPost, { method: 'POST', as: plain, body: good })).status).toBe(403)
    expect((await invoke(eventsGet, { as: plain })).status).toBe(403)
    const mine = await invoke(eventsGet, { as: rep })
    expect(((await mine.json()) as { events: unknown[] }).events).toHaveLength(1)
    expect((await invoke(eventsGet, { as: other }).then((r) => r.json()) as { events: unknown[] }).events).toHaveLength(0)
  })
})

describe('merged groups', () => {
  it('lists a merge of a feed row and a manual row, and splits and restores it', async () => {
    const admin = await seedAdmin()
    await env.DB.prepare(`INSERT INTO clearinghouse (id, name, start_date, state, city, is_lca) VALUES ('ch-merge-1', 'Merge Test Open 2027', '2027-05-01', 'LA', 'Houma', 0)`).run()
    const add = await invoke(eventsPost, { method: 'POST', as: admin, body: { ...good, name: 'Annual Merge Test Open', start_date: '2027-05-10', end_date: null } })
    const manualId = ((await add.json()) as { event: { id: string } }).event.id

    const read = await invoke(mergesGet, { as: admin })
    const answer = await expectContract(read, merges.GET.response) as { groups: { kept: { id: string; origin: string }; merged: { id: string }[] }[] }
    const group = answer.groups.find((g) => g.kept.id === 'ch-merge-1')
    expect(group?.kept.origin).toBe('feed')
    expect(group?.merged.map((m) => m.id)).toEqual([manualId])

    const split = await invoke(mergesPost, { method: 'POST', as: admin, body: { a: manualId, b: 'ch-merge-1' } })
    expect(split.status).toBe(201)
    await expectContract(split, merges.POST.response)
    const after = await expectContract(await invoke(mergesGet, { as: admin }), merges.GET.response) as { groups: { kept: { id: string } }[] }
    expect(after.groups.find((g) => g.kept.id === 'ch-merge-1')).toBeUndefined()

    const undo = await invoke(mergesDelete, { method: 'DELETE', as: admin, path: `/api/admin/event-merges?a=ch-merge-1&b=${manualId}` })
    expect(undo.status).toBe(200)
    await expectContract(undo, merges.DELETE.response)
    const back = await expectContract(await invoke(mergesGet, { as: admin }), merges.GET.response) as { groups: { kept: { id: string } }[] }
    expect(back.groups.find((g) => g.kept.id === 'ch-merge-1')).toBeDefined()
  })

  it('is for admins only', async () => {
    const member = await seedMember()
    const res = await invoke(mergesGet, { as: member })
    expect(res.status).toBe(403)
    expect((await invoke(mergesPost, { method: 'POST', as: member, body: { a: 'x', b: 'y' } })).status).toBe(403)
  })
})

describe('POST /api/admin/members/invite', () => {
  it('makes the member, sends one email with a one-time link and no password, and logs it with no address', async () => {
    const admin = await seedAdmin()
    const address = `invitee-${crypto.randomUUID().slice(0, 8)}@example.org`
    const res = await invoke(invitePost, { method: 'POST', as: admin, body: { fullName: 'Pat Example', email: address, uscfId: '12345678', role: 'member' } })
    expect(res.status).toBe(201)
    const answer = await expectContract(res, invite.POST.response) as { emailSent: boolean; member: { id: string } }
    expect(answer.emailSent).toBe(true)
    expect(created).toEqual([address])
    const sent = emailOutbox.filter((m) => m.to === address)
    expect(sent).toHaveLength(1)
    expect(sent[0].html).toContain('https://test-supabase.local/auth/v1/verify?token=made-up')
    expect(`${sent[0].html} ${sent[0].text}`.toLowerCase()).not.toContain('password:')
    const member = await env.DB.prepare('SELECT full_name, uscf_id, role FROM members WHERE id = ?').bind(answer.member.id).first()
    expect(member).toMatchObject({ full_name: 'Pat Example', uscf_id: '12345678', role: 'member' })
    const audit = await env.DB.prepare("SELECT detail, target_label FROM admin_audit_log WHERE action = 'member_invite' AND actor_id = ?").bind(admin).first<{ detail: string; target_label: string }>()
    expect(audit?.detail).not.toContain(address)
    expect(audit?.target_label).not.toContain('@')
  })

  it('gives a club rep their club, refuses a duplicate, a bad form and everyone but an admin', async () => {
    const admin = await seedAdmin()
    const club = await seedClub()
    const address = `rep-${crypto.randomUUID().slice(0, 8)}@example.org`
    const made = await invoke(invitePost, { method: 'POST', as: admin, body: { fullName: 'Rae Rep', email: address, role: 'club_rep', clubId: club } })
    expect(made.status).toBe(201)
    const row = await env.DB.prepare('SELECT role, club_id FROM members WHERE lower(email) = ?').bind(address).first()
    expect(row).toMatchObject({ role: 'club_rep', club_id: club })

    const again = await invoke(invitePost, { method: 'POST', as: admin, body: { fullName: 'Rae Rep', email: address } })
    expect(again.status).toBe(409)
    expect(errorBodySchema.safeParse(await again.json()).success).toBe(true)

    const bad = await invoke(invitePost, { method: 'POST', as: admin, body: { fullName: '', email: 'nope', uscfId: '12', role: 'lca_admin' } })
    expect(bad.status).toBe(400)
    expect(Object.keys(fieldErrorsBodySchema.parse(await bad.json()).errors).sort()).toEqual(['email', 'fullName', 'role', 'uscfId'])
    const noClub = await invoke(invitePost, { method: 'POST', as: admin, body: { fullName: 'X Y', email: 'x@example.org', role: 'club_rep', clubId: 'no-such-club' } })
    expect(noClub.status).toBe(400)

    const member = await seedMember()
    expect((await invoke(invitePost, { method: 'POST', as: member, body: { fullName: 'A B', email: 'ab@example.org' } })).status).toBe(403)
    const rep = await seedMember({ role: 'club_rep', clubId: club })
    expect((await invoke(invitePost, { method: 'POST', as: rep, body: { fullName: 'A B', email: 'ab2@example.org' } })).status).toBe(403)
  })
})
