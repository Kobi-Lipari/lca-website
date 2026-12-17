// test/integration/mail-archive-remove.test.ts
// Removing one message from the mail archive (DELETE /api/admin/mail-archive/:id), through the real handler, with the switch set
// through a getter on the mocked switches module: only an LCA admin with a second factor may (not the President seat, not the
// Treasurer seat), a reason of 10 to 500 characters is required, the file and the row are both deleted, the one Admin activity
// row holds the message's id, the reason and who and nothing of the message, the record is written before anything is deleted
// (nothing is deleted when it cannot be), a failure part way can be tried again, and no other key is ever asked of the bucket.
// Every name, address and word is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema } from '../../domain/contracts'
import { archiveKey } from '../../domain/mail/archive'
import * as listRoute from '../../functions/api/admin/mail-archive'
import * as messageRoute from '../../functions/api/admin/mail-archive/[id]'
import * as downloadRoute from '../../functions/api/admin/mail-archive/[id]/download'
import type { Env } from '../../functions/types'
import { PLAIN } from '../unit/fixtures/mail/emails'
import { seedAdmin, seedMember, seedSeat } from './factories'
import { expectContract, invoke, resetHarness } from './harness'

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

const bucket = (env as unknown as Env).MAIL_ARCHIVE!
const idOf = (n: number) => n.toString(16).padStart(32, '0')
const REASON = 'A legal request to remove it'
type Options = Parameters<typeof invoke>[1]

async function seedMail(n: number, extra: { subject?: string; key?: string | null; file?: boolean } = {}): Promise<{ id: string; key: string | null }> {
  const id = idOf(n)
  const receivedAt = '2026-12-10 15:00:00'
  const key = extra.key === undefined ? archiveKey(id, new Date('2026-12-10T15:00:00Z')) : extra.key
  if (key && extra.key === undefined && extra.file !== false) await bucket.put(key, PLAIN)
  await env.DB.prepare(
    `INSERT INTO mail_archive (id, received_at, direction, envelope_from, envelope_to, header_from, subject, size, snippet, r2_key, forward_status, search_text)
     VALUES (?, ?, 'in', 'bounce@sample.test.lca', 'info@louisianachess.org', 'Pat Example <pat@sample.test.lca>', ?, 100, 'Secret snippet words', ?, 'forwarded', 'Secret searchable words')`,
  ).bind(id, receivedAt, extra.subject ?? 'Secret subject words', key).run()
  return { id, key }
}

async function hold(slug: string, memberId: string): Promise<void> {
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>()
  if (!seat) {
    await seedSeat({ slug }, [memberId])
    return
  }
  await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`).bind(`term-${memberId}-${slug}`, seat.id, memberId).run()
}

const remove = (id: string, body: unknown = { reason: REASON }, options: Options = {}) =>
  invoke(messageRoute.onRequestDelete as never, { method: 'DELETE', path: `/api/admin/mail-archive/${id}`, params: { id }, body, ...options })
const rowsLeft = async () => (await env.DB.prepare('SELECT id FROM mail_archive ORDER BY id').all<{ id: string }>()).results.map((r) => r.id)
const filesLeft = async () => (await bucket.list()).objects.map((o) => o.key).sort()
const removals = async () =>
  (await env.DB.prepare(`SELECT actor_id, actor_email, action, target_member_id, target_label, detail FROM admin_audit_log WHERE action = 'mail_archive_removed' ORDER BY rowid`).all<{ actor_id: string; actor_email: string; action: string; target_member_id: string | null; target_label: string | null; detail: string }>()).results
const allLogRows = async () => (await env.DB.prepare(`SELECT action FROM admin_audit_log WHERE action LIKE 'mail_archive_%'`).all()).results

/** A database whose statements that match fail, so a failure part way through a remove can be made. */
function failingDb(matches: (sql: string) => boolean): D1Database {
  return new Proxy(env.DB, {
    get(target, prop) {
      if (prop !== 'prepare') return Reflect.get(target, prop).bind?.(target) ?? Reflect.get(target, prop)
      return (sql: string) => {
        if (matches(sql)) throw new Error('database down')
        return target.prepare(sql)
      }
    },
  }) as unknown as D1Database
}

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.prepare('DELETE FROM mail_archive').run()
  await env.DB.prepare('DELETE FROM mail_archive_routes').run()
  await env.DB.prepare(`DELETE FROM admin_audit_log WHERE action LIKE 'mail_archive_%'`).run()
  const { objects } = await bucket.list()
  if (objects.length) await bucket.delete(objects.map((o) => o.key))
})

describe('who may remove a message', () => {
  it('answers 404 while the switch is unset, before the sign-in is looked at', async () => {
    flags.on = false
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    for (const result of [await remove(id, undefined, { as: admin }), await remove(id, undefined)]) {
      expect(result.status).toBe(404)
      expect(await result.json()).toEqual({ error: 'Not found' })
    }
    expect(await rowsLeft()).toEqual([id])
    expect(await filesLeft()).toHaveLength(1)
  })

  it('turns away a visitor, a member, an officer, an observer and a club rep, and removes nothing', async () => {
    const { id } = await seedMail(1)
    expect((await remove(id)).status).toBe(401)
    for (const role of ['member', 'lca_officer', 'lca_observer', 'club_rep', 'tournament_director', 'lca_auditor']) {
      const who = await seedMember({ role })
      expect((await remove(id, { reason: REASON }, { as: who })).status, role).toBe(403)
    }
    expect(await rowsLeft()).toEqual([id])
    expect(await filesLeft()).toHaveLength(1)
    expect(await allLogRows()).toEqual([])
  })

  it('turns away the President seat holder and the Treasurer seat holder, who may read, and says only an LCA admin may', async () => {
    const { id } = await seedMail(1)
    const president = await seedMember({ role: 'member' })
    await hold('president', president)
    const treasurer = await seedMember({ role: 'lca_officer' })
    await hold('treasurer', treasurer)
    for (const who of [president, treasurer]) {
      const refused = await remove(id, { reason: REASON }, { as: who })
      expect(refused.status).toBe(403)
      expect(await refused.json()).toEqual({ error: 'Only an LCA admin can remove a message from the mail archive.' })
    }
    expect(await rowsLeft()).toEqual([id])
    expect(await filesLeft()).toHaveLength(1)
    expect(await allLogRows()).toEqual([])
  })

  it('asks an LCA admin without a second factor for it, and removes nothing', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    const without = await remove(id, { reason: REASON }, { as: admin, aal: 'aal1' })
    expect(without.status).toBe(403)
    expect(await without.json()).toMatchObject({ mfaRequired: true })
    expect(await rowsLeft()).toEqual([id])
    expect(await allLogRows()).toEqual([])
  })

  it('lets in an LCA admin with a second factor', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    expect((await remove(id, { reason: REASON }, { as: admin })).status).toBe(200)
  })
})

describe('the reason', () => {
  it('is required, at least 10 characters once trimmed, and at most 500, and nothing is deleted or logged without one', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    const bad: unknown[] = [{}, { reason: '' }, { reason: '         ' }, { reason: 'too short' }, { reason: '   nine chr   ' }, { reason: 10 }, { reason: null }, { reason: 'x'.repeat(501) }]
    for (const body of bad) {
      const result = await remove(id, body, { as: admin })
      expect(result.status, JSON.stringify(body)).toBe(400)
    }
    for (const rawBody of ['', 'not json', '[]', 'null']) {
      const result = await invoke(messageRoute.onRequestDelete as never, { method: 'DELETE', path: `/api/admin/mail-archive/${id}`, params: { id }, rawBody, as: admin })
      expect(result.status, rawBody).toBe(400)
    }
    expect(await rowsLeft()).toEqual([id])
    expect(await filesLeft()).toHaveLength(1)
    expect(await allLogRows()).toEqual([])
  })

  it('says in words what is wrong, as the other saves do', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    const refused = await remove(id, { reason: 'too short' }, { as: admin })
    const body = await expectContract(refused, fieldErrorBodySchema)
    expect(body.fields.reason).toBe('Write why the message is being removed, at least 10 characters.')
    const long = await expectContract(await remove(id, { reason: 'x'.repeat(501) }, { as: admin }), fieldErrorBodySchema)
    expect(long.fields.reason).toBe('Keep the reason to 500 characters or fewer.')
  })

  it('takes exactly 10 and exactly 500 characters, trimmed', async () => {
    const admin = await seedAdmin()
    const first = await seedMail(1)
    const second = await seedMail(2)
    expect((await remove(first.id, { reason: '  tenchars!!  ' }, { as: admin })).status).toBe(200)
    expect((await remove(second.id, { reason: 'y'.repeat(500) }, { as: admin })).status).toBe(200)
    expect((await removals()).map((r) => JSON.parse(r.detail).reason)).toEqual(['tenchars!!', 'y'.repeat(500)])
  })
})

describe('removing', () => {
  it('deletes the file and the row, answers its contract, and leaves every other message and file alone', async () => {
    const admin = await seedAdmin()
    const gone = await seedMail(1)
    const kept = await seedMail(2)
    const result = await remove(gone.id, { reason: REASON }, { as: admin })
    expect(result.status).toBe(200)
    expect(await expectContract(result, contracts['admin/mail-archive/[id]'].DELETE.response)).toEqual({ removed: true })
    expect(await rowsLeft()).toEqual([kept.id])
    expect(await filesLeft()).toEqual([kept.key])
    expect(await bucket.get(gone.key!)).toBeNull()
  })

  it('makes the message gone from every read: the list, the message, the download, and a second remove', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    await remove(id, { reason: REASON }, { as: admin })
    const listed = (await (await invoke(listRoute.onRequestGet as never, { as: admin, path: '/api/admin/mail-archive' })).json()) as { total: number }
    expect(listed.total).toBe(0)
    expect((await invoke(messageRoute.onRequestGet as never, { as: admin, path: `/api/admin/mail-archive/${id}`, params: { id } })).status).toBe(404)
    expect((await invoke(downloadRoute.onRequestGet as never, { as: admin, path: `/api/admin/mail-archive/${id}/download`, params: { id } })).status).toBe(404)
    expect((await remove(id, { reason: REASON }, { as: admin })).status).toBe(404)
  })

  it('answers 404 for an id no row has and for ids of the wrong shape, and writes nothing', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(255)
    for (const bad of [idOf(999), 'short', 'G'.repeat(32), '../../etc/passwd', idOf(255).toUpperCase(), `${idOf(1)}0`, '%2e%2e']) {
      expect((await remove(bad, { reason: REASON }, { as: admin })).status, bad).toBe(404)
    }
    expect(await rowsLeft()).toEqual([id])
    expect(await allLogRows()).toEqual([])
  })

  it('removes a row with no file without asking the bucket, and a row with no bucket bound only when it has no file', async () => {
    const admin = await seedAdmin()
    const noKey = await seedMail(1, { key: null })
    expect((await remove(noKey.id, { reason: REASON }, { as: admin, env: { MAIL_ARCHIVE: undefined } })).status).toBe(200)
    expect(await rowsLeft()).toEqual([])
  })

  it('answers 503 and touches nothing when the row has a file and the site has no bucket bound', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    const result = await remove(id, { reason: REASON }, { as: admin, env: { MAIL_ARCHIVE: undefined } })
    expect(result.status).toBe(503)
    expect(await rowsLeft()).toEqual([id])
    expect(await filesLeft()).toHaveLength(1)
    expect(await allLogRows()).toEqual([])
  })

  it('never asks the bucket to delete a key that is not the archive own, whatever a row holds, and still removes the row', async () => {
    const admin = await seedAdmin()
    await bucket.put('scans/some-photo/1', 'a scoresheet photo, not mail')
    const deletes: string[] = []
    const spied = new Proxy(bucket, { get: (target, prop) => (prop === 'delete' ? async (key: string) => { deletes.push(String(key)); return target.delete(key) } : Reflect.get(target, prop).bind?.(target) ?? Reflect.get(target, prop)) }) as unknown as R2Bucket
    for (const [n, key] of [[1, 'scans/some-photo/1'], [2, '../mail/2026/12/x.eml'], [3, `mail/2026/12/${idOf(3)}.eml/`], [4, '']] as const) {
      const { id } = await seedMail(n, { key })
      expect((await remove(id, { reason: REASON }, { as: admin, env: { MAIL_ARCHIVE: spied } })).status).toBe(200)
    }
    expect(deletes).toEqual([])
    expect(await rowsLeft()).toEqual([])
    expect(await filesLeft()).toEqual(['scans/some-photo/1'])
  })

  it('removes a row whose file is already gone', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1, { file: false })
    expect((await remove(id, { reason: REASON }, { as: admin })).status).toBe(200)
    expect(await rowsLeft()).toEqual([])
  })
})

describe('the record', () => {
  it('is one Admin activity row naming who, the message id and the reason, and nothing of the message', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1, { subject: 'Secret subject words' })
    await remove(id, { reason: `  ${REASON}  ` }, { as: admin })
    const rows = await removals()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: admin, action: 'mail_archive_removed', target_member_id: null, target_label: null })
    expect(rows[0].actor_email).toEqual(expect.stringContaining('@'))
    expect(JSON.parse(rows[0].detail)).toEqual({ id, reason: REASON })
    const everything = `${rows[0].target_label ?? ''}${rows[0].detail}`
    expect(everything).not.toMatch(/secret|pat@|sample\.test|louisianachess|bounce|example|snippet|searchable/i)
  })

  it('is written for a remove and for no refused one', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    await remove(id, { reason: 'short' }, { as: admin })
    await remove(id, { reason: REASON }, { as: await seedMember() })
    await remove(idOf(404), { reason: REASON }, { as: admin })
    expect(await removals()).toEqual([])
    await remove(id, { reason: REASON }, { as: admin })
    expect(await removals()).toHaveLength(1)
  })

  it('is written before anything is deleted: when it cannot be written, answers 503 and the file and the row stay', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const result = await remove(id, { reason: REASON }, { as: admin, env: { DB: failingDb((sql) => sql.includes('INSERT INTO admin_audit_log')) } })
      expect(result.status).toBe(503)
      expect(await result.json()).toEqual({ error: 'This removal could not be recorded, so nothing was removed. Try again.' })
    } finally {
      quiet.mockRestore()
    }
    expect(await rowsLeft()).toEqual([id])
    expect(await filesLeft()).toHaveLength(1)
    expect(await removals()).toEqual([])
  })
})

describe('a failure part way', () => {
  it('answers 503 when the file cannot be deleted, keeps the row, and a second try finishes it', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    let fail = true
    const flaky = new Proxy(bucket, { get: (target, prop) => (prop === 'delete' ? async (key: string) => { if (fail) throw new Error('bucket down'); return target.delete(key) } : Reflect.get(target, prop).bind?.(target) ?? Reflect.get(target, prop)) }) as unknown as R2Bucket
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const first = await remove(id, { reason: REASON }, { as: admin, env: { MAIL_ARCHIVE: flaky } })
      expect(first.status).toBe(503)
      expect(await first.json()).toEqual({ error: 'The message could not be fully removed. Try again.' })
      expect(await rowsLeft()).toEqual([id])
      expect(await filesLeft()).toHaveLength(1)
      fail = false
      expect((await remove(id, { reason: REASON }, { as: admin, env: { MAIL_ARCHIVE: flaky } })).status).toBe(200)
    } finally {
      quiet.mockRestore()
    }
    expect(await rowsLeft()).toEqual([])
    expect(await filesLeft()).toEqual([])
    // Each try was recorded, so a record exists for every time a delete was attempted.
    expect(await removals()).toHaveLength(2)
  })

  it('answers 503 when the row cannot be deleted after the file was, and a second try finishes it', async () => {
    const admin = await seedAdmin()
    const { id } = await seedMail(1)
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const first = await remove(id, { reason: REASON }, { as: admin, env: { DB: failingDb((sql) => sql.startsWith('DELETE FROM mail_archive')) } })
      expect(first.status).toBe(503)
      expect(await rowsLeft()).toEqual([id])
      expect(await filesLeft()).toEqual([])
      expect((await remove(id, { reason: REASON }, { as: admin })).status).toBe(200)
    } finally {
      quiet.mockRestore()
    }
    expect(await rowsLeft()).toEqual([])
    expect(await removals()).toHaveLength(2)
  })
})

describe('its contract', () => {
  it('takes a reason of 10 to 500 characters and answers removed, and its refusals keep the error body', async () => {
    const request = contracts['admin/mail-archive/[id]'].DELETE.request
    expect(request.safeParse({ reason: 'ten chars!!' }).success).toBe(true)
    expect(request.safeParse({ reason: 'nine char' }).success).toBe(false)
    expect(request.safeParse({ reason: 'x'.repeat(501) }).success).toBe(false)
    expect(request.safeParse({}).success).toBe(false)
    const answer = contracts['admin/mail-archive/[id]'].DELETE.response
    expect(answer.safeParse({ removed: true }).success).toBe(true)
    expect(answer.safeParse({ removed: false }).success).toBe(false)
    expect(answer.safeParse({ removed: true, message: 'x' }).success).toBe(false)
    const { id } = await seedMail(1)
    await expectContract(await remove(id, { reason: REASON }, { as: await seedMember() }), errorBodySchema)
    await expectContract(await remove(idOf(404), { reason: REASON }, { as: await seedAdmin() }), errorBodySchema)
  })
})
