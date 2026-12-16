// test/integration/contracts/self-serve-admin.test.ts
// The self-serve admin endpoints keep their contracts (domain/contracts/selfServe.ts), through the real handlers:
// external tournaments added by hand, the merged groups of external events with the "not the same" answer, and
// inviting a member. The sign-in service's two admin calls are answered here and the mail goes to the harness's catch
// point, so no outside service is called. Every name and address is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorsBodySchema } from '../../../domain/contracts'
import { onRequestGet as mergesGet, onRequestPost as mergesPost, onRequestDelete as mergesDelete } from '../../../functions/api/admin/event-merges'
import { onRequestGet as eventsGet, onRequestPost as eventsPost } from '../../../functions/api/admin/manual-events'
import { onRequestDelete as eventDelete, onRequestPut as eventPut } from '../../../functions/api/admin/manual-events/[id]'
import { onRequestPost as invitePost } from '../../../functions/api/admin/members/invite'
import { onRequestPost as resendPost } from '../../../functions/api/admin/members/invite/resend'
import { onRequestPost as approvePost } from '../../../functions/api/admin/manual-events/[id]/approve'
import { MANUAL_EVENT_CAP } from '../../../functions/api/admin/manual-events'
import { seedAdmin, seedClub, seedMember } from '../factories'
import { emailOutbox, expectContract, invoke, resetHarness } from '../harness'

// These cases pin the answer's own rules (who is shown what, and the rep's own events) as they run with Site settings
// unset, which the build switch leaves for every setting; Site settings has its own cases in site-settings*.test.ts.
vi.mock('../../../functions/utils/siteSettingsSwitch', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../functions/utils/siteSettingsSwitch')>()), SITE_SETTINGS_ON: false }))


const KEYED = { SIGNING_SECRET: 'example-made-up-signing-key-for-self-serve-admin' }
const list = { GET: contracts['admin/manual-events'].GET, POST: contracts['admin/manual-events'].POST }
const one = { PUT: contracts['admin/manual-events/[id]'].PUT, DELETE: contracts['admin/manual-events/[id]'].DELETE }
const merges = { GET: contracts['admin/event-merges'].GET, POST: contracts['admin/event-merges'].POST, DELETE: contracts['admin/event-merges'].DELETE }
const invite = { POST: contracts['admin/members/invite'].POST }
const approve = { POST: contracts['admin/manual-events/[id]/approve'].POST }
const resend = { POST: contracts['admin/members/invite/resend'].POST }

const good = {
  name: 'Bayou Spring Open 2027', start_date: '2027-03-06', end_date: '2027-03-07', organizer: 'Made Up Chess Club',
  city: 'Lafayette', state: 'LA', venue: 'Made Up Hall', rating_system: 'US Chess regular', eligibility: 'Open', contact: 'td@example.org',
  link: 'https://example.org/bayou',
}

let underneath: typeof fetch
let created: string[] = []
let deleted: string[] = []
let failCreate = false
const madeIds: string[] = []
beforeEach(() => {
  resetHarness()
  created = []
  deleted = []
  failCreate = false
  underneath = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)
    if (url.origin === 'https://test-supabase.local' && request.method === 'DELETE' && url.pathname.startsWith('/auth/v1/admin/users/')) {
      deleted.push(url.pathname.split('/').at(-1) ?? '')
      return Response.json({})
    }
    if (url.origin === 'https://test-supabase.local' && request.method === 'POST') {
      const body = (await request.json()) as { email: string }
      if (url.pathname === '/auth/v1/admin/users') {
        if (failCreate) return Response.json({ code: 'unexpected_failure', msg: 'no' }, { status: 500 })
        created.push(body.email)
        const newId = crypto.randomUUID()
        madeIds.push(newId)
        return Response.json({ id: newId, aud: 'authenticated', email: body.email, user_metadata: {}, app_metadata: {} })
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
    const add = await invoke(eventsPost, { method: 'POST', as: admin, body: { ...good, city: 'Houma', name: 'Annual Merge Test Open', start_date: '2027-05-10', end_date: null } })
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
    const res = await invoke(invitePost, { env: KEYED, method: 'POST', as: admin, body: { fullName: 'Pat Example', email: address, uscfId: '12345678', role: 'member' } })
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
    const made = await invoke(invitePost, { env: KEYED, method: 'POST', as: admin, body: { fullName: 'Rae Rep', email: address, role: 'club_rep', clubId: club } })
    expect(made.status).toBe(201)
    const row = await env.DB.prepare('SELECT role, club_id FROM members WHERE lower(email) = ?').bind(address).first()
    expect(row).toMatchObject({ role: 'club_rep', club_id: club })

    const again = await invoke(invitePost, { env: KEYED, method: 'POST', as: admin, body: { fullName: 'Rae Rep', email: address } })
    expect(again.status).toBe(409)
    expect(errorBodySchema.safeParse(await again.json()).success).toBe(true)

    const bad = await invoke(invitePost, { env: KEYED, method: 'POST', as: admin, body: { fullName: '', email: 'nope', uscfId: '12', role: 'lca_admin' } })
    expect(bad.status).toBe(400)
    expect(Object.keys(fieldErrorsBodySchema.parse(await bad.json()).errors).sort()).toEqual(['email', 'fullName', 'role', 'uscfId'])
    const noClub = await invoke(invitePost, { env: KEYED, method: 'POST', as: admin, body: { fullName: 'X Y', email: 'x@example.org', role: 'club_rep', clubId: 'no-such-club' } })
    expect(noClub.status).toBe(400)

    const member = await seedMember()
    expect((await invoke(invitePost, { env: KEYED, method: 'POST', as: member, body: { fullName: 'A B', email: 'ab@example.org' } })).status).toBe(403)
    const rep = await seedMember({ role: 'club_rep', clubId: club })
    expect((await invoke(invitePost, { env: KEYED, method: 'POST', as: rep, body: { fullName: 'A B', email: 'ab2@example.org' } })).status).toBe(403)
  })
})

describe('moderation', () => {
  it('approves an admin\'s entry on save, holds a rep\'s until an admin approves it, and takes the approval back on a rep\'s change', async () => {
    const admin = await seedAdmin()
    const club = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId: club })
    const a = await invoke(eventsPost, { method: 'POST', as: admin, body: good })
    expect(((await a.json()) as { reviewed: boolean }).reviewed).toBe(true)
    const r = await invoke(eventsPost, { method: 'POST', as: rep, body: good })
    const mine = (await r.json()) as { event: { id: string }; reviewed: boolean }
    expect(mine.reviewed).toBe(false)
    const pub = async (id: string) => (await env.DB.prepare('SELECT reviewed_at FROM manual_events WHERE id = ?').bind(id).first<{ reviewed_at: string | null }>())?.reviewed_at
    expect(await pub(mine.event.id)).toBeNull()

    expect((await invoke(approvePost, { method: 'POST', as: rep, params: { id: mine.event.id } })).status).toBe(403)
    const ok = await invoke(approvePost, { method: 'POST', as: admin, params: { id: mine.event.id } })
    expect(ok.status).toBe(200)
    await expectContract(ok, approve.POST.response)
    expect(await pub(mine.event.id)).not.toBeNull()
    const audit = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'manual_event_approve' AND actor_id = ?").bind(admin).first<{ n: number }>()
    expect(audit?.n).toBe(1)

    const changed = await invoke(eventPut, { method: 'PUT', as: rep, params: { id: mine.event.id }, body: { ...good, name: 'Something Else Entirely' } })
    expect(((await changed.json()) as { reviewed: boolean }).reviewed).toBe(false)
    expect(await pub(mine.event.id)).toBeNull()
    expect((await invoke(approvePost, { method: 'POST', as: admin, params: { id: 'manual-none' } })).status).toBe(404)
  })

  it('stops a rep at the cap of upcoming entries, with plain words, and does not count an admin', async () => {
    const club = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId: club })
    const admin = await seedAdmin()
    for (let i = 0; i < MANUAL_EVENT_CAP; i++) {
      await env.DB.prepare("INSERT INTO manual_events (id, name, start_date, created_by) VALUES (?, ?, '2099-01-01', ?)").bind(`manual-cap-${rep}-${i}`, `Cap ${i}`, rep).run()
    }
    const over = await invoke(eventsPost, { method: 'POST', as: rep, body: good })
    expect(over.status).toBe(409)
    expect(errorBodySchema.parse(await over.json()).error).toContain(`${MANUAL_EVENT_CAP} upcoming`)
    expect((await invoke(eventsPost, { method: 'POST', as: admin, body: good })).status).toBe(201)
  })

  it('lets one rep see and change only their own cards, and no rep or member touch the merge answers', async () => {
    const club = await seedClub()
    const one = await seedMember({ role: 'club_rep', clubId: club })
    const two = await seedMember({ role: 'club_rep', clubId: club })
    const made = await invoke(eventsPost, { method: 'POST', as: one, body: good })
    const id = ((await made.json()) as { event: { id: string } }).event.id
    expect((await invoke(mergesPost, { method: 'POST', as: two, body: { a: id, b: 'ch-x' } })).status).toBe(403)
    expect((await invoke(mergesDelete, { method: 'DELETE', as: two, path: `/api/admin/event-merges?a=${id}&b=ch-x` })).status).toBe(403)
    expect((await invoke(eventDelete, { method: 'DELETE', as: two, params: { id } })).status).toBe(403)
    expect((await invoke(eventPut, { method: 'PUT', as: two, params: { id }, body: good })).status).toBe(403)
    const row = await env.DB.prepare('SELECT id FROM manual_events WHERE id = ?').bind(id).first()
    expect(row).not.toBeNull()
  })

  it('refuses an admin with no second factor on every new route', async () => {
    const admin = await seedAdmin()
    const calls = [
      invoke(eventsGet, { as: admin, aal: 'aal1' }),
      invoke(eventsPost, { method: 'POST', as: admin, aal: 'aal1', body: good }),
      invoke(eventPut, { method: 'PUT', as: admin, aal: 'aal1', params: { id: 'manual-x' }, body: good }),
      invoke(eventDelete, { method: 'DELETE', as: admin, aal: 'aal1', params: { id: 'manual-x' } }),
      invoke(approvePost, { method: 'POST', as: admin, aal: 'aal1', params: { id: 'manual-x' } }),
      invoke(mergesGet, { as: admin, aal: 'aal1' }),
      invoke(mergesPost, { method: 'POST', as: admin, aal: 'aal1', body: { a: 'x', b: 'y' } }),
      invoke(mergesDelete, { method: 'DELETE', as: admin, aal: 'aal1', path: '/api/admin/event-merges?a=x&b=y' }),
      invoke(invitePost, { env: KEYED, method: 'POST', as: admin, aal: 'aal1', body: { fullName: 'A B', email: 'ab@example.org' } }),
      invoke(resendPost, { env: KEYED, method: 'POST', as: admin, aal: 'aal1', body: { email: 'ab@example.org' } }),
    ]
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(403)
      expect(((await res.json()) as { mfaRequired?: boolean }).mfaRequired).toBe(true)
    }
  })

  it('lists two people\'s same-title entries as possible duplicates, and caps the pair fields', async () => {
    const admin = await seedAdmin()
    const club = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId: club })
    const a = ((await (await invoke(eventsPost, { method: 'POST', as: admin, body: { ...good, name: 'Twin Open' } })).json()) as { event: { id: string } }).event.id
    const b = ((await (await invoke(eventsPost, { method: 'POST', as: rep, body: { ...good, name: 'Twin Open' } })).json()) as { event: { id: string } }).event.id
    const read = await expectContract(await invoke(mergesGet, { as: admin }), merges.GET.response) as { groups: unknown[]; possible: { id: string }[][] }
    expect(read.possible.some((pair) => pair.map((e) => e.id).sort().join() === [a, b].sort().join())).toBe(true)
    const long = 'x'.repeat(101)
    expect((await invoke(mergesPost, { method: 'POST', as: admin, body: { a: long, b: 'y' } })).status).toBe(400)
    expect((await invoke(mergesDelete, { method: 'DELETE', as: admin, path: `/api/admin/event-merges?a=${long}&b=y` })).status).toBe(400)
  })
})

describe('invite rollback, rate limit and resend', () => {
  it('answers a sign-in service failure with 502 and leaves no row', async () => {
    const admin = await seedAdmin()
    failCreate = true
    const res = await invoke(invitePost, { env: KEYED, method: 'POST', as: admin, body: { fullName: 'No Way', email: 'noway@example.org' } })
    expect(res.status).toBe(502)
    expect(await env.DB.prepare("SELECT 1 FROM members WHERE email = 'noway@example.org'").first()).toBeNull()
  })

  it('counts invitations against 30 an hour for each admin, then answers 429 in plain words', async () => {
    const admin = await seedAdmin()
    const other = await seedAdmin()
    let last = 0
    for (let i = 0; i < 31; i++) {
      const res = await invoke(invitePost, { env: KEYED, method: 'POST', as: admin, body: { fullName: 'Bulk Person', email: `bulk-${i}-${crypto.randomUUID().slice(0, 6)}@example.org` } })
      last = res.status
      if (i < 30) expect(res.status).toBe(201)
    }
    expect(last).toBe(429)
    const again = await invoke(invitePost, { env: KEYED, method: 'POST', as: admin, body: { fullName: 'Bulk Person', email: 'bulk-x@example.org' } })
    expect(errorBodySchema.parse(await again.json()).error).toContain('too many invitations')
    expect((await invoke(invitePost, { env: KEYED, method: 'POST', as: other, body: { fullName: 'Fresh Person', email: `fresh-${crypto.randomUUID().slice(0, 6)}@example.org` } })).status).toBe(201)
  })

  it('sends an existing member a new one-time link, audits it with no address, and refuses non-admins and unknown addresses', async () => {
    const admin = await seedAdmin()
    const address = `again-${crypto.randomUUID().slice(0, 8)}@example.org`
    const memberId = await seedMember({ email: address, fullName: 'Ann Again' })
    emailOutbox.length = 0
    const res = await invoke(resendPost, { env: KEYED, method: 'POST', as: admin, body: { email: address.toUpperCase() } })
    expect(res.status).toBe(200)
    expect(await expectContract(res, resend.POST.response)).toEqual({ sent: true })
    expect(emailOutbox.filter((m) => m.to === address)).toHaveLength(1)
    expect(emailOutbox[0].html).toContain('https://test-supabase.local/auth/v1/verify?token=made-up')
    const audit = await env.DB.prepare("SELECT target_member_id, target_label, detail FROM admin_audit_log WHERE action = 'member_invite_resend' AND actor_id = ?").bind(admin).first<Record<string, string | null>>()
    expect(audit?.target_member_id).toBe(memberId)
    expect(JSON.stringify(audit)).not.toContain(address)
    expect((await invoke(resendPost, { env: KEYED, method: 'POST', as: admin, body: { email: 'nobody@example.org' } })).status).toBe(404)
    expect((await invoke(resendPost, { env: KEYED, method: 'POST', as: admin, body: { email: 'not an address' } })).status).toBe(400)
    const plain = await seedMember()
    expect((await invoke(resendPost, { env: KEYED, method: 'POST', as: plain, body: { email: address } })).status).toBe(403)
  })
})
