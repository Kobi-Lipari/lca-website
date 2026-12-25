// test/integration/contracts/admin-change-email.test.ts
//
// A member's sign-in email changing: by the member (the sync that follows a
// confirmed change, POST /api/me) and by an LCA admin for them
// (PATCH /api/admin/members/[id]). Either way the member's row, their
// children's profiles and their email choices move together. The sign-in
// service is a stand-in held here and every email lands in the harness's
// outbox; nothing outside is called.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestPatch as changePatch } from '../../../functions/api/admin/members/[id]'
import { onRequestPost as mePost } from '../../../functions/api/me'
import { EMAIL_CHANGED_SUBJECT } from '../../../functions/utils/admin/memberEmailNotice'
import { CHANGE_EMAIL_WORDS as WORDS, type ChangeEmailResult } from '../../../domain/members/changeEmail'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../../domain/mail/lists'
import { seedAdmin, seedMember } from '../factories'
import { emailBehavior, emailOutbox, expectContract, invoke, resetHarness } from '../harness'

interface Account { email: string; user_metadata: Record<string, unknown> }
const accounts = new Map<string, Account>()
/** Each change asked of the sign-in service, in order. */
let writes: Array<{ id: string; email?: string; email_confirm?: boolean }> = []
/** How the next changes are answered: 'lose' makes the change and then drops the answer. */
let answers: Array<'ok' | 'refuse' | 'taken' | 'lose'> = []
let underneath: typeof fetch
let seq = 0

const userOf = (id: string, a: Account) => ({ id, aud: 'authenticated', role: 'authenticated', email: a.email, user_metadata: a.user_metadata, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
const subOf = (token: string) => (JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub: string }).sub

beforeEach(() => {
  resetHarness()
  accounts.clear()
  writes = []
  answers = []
  underneath = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)
    if (url.origin === 'https://test-supabase.local' && url.pathname === '/auth/v1/user') {
      const id = subOf(request.headers.get('Authorization')!.slice(7))
      const account = accounts.get(id)
      if (account) return Response.json(userOf(id, account))
    }
    if (url.origin === 'https://test-supabase.local' && url.pathname.startsWith('/auth/v1/admin/users/')) {
      const id = url.pathname.split('/').at(-1)!
      const account = accounts.get(id)
      if (!account) return Response.json({ code: 'user_not_found', msg: 'User not found' }, { status: 404 })
      if (request.method === 'GET') return Response.json(userOf(id, account))
      const body = (await request.json()) as { email?: string; email_confirm?: boolean; user_metadata?: Record<string, unknown> }
      // The row's sync also writes role and club to the account's metadata; only address changes are counted.
      if (body.email === undefined) return Response.json(userOf(id, account))
      writes.push({ id, email: body.email, email_confirm: body.email_confirm })
      const how = answers.shift() ?? 'ok'
      if (how === 'refuse') return Response.json({ msg: 'example failure' }, { status: 500 })
      if (how === 'taken') return Response.json({ code: 'email_exists', msg: 'A user with this email address has already been registered' }, { status: 422 })
      account.email = body.email
      if (how === 'lose') throw new TypeError('the answer was lost')
      return Response.json(userOf(id, account))
    }
    return underneath(input, init)
  }) as typeof fetch
})
afterEach(() => { globalThis.fetch = underneath; vi.restoreAllMocks() })

/** A member with a sign-in account on the same address. */
async function person(opts: { email?: string; role?: string } = {}) {
  const k = ++seq
  const id = crypto.randomUUID()
  const email = opts.email ?? `old.${k}.${id.slice(0, 6)}@example.org`
  const next = `new.${k}.${id.slice(0, 6)}@example.org`
  await seedMember({ id, email, fullName: `Sample Person ${k}`, role: opts.role })
  accounts.set(id, { email, user_metadata: { role: opts.role ?? 'member', club_id: null } })
  return { id, email, next, name: `Sample Person ${k}` }
}
async function child(guardian: string, email: string) {
  const id = `child-${crypto.randomUUID()}`
  await env.DB.prepare("INSERT INTO members (id, email, full_name, guardian_id) VALUES (?, ?, 'Child Sample', ?)").bind(id, email, guardian).run()
  return id
}
async function choices(address: string, opts: { out?: string[]; stopAll?: boolean }) {
  const contact = crypto.randomUUID().replace(/-/g, '')
  await env.DB.prepare('INSERT INTO mail_contacts (id, address, optional_off_at) VALUES (?, ?, ?)').bind(contact, address, opts.stopAll ? '2026-01-02 00:00:00' : null).run()
  for (const list of opts.out ?? []) {
    await env.DB.prepare("INSERT INTO mail_list_choices (contact_id, list_id, choice, source) VALUES (?, ?, 'out', 'link')").bind(contact, list).run()
  }
}
const held = async (address: string) => ({
  stopAll: (await env.DB.prepare('SELECT optional_off_at FROM mail_contacts WHERE address = ?').bind(address).first<{ optional_off_at: string | null }>())?.optional_off_at ?? null,
  out: ((await env.DB.prepare("SELECT ch.list_id FROM mail_list_choices ch JOIN mail_contacts c ON c.id = ch.contact_id WHERE c.address = ? AND ch.choice = 'out' ORDER BY ch.list_id").bind(address).all<{ list_id: string }>()).results ?? []).map((r) => r.list_id),
})
const emailOf = async (id: string) => (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(id).first<{ email: string }>())!.email
const lines = async (id: string) => (await env.DB.prepare("SELECT * FROM admin_audit_log WHERE action = 'email_change' AND target_member_id = ?").bind(id).all<Record<string, string>>()).results ?? []
const change = (admin: string, id: string, email: unknown, currentEmail: string, extra: { aal?: 'aal1' | 'aal2'; db?: D1Database } = {}) =>
  invoke(changePatch, { method: 'PATCH', as: admin, aal: extra.aal, params: { id }, body: { email, currentEmail }, env: extra.db ? { DB: extra.db } : undefined })
const errorOf = async (res: Awaited<ReturnType<typeof change>>) => (await res.json<{ error: string }>()).error

/** The database with the row's batch failing, as when D1 cannot write. */
const failingBatch = () => new Proxy(env.DB, {
  get(target, key) {
    if (key === 'batch') return () => Promise.reject(new Error('D1_ERROR: example failure'))
    const value = Reflect.get(target, key) as unknown
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
  },
}) as D1Database

describe('a change the member confirms (POST /api/me)', () => {
  it('moves the row, the children that hold the address and the email choices', async () => {
    const m = await person()
    const following = await child(m.id, m.email.toUpperCase())
    const own = await child(m.id, 'childs.own@example.org')
    await choices(m.email, { out: [NEWSLETTER_LIST_ID], stopAll: true })
    accounts.get(m.id)!.email = m.next

    const res = await invoke(mePost, { method: 'POST', as: m.id })
    expect(res.status).toBe(201)
    expect(await emailOf(m.id)).toBe(m.next)
    expect(await emailOf(following)).toBe(m.next)
    expect(await emailOf(own)).toBe('childs.own@example.org')
    expect(await held(m.next)).toEqual({ stopAll: '2026-01-02 00:00:00', out: [NEWSLETTER_LIST_ID] })
  })

  it("keeps an 'out' the new address already holds and adds the old one's", async () => {
    const m = await person()
    await choices(m.email, { out: [NEWSLETTER_LIST_ID] })
    await choices(m.next, { out: [TOURNAMENTS_LIST_ID], stopAll: true })
    accounts.get(m.id)!.email = m.next
    await invoke(mePost, { method: 'POST', as: m.id })
    expect(await held(m.next)).toEqual({ stopAll: '2026-01-02 00:00:00', out: [NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID] })
  })

  it('writes no contact for a person who never chose anything', async () => {
    const m = await person()
    accounts.get(m.id)!.email = m.next
    await invoke(mePost, { method: 'POST', as: m.id })
    expect(await env.DB.prepare('SELECT 1 FROM mail_contacts WHERE address = ?').bind(m.next).first()).toBeNull()
  })
})

describe('an LCA admin changes the email', () => {
  it('changes the sign-in account and the row, tells both addresses and writes a log line', async () => {
    const admin = await seedAdmin()
    const m = await person()
    const following = await child(m.id, m.email)
    await choices(m.email, { out: [NEWSLETTER_LIST_ID] })

    const res = await change(admin, m.id, `  ${m.next.toUpperCase()} `, m.email)
    expect(res.status).toBe(200)
    expect(await expectContract(res, contracts['admin/members/[id]'].PATCH.response)).toEqual({ email: m.next, notified: { old: true, new: true }, recorded: true })
    expect(writes).toEqual([{ id: m.id, email: m.next, email_confirm: true }])
    expect(await emailOf(m.id)).toBe(m.next)
    expect(await emailOf(following)).toBe(m.next)
    expect((await held(m.next)).out).toEqual([NEWSLETTER_LIST_ID])

    expect(emailOutbox.map((e) => e.to).sort()).toEqual([m.next, m.email].sort())
    for (const sent of emailOutbox) {
      expect(sent.subject).toBe(EMAIL_CHANGED_SUBJECT)
      expect(sent.text).toContain('An LCA admin changed the sign-in email')
      expect(sent.text).toContain('write to')
    }
    // The old mailbox may no longer be theirs: it is not shown the new address whole.
    const toOld = emailOutbox.find((e) => e.to === m.email)!
    expect(toOld.text).not.toContain(m.next)
    expect(toOld.html).not.toContain(m.next)

    const [line, ...rest] = await lines(m.id)
    expect(rest).toEqual([])
    expect(line).toMatchObject({ actor_id: admin, target_label: `${m.name} <${m.next}>` })
    expect(JSON.parse(line.detail)).toEqual({ from: m.email, to: m.next })
  })

  it('reports a notice that did not go and keeps the change', async () => {
    const admin = await seedAdmin()
    const m = await person()
    emailBehavior.succeed = false
    emailBehavior.failFor = [m.email]
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await change(admin, m.id, m.next, m.email)
    expect(res.status).toBe(200)
    expect((await res.json<ChangeEmailResult>()).notified).toEqual({ old: false, new: true })
    expect(await emailOf(m.id)).toBe(m.next)
    expect(accounts.get(m.id)!.email).toBe(m.next)
  })

  it('is for an LCA admin with the second sign-in step alone', async () => {
    const admin = await seedAdmin()
    const m = await person()
    for (const role of ['member', 'lca_observer', 'lca_officer', 'club_rep', 'tournament_director']) {
      const other = await seedMember({ role })
      expect((await change(other, m.id, m.next, m.email)).status, role).toBe(403)
    }
    expect((await change(admin, m.id, m.next, m.email, { aal: 'aal1' })).status).toBe(403)
    expect((await invoke(changePatch, { method: 'PATCH', params: { id: m.id }, body: { email: m.next, currentEmail: m.email } })).status).toBe(401)
    expect(writes).toEqual([])
    expect(await emailOf(m.id)).toBe(m.email)
  })

  it('refuses what it cannot change, and writes nothing', async () => {
    const admin = await seedAdmin()
    const m = await person()
    const other = await person()
    const kid = await child(m.id, m.email)
    const guest = await person({ role: 'guest' })
    const noSignIn = await seedMember({ id: crypto.randomUUID(), email: 'seeded.row@example.org' })
    const cases: Array<[string, unknown, string, number, string]> = [
      [m.id, 'not an address', m.email, 400, WORDS.invalid],
      [m.id, 'a@b', m.email, 400, WORDS.invalid],
      [m.id, 'someone@place.invalid', m.email, 400, WORDS.invalid],
      [m.id, 7, m.email, 400, WORDS.invalid],
      [m.id, m.email.toUpperCase(), m.email, 409, WORDS.same],
      [m.id, other.email.toUpperCase(), m.email, 409, WORDS.taken],
      [m.id, m.next, 'stale@example.org', 409, WORDS.changed],
      [kid, m.next, m.email, 409, WORDS.child],
      [guest.id, m.next, guest.email, 409, WORDS.noSignIn],
      [noSignIn, m.next, 'seeded.row@example.org', 409, WORDS.noSignIn],
      [admin, m.next, `${admin}@test.lca`, 409, WORDS.ownAccount],
    ]
    for (const [id, email, current, status, words] of cases) {
      const res = await change(admin, id, email, current)
      expect([res.status, await errorOf(res)], words).toEqual([status, words])
    }
    expect((await change(admin, 'nobody', m.next, m.email)).status).toBe(404)
    expect(writes).toEqual([])
    expect(emailOutbox).toEqual([])
    expect(await emailOf(m.id)).toBe(m.email)
    expect(await emailOf(kid)).toBe(m.email)
  })

  it("refuses an address the sign-in service says is another account's", async () => {
    const admin = await seedAdmin()
    const m = await person()
    answers = ['taken']
    const res = await change(admin, m.id, m.next, m.email)
    expect([res.status, await errorOf(res)]).toEqual([409, WORDS.taken])
    expect(await emailOf(m.id)).toBe(m.email)
    expect(emailOutbox).toEqual([])
  })

  it("refuses another LCA admin's email, by their role or by an admin's address", async () => {
    const admin = await seedAdmin()
    const other = await person({ role: 'lca_admin' })
    const res = await change(admin, other.id, other.next, other.email)
    expect([res.status, await errorOf(res)]).toEqual([403, WORDS.admin])

    // A second row on an admin's address, and a sign-in account that holds one while its row shows another.
    const shares = await person()
    await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind(other.email.toUpperCase(), shares.id).run()
    expect((await change(admin, shares.id, shares.next, other.email)).status).toBe(403)
    const behind = await person()
    accounts.get(behind.id)!.email = other.email
    expect((await change(admin, behind.id, behind.next, behind.email)).status).toBe(403)

    expect(writes).toEqual([])
    expect(emailOutbox).toEqual([])
    expect(await emailOf(other.id)).toBe(other.email)
    expect(await lines(other.id)).toEqual([])
  })

  it('changes nothing when the sign-in service fails, or loses its answer', async () => {
    const admin = await seedAdmin()
    for (const how of ['refuse', 'lose'] as const) {
      const m = await person()
      answers = [how]
      const res = await change(admin, m.id, m.next, m.email)
      expect([res.status, await errorOf(res)], how).toEqual([502, WORDS.failed])
      expect(accounts.get(m.id)!.email, how).toBe(m.email)
      expect(await emailOf(m.id), how).toBe(m.email)
      expect(await lines(m.id), how).toEqual([])
    }
    expect(emailOutbox).toEqual([])
  })

  it('puts the sign-in account back when the row cannot be written', async () => {
    const admin = await seedAdmin()
    const m = await person()
    const following = await child(m.id, m.email)
    await choices(m.email, { stopAll: true })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await change(admin, m.id, m.next, m.email, { db: failingBatch() })
    expect([res.status, await errorOf(res)]).toEqual([500, WORDS.failed])
    expect(writes.map((w) => w.email)).toEqual([m.next, m.email])
    expect(accounts.get(m.id)!.email).toBe(m.email)
    expect([await emailOf(m.id), await emailOf(following)]).toEqual([m.email, m.email])
    expect(await held(m.next)).toEqual({ stopAll: null, out: [] })
    expect(emailOutbox).toEqual([])
  })

  it('says so when it cannot be put back, records it, and the same change again finishes it', async () => {
    const admin = await seedAdmin()
    const m = await person()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    answers = ['ok', 'refuse']
    const res = await change(admin, m.id, m.next, m.email, { db: failingBatch() })
    expect([res.status, await errorOf(res)]).toEqual([500, WORDS.half(m.next, m.email)])
    expect(JSON.parse((await lines(m.id))[0].detail)).toEqual({ from: m.email, to: m.next, incomplete: true })

    const again = await change(admin, m.id, m.next, m.email)
    expect(again.status).toBe(200)
    expect(await emailOf(m.id)).toBe(m.next)
    expect(emailOutbox.map((e) => e.to).sort()).toEqual([m.next, m.email].sort())
  })
})
