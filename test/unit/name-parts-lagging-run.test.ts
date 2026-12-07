// test/unit/name-parts-lagging-run.test.ts
//
// Every path that writes a member's name is live with every switch off, and
// each reads or writes migration 0087's first and last name columns. Run
// here on a real SQLite database built from every migration before 0087, as
// production would stand if the site's build reached it before the migration
// run: a first sign-in, PATCH /api/me, the admin's name fix, and a parent's
// add and edit of a child each write the name as one line, as before 0087,
// with the one log line that names no one; a parent's list of children, a
// child's page and a parent's delete of a child read the whole row and
// write no such line. On a database built from
// every migration the same paths store the parts and write no such line.
//
// The handlers are called with a small D1 over node:sqlite; the sign-ins and
// the sign-in service are stood in for, since none is what is tested. Every
// person and address is made up.
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { migrationFiles, openMigratedDb } from './helpers/sqlite'

const caller = vi.hoisted(() => ({ metadata: {} as Record<string, unknown> }))

vi.mock('../../functions/utils/auth', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/auth')>()
  return {
    ...real,
    requireAdmin: async () => ({ member: { id: 'example-admin', email: 'admin.sample@example.org', role: 'lca_admin' } }),
    requireUser: async () => ({ id: 'new-one', email: 'new.one@example.org', user_metadata: caller.metadata }),
    requireAuthedMember: async () => ({
      member: { id: 'player-one', email: 'player.one@example.org', role: 'member', club_id: null, guardian_id: null },
    }),
  }
})
vi.mock('../../functions/utils/supabase', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/supabase')>()
  return { ...real, syncSupabaseUserFullName: async () => {}, syncSupabaseUserMetadata: async () => {}, deleteSupabaseUser: async () => false }
})

const { NAME_PARTS_LAGGING_LOG } = await import('../../functions/utils/admin/members')
const { onRequestPost: mePost, onRequestPatch: mePatch } = await import('../../functions/api/me')
const { onRequestPatch: namePatch } = await import('../../functions/api/admin/members/[id]/name')
const { onRequestPost: childrenPost } = await import('../../functions/api/me/children')
const { onRequestPatch: childPatch, onRequestDelete: childDelete, onRequestGet: childGet } = await import('../../functions/api/me/children/[id]')
const { onRequestGet: childrenGet } = await import('../../functions/api/me/children')

afterEach(() => {
  vi.restoreAllMocks()
  caller.metadata = {}
})

const BEFORE_0087 = migrationFiles().filter((f) => f < '0087')
const EVERY = migrationFiles()

/** A D1 over a node:sqlite database: prepare, bind, first, all, run and a batch that runs as one transaction. */
function d1Over(db: DatabaseSync): D1Database {
  const plain = (row: unknown) => (row ? { ...(row as Record<string, unknown>) } : null)
  const statement = (sql: string, args: SQLInputValue[] = []) => ({
    bind: (...values: SQLInputValue[]) => statement(sql, values),
    first: async (column?: string) => {
      const row = plain(db.prepare(sql).get(...args))
      return column === undefined ? row : row?.[column] ?? null
    },
    all: async () => ({ results: db.prepare(sql).all(...args).map(plain), success: true, meta: {} }),
    run: async () => ({ success: true, meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  })
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: Array<ReturnType<typeof statement>>) => {
      db.exec('BEGIN')
      try {
        const out = []
        for (const s of statements) out.push(await s.run())
        db.exec('COMMIT')
        return out
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    },
  } as unknown as D1Database
}

/** A database with a made up member and the member's child profile, never used. */
function database(files: string[]): DatabaseSync {
  return openMigratedDb({
    files,
    extra: `
      INSERT INTO members (id, email, full_name, role) VALUES ('example-admin', 'admin.sample@example.org', 'Admin Sample', 'lca_admin');
      INSERT INTO members (id, email, full_name) VALUES ('player-one', 'player.one@example.org', 'Player One');
      INSERT INTO members (id, email, full_name, guardian_id) VALUES ('player-two', 'player.one@example.org', 'Player Two', 'player-one');
    `,
  })
}

/** Calls a handler as Pages would, with the database and the address part given. */
async function call(handler: PagesFunction<never>, db: DatabaseSync, init: { method: string; id?: string; body?: unknown }): Promise<Response> {
  const request = new Request('https://lca-website.pages.dev/api/test', {
    method: init.method,
    headers: init.body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  return handler({
    request, env: { DB: d1Over(db) }, params: init.id === undefined ? {} : { id: init.id }, data: {}, functionPath: '/api/test',
    waitUntil: () => {}, passThroughOnException: () => {}, next: async () => new Response(null, { status: 404 }),
  } as unknown as Parameters<PagesFunction<never>>[0])
}
const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {})
const lines = (warn: ReturnType<typeof quiet>) => warn.mock.calls.map(([line]) => line)
const fullName = (db: DatabaseSync, id: string) => (db.prepare('SELECT full_name FROM members WHERE id = ?').get(id) as { full_name: string }).full_name

describe('a missing column, as an insert names it', () => {
  it('is read as a missing column, as a select names it', async () => {
    const { isMissingTableOrColumn } = await import('../../functions/utils/clubs/migrationLag')
    expect(isMissingTableOrColumn(new Error('table members has no column named first_name'))).toBe(true)
    expect(isMissingTableOrColumn(new Error('D1_ERROR: table members has no column named name_check: SQLITE_ERROR'))).toBe(true)
    expect(isMissingTableOrColumn(new Error('members: name_check not allowed'))).toBe(false)
  })
})

describe('on a database built before 0087', () => {
  it('a first sign-in makes the row with the name as one line', async () => {
    const db = database(BEFORE_0087)
    const warn = quiet()
    caller.metadata = { full_name: 'Sample, Ava', first_name: 'Ava', last_name: 'Sample' }
    expect((await call(mePost, db, { method: 'POST' })).status).toBe(201)
    expect(fullName(db, 'new-one')).toBe('Ava Sample')
    expect(lines(warn)).toEqual([NAME_PARTS_LAGGING_LOG])
  })

  it('PATCH /api/me saves the name as one line, from parts or from one line', async () => {
    const db = database(BEFORE_0087)
    caller.metadata = { full_name: 'New One' }
    await call(mePost, db, { method: 'POST' })
    const warn = quiet()
    expect((await call(mePatch, db, { method: 'PATCH', body: { firstName: 'Ava', lastName: 'de la Sample' } })).status).toBe(200)
    expect(fullName(db, 'new-one')).toBe('Ava de la Sample')
    expect((await call(mePatch, db, { method: 'PATCH', body: { fullName: 'Sample, Ben' } })).status).toBe(200)
    expect(fullName(db, 'new-one')).toBe('Sample, Ben')
    expect(lines(warn)).toEqual([NAME_PARTS_LAGGING_LOG, NAME_PARTS_LAGGING_LOG])
  })

  it("the admin's name fix saves the name as one line", async () => {
    const db = database(BEFORE_0087)
    const warn = quiet()
    expect((await call(namePatch, db, { method: 'PATCH', id: 'player-one', body: { firstName: 'Cara', lastName: 'Sample' } })).status).toBe(200)
    expect(fullName(db, 'player-one')).toBe('Cara Sample')
    expect(lines(warn)).toEqual([NAME_PARTS_LAGGING_LOG])
  })

  it("a parent's add and edit of a child save the name as one line", async () => {
    const db = database(BEFORE_0087)
    const warn = quiet()
    expect((await call(childrenPost, db, { method: 'POST', body: { firstName: 'Dana', lastName: 'Sample' } })).status).toBe(201)
    const added = db.prepare("SELECT id, full_name FROM members WHERE guardian_id = 'player-one' AND id != 'player-two'").get() as { id: string; full_name: string }
    expect(added.full_name).toBe('Dana Sample')
    expect((await call(childPatch, db, { method: 'PATCH', id: 'player-two', body: { firstName: 'Eli', lastName: 'Sample' } })).status).toBe(200)
    expect(fullName(db, 'player-two')).toBe('Eli Sample')
    // The edit reads the parts and writes them, and each falls back once.
    expect(lines(warn)).toEqual([NAME_PARTS_LAGGING_LOG, NAME_PARTS_LAGGING_LOG, NAME_PARTS_LAGGING_LOG])
  })

  it("a parent's list of children and a child's page answer with no parts, and write no line", async () => {
    const db = database(BEFORE_0087)
    const warn = quiet()
    const list = await call(childrenGet, db, { method: 'GET' })
    expect(list.status).toBe(200)
    const { children } = (await list.json()) as { children: Array<Record<string, unknown>> }
    expect(children).toEqual([expect.objectContaining({ id: 'player-two', full_name: 'Player Two', first_name: null, last_name: null })])
    const page = await call(childGet, db, { method: 'GET', id: 'player-two' })
    expect(page.status).toBe(200)
    expect(((await page.json()) as { child: Record<string, unknown> }).child).toMatchObject({ full_name: 'Player Two', first_name: null, last_name: null })
    expect(lines(warn)).not.toContain(NAME_PARTS_LAGGING_LOG)
  })

  it("a parent's delete of a child reads no name part", async () => {
    const db = database(BEFORE_0087)
    const warn = quiet()
    expect((await call(childDelete, db, { method: 'DELETE', id: 'player-two' })).status).toBe(200)
    expect(lines(warn)).not.toContain(NAME_PARTS_LAGGING_LOG)
  })
})

describe('on a database built from every migration', () => {
  it('the same paths store the parts and write no such line', async () => {
    const db = database(EVERY)
    const warn = quiet()
    caller.metadata = { full_name: 'Ava Sample', first_name: 'Ava', last_name: 'Sample' }
    await call(mePost, db, { method: 'POST' })
    await call(mePatch, db, { method: 'PATCH', body: { firstName: 'Ava', lastName: 'de la Sample' } })
    await call(namePatch, db, { method: 'PATCH', id: 'player-one', body: { fullName: 'Sample, Cara' } })
    await call(childrenPost, db, { method: 'POST', body: { firstName: 'Dana', lastName: 'Sample' } })
    await call(childPatch, db, { method: 'PATCH', id: 'player-two', body: { firstName: 'Eli', lastName: 'Sample' } })
    expect(lines(warn)).not.toContain(NAME_PARTS_LAGGING_LOG)
    const parts = db.prepare("SELECT id, full_name, first_name, last_name, name_check FROM members WHERE id IN ('new-one', 'player-one', 'player-two') ORDER BY id").all()
    expect(parts).toEqual([
      { id: 'new-one', full_name: 'Ava de la Sample', first_name: 'Ava', last_name: 'de la Sample', name_check: 'confirmed' },
      { id: 'player-one', full_name: 'Sample, Cara', first_name: 'Cara', last_name: 'Sample', name_check: 'auto' },
      { id: 'player-two', full_name: 'Eli Sample', first_name: 'Eli', last_name: 'Sample', name_check: 'confirmed' },
    ])
  })
})
