// test/integration/member-import.test.ts
//
// Admin's "Add past members" (decision 103): POST /api/admin/members/import
// with MEMBER_IMPORT_ON set through a getter on a mock of its module, and the
// sign-in service's admin calls answered here (the harness answers 500 for
// any admin path it does not know): making a user, finding one by its
// address, and removing one. Every address is made up and built in code.
// Also PATCH /api/me refusing the placeholder name, and POST /api/me keeping
// an imported member's one row.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost as importPost } from '../../functions/api/admin/members/import'
import { onRequestPatch as mePatch, onRequestPost as mePost } from '../../functions/api/me'
import { onRequestPatch as namePatch } from '../../functions/api/admin/members/[id]/name'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { listCounts } from '../../functions/utils/mail/lists'
import { IMPORT_LINE_LABEL, importLineId } from '../../functions/utils/admin/pastMembers'
import { NEWSLETTER_LIST_ID } from '../../domain/mail/lists'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { seedMember } from './factories'
import { authBehavior, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ importOn: false }))
vi.mock('../../functions/utils/admin/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/admin/switches')>()
  return {
    ...real,
    get MEMBER_IMPORT_ON() {
      return flags.importOn
    },
  }
})

/** How the made-up sign-in service answers each kind of call in a case. */
interface AdminService {
  /** Addresses the service already holds as sign-in users, with their ids. */
  users: Map<string, string>
  /** 'ok' makes the user; 'error' answers 500; 'throw' fails the fetch itself. */
  create: 'ok' | 'error' | 'throw'
  /** 'ok' answers the filtered list; 'error' answers 500. */
  find: 'ok' | 'error'
  /** The id the next user made is given, when a case needs to know it ahead. */
  nextId?: string
  /** Set: another run writes the address's row with the new user's id while this run waits for the service's answer. */
  race?: boolean
  /** Set: the service refuses this address as not one it takes. */
  refuse?: string
  /** The own record (user_metadata) of a sign-in user the service already holds, by address, as the list answers it. */
  metadata?: Map<string, Record<string, unknown>>
}

let service: AdminService
/** The body of each POST to the admin users path, as sent. */
let created: Array<Record<string, unknown>>
/** Each GET of the admin users path, by its filter. */
let lookups: string[]
/** The id of each DELETE of an admin user. */
let removed: string[]
/** Each change of a user's own record, by id, with its body. */
let renamed: Array<{ id: string; body: Record<string, unknown> }>
let underneath: typeof fetch
let seq = 0

const VERSION = { 'x-supabase-api-version': '2024-01-01' }

beforeEach(() => {
  resetHarness()
  flags.importOn = true
  service = { users: new Map(), create: 'ok', find: 'ok' }
  created = []
  lookups = []
  removed = []
  renamed = []
  underneath = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)
    if (url.origin === 'https://test-supabase.local' && url.pathname === '/auth/v1/admin/users') {
      if (request.method === 'POST') {
        const body = (await request.json()) as Record<string, unknown>
        created.push(body)
        if (service.create === 'throw') throw new TypeError('network down')
        if (service.create === 'error') return Response.json({ code: 'unexpected_failure', msg: 'made-up failure' }, { status: 500, headers: VERSION })
        const email = String(body.email)
        if (service.refuse === email) {
          return Response.json({ code: 'email_address_invalid', msg: 'made-up refusal' }, { status: 400, headers: VERSION })
        }
        if (service.users.has(email)) {
          return Response.json({ code: 'email_exists', msg: 'A user with this email address has already been registered' }, { status: 422, headers: VERSION })
        }
        const id = service.nextId ?? crypto.randomUUID()
        service.nextId = undefined
        service.users.set(email, id)
        if (service.race) {
          await env.DB.prepare(`INSERT INTO members (id, email, full_name, membership_status, role) VALUES (?, ?, ?, 'expired', 'member')`).bind(id, email, PAST_MEMBER_NAME).run()
        }
        return Response.json({ id, aud: 'authenticated', role: 'authenticated', email, user_metadata: body.user_metadata, app_metadata: {}, created_at: '2026-12-02T00:00:00Z' }, { headers: VERSION })
      }
      if (request.method === 'GET') {
        const filter = url.searchParams.get('filter') ?? ''
        lookups.push(filter)
        if (service.find === 'error') return Response.json({ code: 'unexpected_failure', msg: 'made-up failure' }, { status: 500, headers: VERSION })
        const users = [...service.users]
          .filter(([email]) => email.includes(filter))
          .map(([email, id]) => ({ id, email, user_metadata: service.metadata?.get(email) ?? {} }))
        return Response.json({ users, aud: 'authenticated' }, { headers: VERSION })
      }
    }
    if (url.origin === 'https://test-supabase.local' && url.pathname.startsWith('/auth/v1/admin/users/') && request.method === 'GET') {
      const id = decodeURIComponent(url.pathname.split('/').pop() ?? '')
      return Response.json({ id, aud: 'authenticated', user_metadata: { full_name: PAST_MEMBER_NAME, role: 'member', club_id: null }, app_metadata: {} }, { headers: VERSION })
    }
    if (url.origin === 'https://test-supabase.local' && url.pathname.startsWith('/auth/v1/admin/users/') && request.method === 'PUT') {
      renamed.push({ id: decodeURIComponent(url.pathname.split('/').pop() ?? ''), body: (await request.json()) as Record<string, unknown> })
      return Response.json({ id: 'ok', aud: 'authenticated', user_metadata: {}, app_metadata: {} }, { headers: VERSION })
    }
    if (url.origin === 'https://test-supabase.local' && url.pathname.startsWith('/auth/v1/admin/users/') && request.method === 'DELETE') {
      const id = decodeURIComponent(url.pathname.split('/').pop() ?? '')
      removed.push(id)
      for (const [email, held] of service.users) if (held === id) service.users.delete(email)
      return Response.json({}, { headers: VERSION })
    }
    return underneath(input, init)
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = underneath
  flags.importOn = false
  authBehavior.extraMetadata = {}
  vi.restoreAllMocks()
})

/** A made-up address on the reserved example domain, new to every case. */
const address = (who = 'player') => `${who}-${++seq}-${crypto.randomUUID().slice(0, 6)}@example.org`
/** A made-up address that is a list address, so the newsletter's audience can take it. */
const listAddress = () => `player-${++seq}-${crypto.randomUUID().slice(0, 6)}@audience.test.lca`
/** A run id as the page makes one. */
const runId = () => crypto.randomUUID()

const seedAdmin = () => seedMember({ role: 'lca_admin', email: `${crypto.randomUUID().slice(0, 8)}@test.lca` })

async function send(as: string, addresses: string[], run = runId(), aal: 'aal1' | 'aal2' = 'aal2') {
  return invoke(importPost, { method: 'POST', as, aal, body: { runId: run, addresses } })
}

async function rowFor(email: string) {
  return env.DB.prepare('SELECT * FROM members WHERE email = ?').bind(email).first<Record<string, unknown>>()
}

const auditLine = (admin: string, run: string) => env.DB.prepare('SELECT * FROM admin_audit_log WHERE id = ?').bind(importLineId(admin, run)).first<Record<string, unknown>>()

describe('who may add past members', () => {
  it('answers an LCA admin 404 with the switch off, before the body is read, and anyone else as with it on', async () => {
    flags.importOn = false
    const admin = await seedAdmin()
    const res = await send(admin, [address()])
    expect(res.status).toBe(404)
    expect((await invoke(importPost, { method: 'POST', as: admin, body: { runId: 'x' } })).status).toBe(404)
    expect((await send(await seedMember({ role: 'member' }), [address()])).status).toBe(403)
    expect((await invoke(importPost, { method: 'POST', body: { runId: runId(), addresses: [address()] } })).status).toBe(401)
    expect(created).toHaveLength(0)
  })

  it('refuses a member, a view-only officer, an observer and an admin with no second factor', async () => {
    for (const role of ['member', 'lca_officer', 'lca_observer']) {
      const who = await seedMember({ role })
      expect((await send(who, [address()])).status).toBe(403)
    }
    const admin = await seedAdmin()
    expect((await send(admin, [address()], runId(), 'aal1')).status).toBe(403)
    expect((await invoke(importPost, { method: 'POST', body: { runId: runId(), addresses: [address()] } })).status).toBe(401)
    expect(created).toHaveLength(0)
  })

  it('refuses a bad run id, an empty list, 26 addresses and a piece over 320 characters', async () => {
    const admin = await seedAdmin()
    for (const body of [
      { runId: 'short', addresses: [address()] },
      { runId: 'has spaces in it and is long enough', addresses: [address()] },
      { runId: runId(), addresses: [] },
      { runId: runId(), addresses: Array.from({ length: 26 }, () => address()) },
      { runId: runId(), addresses: [`${'a'.repeat(321)}@example.org`] },
      { runId: runId() },
    ]) {
      const res = await invoke(importPost, { method: 'POST', as: admin, body })
      expect(res.status).toBe(400)
    }
    expect(created).toHaveLength(0)
  })
})

describe('adding past members', () => {
  it('makes a confirmed sign-in user with no password and a row with the same id, expired, no expiry, the placeholder name', async () => {
    const admin = await seedAdmin()
    const raw = `  ${address('Player-One').toUpperCase()} `
    const normal = raw.trim().toLowerCase()
    const res = await send(admin, [raw])
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ added: 1, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 })

    expect(created).toHaveLength(1)
    const call = created[0]
    expect(call.email).toBe(normal)
    expect(call.email_confirm).toBe(true)
    expect(call).not.toHaveProperty('password')
    expect(call).not.toHaveProperty('invite')
    expect(call.user_metadata).toEqual({ full_name: PAST_MEMBER_NAME, role: 'member', club_id: null })

    const row = await rowFor(normal)
    expect(row).not.toBeNull()
    expect(row!.id).toBe(service.users.get(normal))
    expect(row!.membership_status).toBe('expired')
    expect(row!.membership_expiry).toBeNull()
    expect(row!.role).toBe('member')
    expect(row!.full_name).toBe(PAST_MEMBER_NAME)
  })

  it('counts an address on an account, by case and spaces, and a child\'s shared address as already, with no call', async () => {
    const admin = await seedAdmin()
    const member = address()
    await seedMember({ email: `  ${member.toUpperCase()}` })
    const parent = address()
    const parentId = await seedMember({ email: parent })
    await env.DB.prepare(`UPDATE members SET guardian_id = ? WHERE id = ?`).bind(parentId, await seedMember({ email: parent })).run()
    const res = await send(admin, [member, ` ${member} `, parent])
    expect(await res.json()).toEqual({ added: 0, already: 2, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 })
    expect(created).toHaveLength(0)
  })

  it('finishes a sign-in user that has no member row: found by its address and given the same row', async () => {
    const admin = await seedAdmin()
    const email = address()
    const id = crypto.randomUUID()
    service.users.set(email, id)
    const res = await send(admin, [email])
    expect(await res.json()).toEqual({ added: 1, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 })
    expect(lookups).toEqual([email])
    const row = await rowFor(email)
    expect(row!.id).toBe(id)
    expect(row!.full_name).toBe(PAST_MEMBER_NAME)
    expect(row!.membership_status).toBe('expired')
    expect(removed).toHaveLength(0)
  })

  it('counts a sign-in user that cannot be found apart, adds no row and removes nothing', async () => {
    const admin = await seedAdmin()
    const email = address()
    // Held by the service, but the list answers without it.
    service.users.set(email, crypto.randomUUID())
    const realFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input as RequestInfo, init)
      if (request.method === 'GET' && new URL(request.url).pathname === '/auth/v1/admin/users') {
        lookups.push('hidden')
        return Response.json({ users: [{ id: crypto.randomUUID(), email: `x${email}` }] }, { headers: VERSION })
      }
      return realFetch(input, init)
    }) as typeof fetch
    const res = await send(admin, [email])
    expect(await res.json()).toEqual({ added: 0, already: 0, signInOnly: 1, doNotSend: 0, notAddress: 0, failed: 0 })
    expect(await rowFor(email)).toBeNull()
    expect(removed).toHaveLength(0)
  })

  it('counts text that is no address, an address at the site\'s own domain and a repeat, with no call', async () => {
    const admin = await seedAdmin()
    const one = address()
    const res = await send(admin, ['not an address', 'nobody@', 'someone@louisianachess.org', 'someone@news.louisianachess.org', 'walk@in.lca.invalid', one, one.toUpperCase()])
    expect(await res.json()).toEqual({ added: 1, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 5, failed: 0 })
    expect(created).toHaveLength(1)
  })

  it('skips an address on the do-not-send list and counts it', async () => {
    const admin = await seedAdmin()
    const dead = address()
    await env.DB.prepare(`INSERT INTO mail_do_not_send (address, reason) VALUES (?, 'bounce')`).bind(dead).run()
    const res = await send(admin, [dead])
    expect(await res.json()).toEqual({ added: 0, already: 0, signInOnly: 0, doNotSend: 1, notAddress: 0, failed: 0 })
    expect(created).toHaveLength(0)
    expect(await rowFor(dead)).toBeNull()
  })

  it('stops the chunk at a failed call, answers the counts so far and leaves no row', async () => {
    const admin = await seedAdmin()
    const first = address()
    const res1 = await send(admin, [first])
    expect((await res1.json()).added).toBe(1)

    for (const failure of ['error', 'throw'] as const) {
      service.create = failure
      created = []
      const [a, b] = [address(), address()]
      const res = await send(admin, [a, b])
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 1 })
      expect(created).toHaveLength(1)
      expect(await rowFor(a)).toBeNull()
      expect(await rowFor(b)).toBeNull()
    }
  })

  it('stops the chunk when finding a sign-in user fails', async () => {
    const admin = await seedAdmin()
    const email = address()
    service.users.set(email, crypto.randomUUID())
    service.find = 'error'
    const res = await send(admin, [email, address()])
    expect(await res.json()).toEqual({ added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 1 })
    expect(created).toHaveLength(1)
  })

  it('removes the sign-in user it just made when the row cannot be written', async () => {
    const admin = await seedAdmin()
    const email = address()
    // A row already holds the id the service will hand out next, so the insert changes nothing.
    const taken = crypto.randomUUID()
    await seedMember({ id: taken, email: address() })
    service.nextId = taken
    const res = await send(admin, [email])
    expect(await res.json()).toEqual({ added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 1 })
    expect(removed).toEqual([taken])
    expect(await rowFor(email)).toBeNull()
  })

  it('adds nothing the second time a list is run', async () => {
    const admin = await seedAdmin()
    const list = [address(), address(), address()]
    expect((await (await send(admin, list)).json()).added).toBe(3)
    created = []
    expect(await (await send(admin, list)).json()).toEqual({ added: 0, already: 3, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 })
    expect(created).toHaveLength(0)
  })

  it('answers numbers only, never an address', async () => {
    const admin = await seedAdmin()
    const res = await send(admin, [address(), 'no address here', address()])
    const text = await res.response.clone().text()
    expect(text).not.toContain('@')
    for (const value of Object.values(await res.json())) expect(typeof value).toBe('number')
  })
})

describe('pieces as a spreadsheet or a mail program writes them', () => {
  it('takes an address in quotes, in angle brackets or after mailto:, and counts what the sign-in service would refuse', async () => {
    const admin = await seedAdmin()
    const [a, b, c] = [address(), address(), address()]
    const res = await send(admin, [`"${a}"`, `<${b}>;`, `mailto:${c}`, 'Player', 'player_four@exa_mple.org', `${'a'.repeat(250)}@example.org`])
    expect(await res.json()).toEqual({ added: 3, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 3, failed: 0 })
    expect(created.map((c) => c.email)).toEqual([a, b, c])
  })

  it('counts an address the sign-in service refuses as not an address, and goes on', async () => {
    const admin = await seedAdmin()
    const [bad, good] = [address(), address()]
    service.refuse = bad
    const res = await send(admin, [bad, good])
    expect(await res.json()).toEqual({ added: 1, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 1, failed: 0 })
    expect(await rowFor(bad)).toBeNull()
    expect(await rowFor(good)).not.toBeNull()
  })

  it('leaves the sign-in user alone when another run wrote its row first', async () => {
    const admin = await seedAdmin()
    const email = address()
    service.race = true
    const res = await send(admin, [email])
    expect(await res.json()).toEqual({ added: 0, already: 1, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 })
    expect(removed).toHaveLength(0)
    expect((await rowFor(email))!.id).toBe(service.users.get(email))
  })
})

describe('the activity line', () => {
  it('writes one line for a run of two chunks, with the counts summed and no address in the row', async () => {
    const admin = await seedAdmin()
    const run = runId()
    const known = address()
    await seedMember({ email: known })
    await send(admin, [address(), address(), 'nope'], run)
    await send(admin, [address(), known], run)

    const { results } = await env.DB.prepare(`SELECT * FROM admin_audit_log WHERE action = 'members_import' AND actor_id = ?`).bind(admin).all()
    expect(results).toHaveLength(1)
    const line = results![0] as Record<string, unknown>
    expect(line.id).toBe(importLineId(admin, run))
    expect(line.target_member_id).toBeNull()
    // The activity page shows this in the target column, so the line never reads as a dash.
    expect(line.target_label).toBe(IMPORT_LINE_LABEL)
    expect(IMPORT_LINE_LABEL).toBe('Past members')
    expect(JSON.parse(String(line.detail))).toEqual({ added: 3, already: 1, signInOnly: 0, doNotSend: 0, notAddress: 1, failed: 0 })
    for (const column of ['id', 'action', 'target_member_id', 'target_label', 'detail']) expect(String(line[column])).not.toContain('@')
  })

  it('writes the line for a run that adds nothing', async () => {
    const admin = await seedAdmin()
    const run = runId()
    await send(admin, ['nothing here'], run)
    const line = await auditLine(admin, run)
    expect(line).not.toBeNull()
    expect(JSON.parse(String(line!.detail))).toEqual({ added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 1, failed: 0 })
  })

  it('gives two admins who send the same run id a line each, so no run goes unrecorded', async () => {
    const [one, two] = [await seedAdmin(), await seedAdmin()]
    const run = runId()
    await send(one, ['nothing here'], run)
    await send(two, ['nothing here', 'nor here'], run)
    expect(JSON.parse(String((await auditLine(one, run))!.detail)).notAddress).toBe(1)
    expect(JSON.parse(String((await auditLine(two, run))!.detail)).notAddress).toBe(2)
  })
})

describe('an imported account and the newsletter', () => {
  it('is in "Also send to past members" and not in the newsletter\'s own audience', async () => {
    const admin = await seedAdmin()
    const plainBefore = await listCounts(env.DB, NEWSLETTER_LIST_ID)
    const widenedBefore = await listCounts(env.DB, NEWSLETTER_LIST_ID, { alsoEnded: true, extras: [] })
    expect((await (await send(admin, [listAddress()])).json()).added).toBe(1)
    expect((await listCounts(env.DB, NEWSLETTER_LIST_ID)).addresses).toBe(plainBefore.addresses)
    expect((await listCounts(env.DB, NEWSLETTER_LIST_ID, { alsoEnded: true, extras: [] })).addresses).toBe(widenedBefore.addresses + 1)
  })

  it('keeps an opt-out already held for its address', async () => {
    const admin = await seedAdmin()
    const email = listAddress()
    await env.DB.prepare('INSERT INTO mail_contacts (id, address) VALUES (?, ?)').bind(`contact-${seq}`, email).run()
    await env.DB.prepare(`INSERT INTO mail_list_choices (contact_id, list_id, choice, source) VALUES (?, ?, 'out', 'link')`).bind(`contact-${seq}`, NEWSLETTER_LIST_ID).run()
    const before = await listCounts(env.DB, NEWSLETTER_LIST_ID, { alsoEnded: true, extras: [] })
    expect((await (await send(admin, [email])).json()).added).toBe(1)
    const after = await listCounts(env.DB, NEWSLETTER_LIST_ID, { alsoEnded: true, extras: [] })
    expect(after.addresses).toBe(before.addresses + 1)
    expect(after.turnedOff).toBe(before.turnedOff + 1)
    expect(after.willGet).toBe(before.willGet)
  })
})

describe('the profile of an imported account', () => {
  it('PATCH /api/me refuses the placeholder name and takes a real one', async () => {
    // A sign-in user's id, as the sign-in service writes one, since its admin calls refuse any other.
    const id = await seedMember({ id: crypto.randomUUID(), fullName: PAST_MEMBER_NAME, membershipStatus: 'expired' })
    const refused = await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: ` ${PAST_MEMBER_NAME} ` } })
    expect(refused.status).toBe(400)
    expect(await refused.json()).toEqual({ error: 'Enter your name.' })
    expect(renamed).toHaveLength(0)
    const saved = await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: 'Player One' } })
    expect(saved.status).toBe(200)
    expect((await saved.json<{ member: { full_name: string } }>()).member.full_name).toBe('Player One')
    // The sign-in's own record loses the placeholder too, once, with its other keys kept.
    expect(renamed).toEqual([{ id, body: { user_metadata: { full_name: 'Player One', role: 'member', club_id: null } } }])
    await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: 'Player One Again' } })
    expect(renamed).toHaveLength(1)
  })

  it('POST /api/me keeps an imported member\'s one row', async () => {
    const admin = await seedAdmin()
    const email = address()
    await send(admin, [email])
    const id = service.users.get(email)!
    const res = await invoke(mePost, { method: 'POST', as: id })
    expect(res.status).toBe(201)
    const { results } = await env.DB.prepare('SELECT id, full_name, membership_status FROM members WHERE id = ? OR lower(email) = ?').bind(id, email).all()
    expect(results).toHaveLength(1)
    expect(results![0]).toMatchObject({ id, full_name: PAST_MEMBER_NAME, membership_status: 'expired' })
  })
})

/**
 * The database, with the statements whose text matches `fails` throwing when run, as a database that is down part
 * way would. Every other statement runs for real.
 */
function failing(fails: RegExp[]): D1Database {
  const db = env.DB
  const broken = (sql: string) => {
    const statement = {
      bind: () => statement,
      run: () => Promise.reject(new Error(`made-up database failure for ${sql.slice(0, 20)}`)),
      first: () => Promise.reject(new Error('made-up database failure')),
      all: () => Promise.reject(new Error('made-up database failure')),
      raw: () => Promise.reject(new Error('made-up database failure')),
    }
    return statement
  }
  return new Proxy(db, {
    get(target, key) {
      if (key === 'prepare') return (sql: string) => (fails.some((f) => f.test(sql)) ? broken(sql) : target.prepare(sql))
      const value = Reflect.get(target, key) as unknown
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
    },
  }) as D1Database
}

describe('a sign-in user made in a request whose row cannot be confirmed', () => {
  it('is kept, counted failed and the request stopped when the insert throws and the read that follows throws too', async () => {
    // The insert may have been written with its answer lost, so nothing is removed on a read that cannot be made.
    const admin = await seedAdmin()
    const email = address()
    const id = crypto.randomUUID()
    service.nextId = id
    const DB = failing([/INSERT OR IGNORE INTO members/, /SELECT m\.id FROM members m WHERE m\.id/])
    const res = await invoke(importPost, { method: 'POST', as: admin, body: { runId: runId(), addresses: [email, address()] }, env: { DB } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 1 })
    expect(created).toHaveLength(1)
    expect(removed).toEqual([])
    expect(service.users.get(email)).toBe(id)
    expect(await rowFor(email)).toBeNull()

    // A rerun finds the sign-in user and gives it its row, with the same id.
    const rerun = await send(admin, [email])
    expect(await rerun.json()).toEqual({ added: 1, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 })
    expect(lookups).toEqual([email])
    expect(await rowFor(email)).toMatchObject({ id, full_name: PAST_MEMBER_NAME, membership_status: 'expired' })
    expect(removed).toEqual([])
  })

  it('is removed when the insert throws and the read says cleanly that no row is there', async () => {
    const admin = await seedAdmin()
    const email = address()
    const id = crypto.randomUUID()
    service.nextId = id
    const DB = failing([/INSERT OR IGNORE INTO members/])
    const res = await invoke(importPost, { method: 'POST', as: admin, body: { runId: runId(), addresses: [email] }, env: { DB } })
    expect(await res.json()).toEqual({ added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 1 })
    expect(removed).toEqual([id])
    expect(service.users.has(email)).toBe(false)
    expect(await rowFor(email)).toBeNull()
  })
})

describe('a sign-in user found with no row', () => {
  it('starts its row with the name and US Chess ID the person signed up with', async () => {
    const admin = await seedAdmin()
    const email = address()
    const id = crypto.randomUUID()
    service.users.set(email, id)
    service.metadata = new Map([[email, { full_name: '  Player Three ', uscf_id: '12345678', role: 'member' }]])
    const res = await send(admin, [email])
    expect(await res.json()).toEqual({ added: 1, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 })
    const row = await rowFor(email)
    expect(row).toMatchObject({ id, full_name: 'Player Three', uscf_id: '12345678', membership_status: 'expired', role: 'member' })
  })

  it('keeps the placeholder when the record holds the placeholder, no name, or a name the profile would refuse', async () => {
    const admin = await seedAdmin()
    for (const meta of [{ full_name: PAST_MEMBER_NAME }, {}, { full_name: '   ' }, { full_name: 'x'.repeat(101) }, { full_name: 7, uscf_id: 'not-an-id' }]) {
      const email = address()
      service.users.set(email, crypto.randomUUID())
      service.metadata = new Map([[email, meta as Record<string, unknown>]])
      expect((await (await send(admin, [email])).json()).added).toBe(1)
      expect(await rowFor(email)).toMatchObject({ full_name: PAST_MEMBER_NAME, uscf_id: null })
    }
  })
})

describe('nothing is logged with an address or the sign-in service\'s words', () => {
  /** Every line written to the console's warnings and errors while `work` runs. */
  async function logged(work: () => Promise<unknown>): Promise<string[]> {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await work()
      return [...warn.mock.calls, ...error.mock.calls].map((args) => args.map((a) => (a instanceof Error ? `${a.message} ${a.stack ?? ''}` : typeof a === 'string' ? a : JSON.stringify(a))).join(' '))
    } finally {
      warn.mockRestore()
      error.mockRestore()
    }
  }

  /** What no line may hold: an address, the one sent, or any of the made-up service's own error words. */
  function expectClean(lines: string[], email: string, { quiet = false } = {}) {
    // A failure is logged, by its code; a clash removed cleanly logs nothing.
    if (!quiet) expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) {
      expect(line).not.toContain('@')
      expect(line).not.toContain(email)
      expect(line).not.toContain(email.split('@')[0])
      for (const words of ['made-up failure', 'network down', 'made-up database failure', 'already been registered']) expect(line).not.toContain(words)
    }
  }

  it('when making the sign-in user answers 500', async () => {
    const admin = await seedAdmin()
    const email = address()
    service.create = 'error'
    expectClean(await logged(() => send(admin, [email])), email)
  })

  it('when making the sign-in user throws', async () => {
    const admin = await seedAdmin()
    const email = address()
    service.create = 'throw'
    expectClean(await logged(() => send(admin, [email])), email)
  })

  it('when finding a sign-in user answers 500', async () => {
    const admin = await seedAdmin()
    const email = address()
    service.users.set(email, crypto.randomUUID())
    service.find = 'error'
    expectClean(await logged(() => send(admin, [email])), email)
  })

  it('when the new row clashes with a row already there', async () => {
    const admin = await seedAdmin()
    const email = address()
    const taken = crypto.randomUUID()
    await seedMember({ id: taken, email: address() })
    service.nextId = taken
    expectClean(await logged(() => send(admin, [email])), email, { quiet: true })
  })

  it('when the row\'s insert and its read both throw', async () => {
    const admin = await seedAdmin()
    const email = address()
    const DB = failing([/INSERT OR IGNORE INTO members/, /SELECT m\.id FROM members m WHERE m\.id/])
    expectClean(await logged(() => invoke(importPost, { method: 'POST', as: admin, body: { runId: runId(), addresses: [email] }, env: { DB } })), email)
  })
})

describe('the placeholder is never typed in as a name', () => {
  it('Admin\'s name change refuses it and leaves the name and the sign-in record alone', async () => {
    const admin = await seedAdmin()
    const who = await seedMember({ id: crypto.randomUUID(), fullName: 'Player Four' })
    const res = await invoke(namePatch, { method: 'PATCH', as: admin, params: { id: who }, body: { fullName: ` ${PAST_MEMBER_NAME} ` } })
    expect(res.status).toBe(400)
    expect(((await env.DB.prepare('SELECT full_name FROM members WHERE id = ?').bind(who).first<{ full_name: string }>())!).full_name).toBe('Player Four')
    expect(renamed).toHaveLength(0)
  })

  it('PATCH /api/me renames the sign-in record when the row is first made in the same save', async () => {
    // A sign-in user with the placeholder in its own record and no member row yet.
    const id = crypto.randomUUID()
    authBehavior.extraMetadata = { full_name: PAST_MEMBER_NAME, role: 'member', club_id: null }
    const res = await invoke(mePatch, { method: 'PATCH', as: id, body: { fullName: 'Player Five' } })
    expect(res.status).toBe(200)
    expect((await res.json<{ member: { full_name: string } }>()).member.full_name).toBe('Player Five')
    expect(renamed.map((r) => r.id)).toEqual([id])
    expect(renamed[0].body).toMatchObject({ user_metadata: { full_name: 'Player Five' } })
  })
})

describe('an imported account and Delete member (decision 95)', () => {
  it('is deleted whole: its row goes, its sign-in user is removed, and the same address can be added again', async () => {
    const admin = await seedAdmin()
    const email = address()
    expect((await (await send(admin, [email])).json()).added).toBe(1)
    const id = service.users.get(email)!
    expect((await rowFor(email))!.id).toBe(id)

    const res = await invoke(memberDelete, { method: 'DELETE', as: admin, params: { id } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, authDeleted: true })
    expect(removed).toEqual([id])
    expect(await rowFor(email)).toBeNull()
    expect(service.users.has(email)).toBe(false)

    // A deleted account is made again if its address is added later, which Help warns of.
    created = []
    expect((await (await send(admin, [email])).json()).added).toBe(1)
    expect(created).toHaveLength(1)
    expect((await rowFor(email))!.id).not.toBe(id)
  })
})
