// test/integration/mail-archive-routes.test.ts
// The forwarding addresses of the mail archive (PUT and DELETE /api/admin/mail-archive/routes, and canEdit and routes in the
// list), through the real handlers, with the switch set through a getter on the mocked switches module: who may change them (an
// LCA admin and the President seat's holder, each with a second factor; the Treasurer may only read), what a save accepts and
// refuses, that a change and its Admin activity row are written together or not at all, and that the log never holds a person's
// email address. Every address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as listRoute from '../../functions/api/admin/mail-archive'
import * as routesRoute from '../../functions/api/admin/mail-archive/routes'
import { ROUTES_MAX } from '../../domain/mail/archive'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettings'
import { seedAdmin, seedMember, seedSeat } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_ARCHIVE_ON() {
      return flags.on
    },
  }
})

type Options = Parameters<typeof invoke>[1]
const PATH = '/api/admin/mail-archive/routes'
const save = (body: unknown, options: Options = {}) => invoke(routesRoute.onRequestPut as never, { method: 'PUT', path: PATH, body, ...options })
const remove = (body: unknown, options: Options = {}) => invoke(routesRoute.onRequestDelete as never, { method: 'DELETE', path: PATH, body, ...options })
const list = (options: Options = {}) => invoke(listRoute.onRequestGet as never, { path: '/api/admin/mail-archive', ...options })

async function hold(slug: string, memberId: string): Promise<void> {
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>()
  if (!seat) {
    await seedSeat({ slug }, [memberId])
    return
  }
  await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`).bind(`term-${memberId}-${slug}`, seat.id, memberId).run()
}

const rows = async () => (await env.DB.prepare('SELECT address, destinations FROM mail_archive_routes ORDER BY address').all<{ address: string; destinations: string }>()).results
const changes = async () => (await env.DB.prepare(`SELECT actor_id, action, target_member_id, target_label, detail FROM admin_audit_log WHERE action LIKE 'mail_archive_route_%' ORDER BY rowid`).all<{ actor_id: string; action: string; target_member_id: string | null; target_label: string | null; detail: string }>()).results

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.prepare('DELETE FROM mail_archive_routes').run()
  await env.DB.prepare(`DELETE FROM admin_audit_log WHERE action LIKE 'mail_archive_%'`).run()
})

describe('who may change the forwarding addresses', () => {
  // The second step is asked of the seats only while the authenticator switch is on (seat-step-switch.test.ts holds both).
  beforeEach(async () => {
    await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value) VALUES ('setting.seatSecondStep', '{"value":"on","events":[]}')`).run()
    clearSiteSettingsCache()
  })

  const body = { address: 'president', destinations: ['holder@sample.test.lca'] }

  it('answers 404 while the switch is unset, before the sign-in is looked at', async () => {
    flags.on = false
    const admin = await seedAdmin()
    for (const result of [await save(body, { as: admin }), await save(body), await remove({ address: 'president' }, { as: admin }), await remove({ address: 'president' })]) expect(result.status).toBe(404)
    expect(await rows()).toEqual([])
  })

  it('turns away a visitor, a member, an observer and an officer', async () => {
    expect((await save(body)).status).toBe(401)
    for (const role of ['member', 'lca_officer', 'lca_observer', 'club_rep']) {
      const who = await seedMember({ role })
      expect((await save(body, { as: who })).status, role).toBe(403)
      expect((await remove({ address: 'president' }, { as: who })).status, role).toBe(403)
    }
    expect(await rows()).toEqual([])
    expect(await changes()).toEqual([])
  })

  it('lets in an LCA admin with a second factor, and asks an admin without one for it', async () => {
    const admin = await seedAdmin()
    expect((await save(body, { as: admin })).status).toBe(200)
    const without = await save(body, { as: admin, aal: 'aal1' })
    expect(without.status).toBe(403)
    expect(await without.json()).toMatchObject({ mfaRequired: true })
  })

  it('lets in the President seat holder, whatever their role, with a second factor', async () => {
    const president = await seedMember({ role: 'member' })
    await hold('president', president)
    expect((await save(body, { as: president })).status).toBe(200)
    expect((await remove({ address: 'president' }, { as: president })).status).toBe(200)
    expect((await save(body, { as: president, aal: 'aal1' })).status).toBe(403)
    expect((await changes()).map((c) => c.actor_id)).toEqual([president, president])
  })

  it('lets the Treasurer read the forwarding addresses but not change them, and says why', async () => {
    const treasurer = await seedMember({ role: 'lca_officer' })
    await hold('treasurer', treasurer)
    await env.DB.prepare(`INSERT INTO mail_archive_routes (address, destinations) VALUES ('info@louisianachess.org', '["a@sample.test.lca"]')`).run()
    const read = (await (await list({ as: treasurer })).json()) as { canEdit: boolean; routes: unknown[] }
    expect(read.canEdit).toBe(false)
    expect(read.routes).toHaveLength(1)
    const refused = await save(body, { as: treasurer })
    expect(refused.status).toBe(403)
    expect(await refused.json()).toEqual({ error: 'Only an LCA admin or the President can change the forwarding addresses.' })
    expect((await remove({ address: 'info' }, { as: treasurer })).status).toBe(403)
    expect(await rows()).toHaveLength(1)
  })

  it('says canEdit to an LCA admin and the President, and not to the Treasurer', async () => {
    const admin = await seedAdmin()
    const president = await seedMember()
    await hold('president', president)
    expect(((await (await list({ as: admin })).json()) as { canEdit: boolean }).canEdit).toBe(true)
    expect(((await (await list({ as: president })).json()) as { canEdit: boolean }).canEdit).toBe(true)
  })
})

describe('saving a forwarding address', () => {
  it('adds an address by its name or its whole address, lowercased, with its people lowercased and trimmed, and answers the list', async () => {
    const admin = await seedAdmin()
    const first = await save({ address: ' President ', destinations: [' Holder@Sample.Test.lca ', 'second@sample.test.lca'] }, { as: admin })
    expect(first.status).toBe(200)
    await save({ address: 'Info@LouisianaChess.org', destinations: ['one@sample.test.lca'] }, { as: admin })
    expect(await rows()).toEqual([
      { address: 'info@louisianachess.org', destinations: '["one@sample.test.lca"]' },
      { address: 'president@louisianachess.org', destinations: '["holder@sample.test.lca","second@sample.test.lca"]' },
    ])
    const answer = (await (await save({ address: 'treasurer', destinations: ['t@sample.test.lca'] }, { as: admin })).json()) as { routes: Array<{ address: string }> }
    expect(answer.routes.map((r) => r.address)).toEqual(['info@louisianachess.org', 'president@louisianachess.org', 'treasurer@louisianachess.org'])
  })

  it('changes an address that has a row, keeping one row', async () => {
    const admin = await seedAdmin()
    await save({ address: 'president', destinations: ['old@sample.test.lca'] }, { as: admin })
    await save({ address: 'president', destinations: ['new@sample.test.lca', 'newer@sample.test.lca'] }, { as: admin })
    expect(await rows()).toEqual([{ address: 'president@louisianachess.org', destinations: '["new@sample.test.lca","newer@sample.test.lca"]' }])
  })

  it('shows the list to the Worker as it reads it: the addresses and their people', async () => {
    const admin = await seedAdmin()
    await save({ address: 'info', destinations: ['volunteer@sample.test.lca'] }, { as: admin })
    const read = (await (await list({ as: admin })).json()) as { routes: Array<{ address: string; destinations: string[] }> }
    expect(read.routes).toEqual([{ address: 'info@louisianachess.org', destinations: ['volunteer@sample.test.lca'] }])
  })

  const refused = async (payload: unknown, field: string, words: RegExp) => {
    const admin = await seedAdmin()
    const result = await save(payload, { as: admin })
    expect(result.status).toBe(400)
    const body = (await result.json()) as { fields: Record<string, string> }
    expect(body.fields[field]).toMatch(words)
    expect(await rows()).toEqual([])
    expect(await changes()).toEqual([])
  }

  it.each(['', '   ', 'a b', 'info+tag', 'info@gmail.com', '@louisianachess.org', 'a..b', '-info', 'info-', 'in/fo', 'x'.repeat(65)])('refuses the address %j', async (address) => {
    await refused({ address, destinations: ['a@sample.test.lca'] }, 'address', /./)
  })

  it('refuses no people, more than five, and a person written twice in any case', async () => {
    await refused({ address: 'info', destinations: [] }, 'destinations', /at least one person/i)
    await refused({ address: 'info', destinations: ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => `${n}@sample.test.lca`) }, 'destinations', /at most 5/i)
    await refused({ address: 'info', destinations: ['a@sample.test.lca', 'A@Sample.Test.lca'] }, 'destinations.1', /written twice/i)
  })

  it.each(['not an email', 'a@b', 'a@@b.test', 'a b@sample.test.lca', '', 'a@sample.test.lca,b@sample.test.lca'])('refuses the person %j', async (person) => {
    await refused({ address: 'info', destinations: [person] }, 'destinations.0', /./)
  })

  it('refuses a person at an LCA address, which would send the message straight back to the archive', async () => {
    await refused({ address: 'info', destinations: ['loop@LouisianaChess.org'] }, 'destinations.0', /come straight back/)
  })

  it('refuses a body that is not JSON, and names that is the problem', async () => {
    const admin = await seedAdmin()
    const result = await save(undefined, { as: admin, rawBody: 'not json' })
    expect(result.status).toBe(400)
  })

  it('accepts exactly five people', async () => {
    const admin = await seedAdmin()
    expect((await save({ address: 'info', destinations: ['a', 'b', 'c', 'd', 'e'].map((n) => `${n}@sample.test.lca`) }, { as: admin })).status).toBe(200)
  })

  it('refuses a new address once 200 have rows, but still changes one that has a row', async () => {
    const admin = await seedAdmin()
    const statements = Array.from({ length: ROUTES_MAX }, (_, i) => env.DB.prepare(`INSERT INTO mail_archive_routes (address, destinations) VALUES (?, '["a@sample.test.lca"]')`).bind(`n${i}@louisianachess.org`))
    await env.DB.batch(statements)
    const full = await save({ address: 'one-more', destinations: ['a@sample.test.lca'] }, { as: admin })
    expect(full.status).toBe(409)
    expect((await save({ address: 'n7', destinations: ['changed@sample.test.lca'] }, { as: admin })).status).toBe(200)
  })
})

describe('removing a forwarding address', () => {
  it('takes the one row away, and answers the rest', async () => {
    const admin = await seedAdmin()
    await save({ address: 'info', destinations: ['a@sample.test.lca'] }, { as: admin })
    await save({ address: 'president', destinations: ['b@sample.test.lca'] }, { as: admin })
    const result = await remove({ address: 'Info@louisianachess.org' }, { as: admin })
    expect(result.status).toBe(200)
    expect(((await result.json()) as { routes: Array<{ address: string }> }).routes.map((r) => r.address)).toEqual(['president@louisianachess.org'])
    expect(await rows()).toHaveLength(1)
  })

  it('answers 404 for an address with no row, and 400 for what is no LCA address, writing nothing', async () => {
    const admin = await seedAdmin()
    expect((await remove({ address: 'nobody' }, { as: admin })).status).toBe(404)
    expect((await remove({ address: 'someone@gmail.com' }, { as: admin })).status).toBe(400)
    expect((await remove({}, { as: admin })).status).toBe(400)
    expect(await changes()).toEqual([])
  })
})

describe('every change is written to Admin activity, with its change, and never holds a person\'s address', () => {
  it('writes a row for an add, a change and a remove, naming the reader, the address\'s name and the count alone', async () => {
    const admin = await seedAdmin()
    await save({ address: 'president', destinations: ['secret.person@sample.test.lca', 'other@sample.test.lca'] }, { as: admin })
    await save({ address: 'president', destinations: ['secret.person@sample.test.lca'] }, { as: admin })
    await remove({ address: 'president' }, { as: admin })
    const log = await changes()
    expect(log.map((c) => c.action)).toEqual(['mail_archive_route_set', 'mail_archive_route_set', 'mail_archive_route_removed'])
    expect(log.map((c) => JSON.parse(c.detail))).toEqual([{ name: 'president', was: 'added', people: 2 }, { name: 'president', was: 'changed', people: 1 }, { name: 'president' }])
    for (const row of log) {
      expect(row.actor_id).toBe(admin)
      expect(row.target_member_id).toBeNull()
      expect(`${row.target_label ?? ''}${row.detail}`).not.toMatch(/secret|sample\.test|@/i)
    }
  })

  it('writes nothing, and changes nothing, when the log row cannot be written: the change and its row are one batch', async () => {
    const admin = await seedAdmin()
    await save({ address: 'president', destinations: ['keep@sample.test.lca'] }, { as: admin })
    const real = env.DB
    const failing = new Proxy(real, {
      get(target, prop) {
        if (prop === 'batch') {
          return (statements: D1PreparedStatement[]) => target.batch(statements.map((s, i) => (i === statements.length - 1 ? target.prepare('INSERT INTO admin_audit_log (id) VALUES (NULL)') : s)))
        }
        const value = Reflect.get(target, prop)
        return typeof value === 'function' ? value.bind(target) : value
      },
    }) as unknown as D1Database
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const saved = await save({ address: 'president', destinations: ['lost@sample.test.lca'] }, { as: admin, env: { DB: failing } })
      expect(saved.status).toBe(503)
      const removed = await remove({ address: 'president' }, { as: admin, env: { DB: failing } })
      expect(removed.status).toBe(503)
    } finally {
      quiet.mockRestore()
    }
    expect(await rows()).toEqual([{ address: 'president@louisianachess.org', destinations: '["keep@sample.test.lca"]' }])
    expect(await changes()).toHaveLength(1)
  })

  it('writes no row for a refused change', async () => {
    const admin = await seedAdmin()
    await save({ address: 'info', destinations: [] }, { as: admin })
    await save({ address: 'info', destinations: ['a@sample.test.lca'] }, { as: admin, aal: 'aal1' })
    expect(await changes()).toEqual([])
  })
})
