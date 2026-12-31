// test/integration/mail-archive.test.ts
// The mail archive's routes through the real handlers (functions/api/admin/mail-archive*), with the switch set through a getter
// on the mocked switches module: who may read (an LCA admin, the President seat's holder and the Treasurer seat's holder, each with a
// second factor, and no one else), the 404 while the switch is unset, the filters, the 25 to a page, one message's text from its
// stored file, the download's headers, the Admin activity row written for every read (and the read refused when it cannot be
// written), 404 for an unknown or malformed id, and no question to the bucket for a key that is not the archive's own. Every
// name, address and word is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../domain/contracts'
import { archiveKey } from '../../domain/mail/archive'
import * as listRoute from '../../functions/api/admin/mail-archive'
import * as messageRoute from '../../functions/api/admin/mail-archive/[id]'
import * as downloadRoute from '../../functions/api/admin/mail-archive/[id]/download'
import * as attachmentRoute from '../../functions/api/admin/mail-archive/[id]/attachment/[index]'
import type { Env } from '../../functions/types'
import { BROKEN_HEADERS, HTML_ONLY, HTML_PAGE_BYTES, PLAIN, SNEAKY, TEXT_FILE_BYTES, TWO_ATTACHMENTS, WITH_ATTACHMENT } from '../unit/fixtures/mail/emails'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettings'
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

interface SeedRow {
  n: number
  receivedAt?: string
  from?: string
  to?: string
  headerFrom?: string | null
  headerTo?: string | null
  headerCc?: string | null
  subject?: string | null
  snippet?: string
  size?: number
  attachments?: number
  key?: string | null
  forward?: string
  file?: string | null
  /** The text kept for searching (migration 0112); '' is a row filed before it. */
  searchText?: string
  /** 1 when the Worker flagged it as likely junk. */
  junk?: number
}

/** One row, and its file in the bucket when it has one. The key is the archive's own unless a test names another. */
async function seedMail(row: SeedRow): Promise<string> {
  const id = idOf(row.n)
  const receivedAt = row.receivedAt ?? '2026-12-10 15:00:00'
  const key = row.key === undefined ? archiveKey(id, new Date(`${receivedAt.replace(' ', 'T')}Z`)) : row.key
  if (row.file !== null && key && row.key === undefined) await bucket.put(key, row.file ?? PLAIN)
  await env.DB.prepare(
    `INSERT INTO mail_archive (id, received_at, direction, envelope_from, envelope_to, header_from, header_to, header_cc, subject, size, has_attachments, snippet, r2_key, forward_status, search_text, likely_junk)
     VALUES (?, ?, 'in', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, receivedAt, row.from ?? 'sender@sample.test.lca', row.to ?? 'info@louisianachess.org', row.headerFrom ?? null, row.headerTo ?? null, row.headerCc ?? null,
      row.subject === undefined ? `Subject ${row.n}` : row.subject, row.size ?? 1200, row.attachments ?? 0, row.snippet ?? `Words of message ${row.n}`, key, row.forward ?? 'forwarded', row.searchText ?? '', row.junk ?? 0)
    .run()
  return id
}

/** Gives a member a current term on the seat with this link name, adding the seat when the database has none. */
async function hold(slug: string, memberId: string): Promise<void> {
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>()
  if (!seat) {
    await seedSeat({ slug }, [memberId])
    return
  }
  await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
    .bind(`term-${memberId}-${slug}`, seat.id, memberId).run()
}

const list = (query = '', options: Parameters<typeof invoke>[1] = {}) => invoke(listRoute.onRequestGet as never, { path: `/api/admin/mail-archive${query}`, ...options })
const read = (id: string, options: Parameters<typeof invoke>[1] = {}) => invoke(messageRoute.onRequestGet as never, { path: `/api/admin/mail-archive/${id}`, params: { id }, ...options })
const download = (id: string, options: Parameters<typeof invoke>[1] = {}) => invoke(downloadRoute.onRequestGet as never, { path: `/api/admin/mail-archive/${id}/download`, params: { id }, ...options })
const attachment = (id: string, index: string | number, options: Parameters<typeof invoke>[1] = {}) =>
  invoke(attachmentRoute.onRequestGet as never, { path: `/api/admin/mail-archive/${id}/attachment/${index}`, params: { id, index: String(index) }, ...options })

const reads = async () => (await env.DB.prepare(`SELECT actor_id, action, target_member_id, target_label, detail FROM admin_audit_log WHERE action LIKE 'mail_archive_%' ORDER BY rowid`).all<{ actor_id: string; action: string; target_member_id: string | null; target_label: string | null; detail: string }>()).results

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.prepare('DELETE FROM mail_archive').run()
  await env.DB.prepare('DELETE FROM mail_archive_routes').run()
  await env.DB.prepare(`DELETE FROM admin_audit_log WHERE action LIKE 'mail_archive_%'`).run()
  const { objects } = await bucket.list()
  if (objects.length) await bucket.delete(objects.map((o) => o.key))
})

describe('the switch', () => {
  it('answers 404 to every route while it is unset, before the sign-in is looked at', async () => {
    flags.on = false
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1 })
    for (const result of [await list('', { as: admin }), await list(''), await read(id, { as: admin }), await read(id), await download(id, { as: admin }), await download(id), await attachment(id, 0, { as: admin }), await attachment(id, 0)]) {
      expect(result.status).toBe(404)
      expect(await result.json()).toEqual({ error: 'Not found' })
    }
    expect(await reads()).toEqual([])
  })
})

describe('who may read', () => {
  // The second step is asked of the seats only while the authenticator switch is on (seat-step-switch.test.ts holds both).
  beforeEach(async () => {
    await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value) VALUES ('setting.seatSecondStep', '{"value":"on","events":[]}')`).run()
    clearSiteSettingsCache()
  })

  it('turns away a visitor who is not signed in', async () => {
    const id = await seedMail({ n: 1 })
    expect((await list('')).status).toBe(401)
    expect((await read(id)).status).toBe(401)
    expect((await download(id)).status).toBe(401)
    expect((await attachment(id, 0)).status).toBe(401)
  })

  it('turns away a member, an officer, an observer and a club rep, on every route', async () => {
    const id = await seedMail({ n: 1 })
    for (const role of ['member', 'lca_officer', 'lca_observer', 'club_rep', 'tournament_director', 'lca_auditor']) {
      const who = await seedMember({ role })
      expect((await list('', { as: who })).status, role).toBe(403)
      expect((await read(id, { as: who })).status, role).toBe(403)
      expect((await download(id, { as: who })).status, role).toBe(403)
      expect((await attachment(id, 0, { as: who })).status, role).toBe(403)
    }
    expect(await reads()).toEqual([])
  })

  it('lets in an LCA admin with a second factor, and asks an admin without one for it', async () => {
    const admin = await seedAdmin()
    expect((await list('', { as: admin })).status).toBe(200)
    const without = await list('', { as: admin, aal: 'aal1' })
    expect(without.status).toBe(403)
    expect(await without.json()).toMatchObject({ mfaRequired: true })
  })

  it('lets in the President seat holder whatever their role, with a second factor', async () => {
    const president = await seedMember({ role: 'member' })
    await hold('president', president)
    expect((await list('', { as: president })).status).toBe(200)
    const without = await list('', { as: president, aal: 'aal1' })
    expect(without.status).toBe(403)
    expect(await without.json()).toMatchObject({ mfaRequired: true, error: expect.stringContaining('read the mail archive') })
  })

  it('lets in the Treasurer seat holder whatever their role, with a second factor', async () => {
    const treasurer = await seedMember({ role: 'lca_officer' })
    await hold('treasurer', treasurer)
    const id = await seedMail({ n: 1 })
    expect((await list('', { as: treasurer })).status).toBe(200)
    expect((await read(id, { as: treasurer })).status).toBe(200)
    expect((await download(id, { as: treasurer })).status).toBe(200)
    expect((await list('', { as: treasurer, aal: 'aal1' })).status).toBe(403)
  })

  it('lets in the Secretary - Treasurer seat holder under the seat\'s own link name, as the association has it', async () => {
    const officer = await seedMember()
    await hold('secretary-treasurer', officer)
    expect((await list('', { as: officer })).status).toBe(200)
    expect((await list('', { as: officer, aal: 'aal1' })).status).toBe(403)
  })

  it('turns away the holder of another seat, a holder whose term ended and a holder of a retired seat', async () => {
    const other = await seedMember()
    await hold('secretary', other)
    expect((await list('', { as: other })).status).toBe(403)

    const ended = await seedMember()
    await hold('treasurer', ended)
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(ended).run()
    expect((await list('', { as: ended })).status).toBe(403)

    const retired = await seedMember()
    await seedSeat({ slug: 'president-retired-copy', isActive: false }, [retired])
    await env.DB.prepare(`UPDATE board_members SET is_active = 0 WHERE slug = 'president'`).run()
    await hold('president', retired)
    expect((await list('', { as: retired })).status).toBe(403)
    await env.DB.prepare(`UPDATE board_members SET is_active = 1 WHERE slug = 'president'`).run()
  })
})

describe('the list', () => {
  it('answers its contract, newest first, empty and with rows, and says where each address is passed on to', async () => {
    const admin = await seedAdmin()
    const empty = await expectContract(await list('', { as: admin }), contracts['admin/mail-archive'].GET.response)
    expect(empty).toMatchObject({ page: 1, pageSize: 25, total: 0, pages: 1, messages: [], addresses: [], routes: [], canEdit: true })

    await seedMail({ n: 1, receivedAt: '2026-12-01 10:00:00', to: 'info@louisianachess.org', headerFrom: 'Pat Example <pat@sample.test.lca>' })
    await seedMail({ n: 2, receivedAt: '2026-12-03 10:00:00', to: 'president@louisianachess.org', subject: null, attachments: 1, forward: 'partial' })
    await seedMail({ n: 3, receivedAt: '2026-12-02 10:00:00', to: 'info@louisianachess.org', key: null })
    await env.DB.prepare(`INSERT INTO mail_archive_routes (address, destinations) VALUES ('president@louisianachess.org', '["holder@sample.test.lca"]'), ('info@louisianachess.org', 'broken')`).run()

    const body = await expectContract(await list('', { as: admin }), contracts['admin/mail-archive'].GET.response)
    expect(body.total).toBe(3)
    expect(body.messages.map((m) => m.id)).toEqual([idOf(2), idOf(3), idOf(1)])
    expect(body.messages[0]).toMatchObject({ subject: null, hasAttachments: true, forward: 'partial', hasFile: true, to: 'president@louisianachess.org', from: 'sender@sample.test.lca' })
    expect(body.messages[1].hasFile).toBe(false)
    expect(body.messages.map((m) => m.likelyJunk)).toEqual([false, false, false])
    expect(body.messages[2].from).toBe('Pat Example <pat@sample.test.lca>')
    expect(body.addresses).toEqual(['info@louisianachess.org', 'president@louisianachess.org'])
    expect(body.routes).toEqual([{ address: 'info@louisianachess.org', destinations: [] }, { address: 'president@louisianachess.org', destinations: ['holder@sample.test.lca'] }])
  })

  it('lists 25 to a page, newest first, and the last page holds the rest', async () => {
    const admin = await seedAdmin()
    for (let n = 1; n <= 30; n++) await seedMail({ n, receivedAt: `2026-12-${String(1 + Math.floor(n / 10)).padStart(2, '0')} 10:${String(n).padStart(2, '0')}:00` })
    const first = await expectContract(await list('', { as: admin }), contracts['admin/mail-archive'].GET.response)
    expect(first).toMatchObject({ page: 1, total: 30, pages: 2 })
    expect(first.messages).toHaveLength(25)
    expect(first.messages[0].id).toBe(idOf(30))
    const second = await expectContract(await list('?page=2', { as: admin }), contracts['admin/mail-archive'].GET.response)
    expect(second.page).toBe(2)
    expect(second.messages).toHaveLength(5)
    expect(second.messages[4].id).toBe(idOf(1))
    const seen = new Set([...first.messages, ...second.messages].map((m) => m.id))
    expect(seen.size).toBe(30)
  })

  it('treats a page past the last as the last, and a page that is not a number as the first', async () => {
    const admin = await seedAdmin()
    for (let n = 1; n <= 26; n++) await seedMail({ n })
    expect(((await (await list('?page=99', { as: admin })).json()) as { page: number }).page).toBe(2)
    for (const bad of ['?page=0', '?page=-3', '?page=abc', '?page=1.5', '?page=']) expect(((await (await list(bad, { as: admin })).json()) as { page: number }).page, bad).toBe(1)
  })

  it('filters by the address it arrived at, or one in To or Cc, ignoring case', async () => {
    const admin = await seedAdmin()
    await seedMail({ n: 1, to: 'info@louisianachess.org' })
    await seedMail({ n: 2, to: 'president@louisianachess.org' })
    await seedMail({ n: 3, to: 'info@louisianachess.org', headerTo: 'Someone <someone@sample.test.lca>, Treasurer <treasurer@louisianachess.org>' })
    await seedMail({ n: 4, to: 'info@louisianachess.org', headerCc: 'cc.person@sample.test.lca' })
    const ids = async (query: string) => ((await (await list(query, { as: admin })).json()) as { messages: Array<{ id: string }> }).messages.map((m) => m.id).sort()
    expect(await ids('?address=PRESIDENT@')).toEqual([idOf(2)])
    expect(await ids('?address=treasurer@louisianachess.org')).toEqual([idOf(3)])
    expect(await ids('?address=cc.person')).toEqual([idOf(4)])
    expect(await ids('?address=nobody@')).toEqual([])
  })

  it('filters by the sender, in the From header or the envelope', async () => {
    const admin = await seedAdmin()
    await seedMail({ n: 1, from: 'bounce@mailer.test.lca', headerFrom: 'Pat Example <pat@sample.test.lca>' })
    await seedMail({ n: 2, from: 'riley@sample.test.lca', headerFrom: null })
    const ids = async (query: string) => ((await (await list(query, { as: admin })).json()) as { messages: Array<{ id: string }> }).messages.map((m) => m.id)
    expect(await ids('?from=pat%20example')).toEqual([idOf(1)])
    expect(await ids('?from=mailer.test')).toEqual([idOf(1)])
    expect(await ids('?from=RILEY')).toEqual([idOf(2)])
  })

  it('filters by words in the subject or the snippet, case-insensitively, and reads % and _ as themselves', async () => {
    const admin = await seedAdmin()
    await seedMail({ n: 1, subject: 'Spring Open entries', snippet: 'Plain words' })
    await seedMail({ n: 2, subject: 'Other', snippet: 'About the SPRING section' })
    await seedMail({ n: 3, subject: '100% sure', snippet: 'x' })
    await seedMail({ n: 4, subject: 'snake_case', snippet: 'x' })
    await seedMail({ n: 5, subject: 'snakeXcase', snippet: 'x' })
    const ids = async (query: string) => ((await (await list(query, { as: admin })).json()) as { messages: Array<{ id: string }> }).messages.map((m) => m.id).sort()
    expect(await ids('?q=spring')).toEqual([idOf(1), idOf(2)])
    expect(await ids('?q=100%25')).toEqual([idOf(3)])
    expect(await ids('?q=snake_case')).toEqual([idOf(4)])
    expect(await ids('?q=%25')).toEqual([idOf(3)])
    expect(await ids('?q=')).toHaveLength(5)
  })

  it('finds words in the kept text of a message, far past the snippet, as well as the subject', async () => {
    const admin = await seedAdmin()
    await seedMail({ n: 1, subject: 'Plain subject', snippet: 'The first words only', searchText: 'The first words only and much later a Lighthouse is mentioned' })
    await seedMail({ n: 2, subject: 'Lighthouse tour', snippet: 'Nothing here', searchText: 'Nothing here' })
    await seedMail({ n: 3, subject: 'Unrelated', snippet: 'Nothing', searchText: 'Nothing at all' })
    const ids = async (query: string) => ((await (await list(query, { as: admin })).json()) as { messages: Array<{ id: string }> }).messages.map((m) => m.id).sort()
    expect(await ids('?q=lighthouse')).toEqual([idOf(1), idOf(2)])
    expect(await ids('?q=MUCH%20LATER')).toEqual([idOf(1)])
    expect(await ids('?q=lighthouse&address=info')).toEqual([idOf(1), idOf(2)])
  })

  it('still finds a row filed before the kept text existed, by its snippet, and reads % and _ in the kept text as themselves', async () => {
    const admin = await seedAdmin()
    await seedMail({ n: 1, subject: 'Old row', snippet: 'About the spring section', searchText: '' })
    await seedMail({ n: 2, subject: 'New row', snippet: 'x', searchText: 'It was 100% fun and snake_case' })
    await seedMail({ n: 3, subject: 'Other new row', snippet: 'x', searchText: 'It was 100 fun and snakeXcase' })
    const ids = async (query: string) => ((await (await list(query, { as: admin })).json()) as { messages: Array<{ id: string }> }).messages.map((m) => m.id).sort()
    expect(await ids('?q=spring')).toEqual([idOf(1)])
    expect(await ids('?q=100%25')).toEqual([idOf(2)])
    expect(await ids('?q=snake_case')).toEqual([idOf(2)])
  })

  it('hides the likely junk only for junk=hide, and says which messages are flagged', async () => {
    const admin = await seedAdmin()
    await seedMail({ n: 1, junk: 0 })
    await seedMail({ n: 2, junk: 1 })
    await seedMail({ n: 3, junk: 0 })
    const all = await expectContract(await list('', { as: admin }), contracts['admin/mail-archive'].GET.response)
    expect(all.total).toBe(3)
    expect(Object.fromEntries(all.messages.map((m) => [m.id, m.likelyJunk]))).toEqual({ [idOf(1)]: false, [idOf(2)]: true, [idOf(3)]: false })
    const hidden = await expectContract(await list('?junk=hide', { as: admin }), contracts['admin/mail-archive'].GET.response)
    expect(hidden.total).toBe(2)
    expect(hidden.messages.map((m) => m.id)).toEqual([idOf(3), idOf(1)])
    for (const other of ['?junk=show', '?junk=', '?junk=HIDE', '?junk=1', '?junk=true']) expect(((await (await list(other, { as: admin })).json()) as { total: number }).total, other).toBe(3)
  })

  it('combines the junk filter with the others and with the page count', async () => {
    const admin = await seedAdmin()
    for (let n = 1; n <= 30; n++) await seedMail({ n, subject: `Dues ${n}`, junk: n % 3 === 0 ? 1 : 0 })
    const body = (await (await list('?junk=hide&q=dues', { as: admin })).json()) as { total: number; pages: number; messages: unknown[] }
    expect(body).toMatchObject({ total: 20, pages: 1 })
    expect(body.messages).toHaveLength(20)
  })

  it('filters by a range of days in Central time, both days included', async () => {
    const admin = await seedAdmin()
    // Central standard time is UTC minus six hours: December 1 in Chicago runs from 06:00 UTC on the 1st to 06:00 UTC on the 2nd.
    await seedMail({ n: 1, receivedAt: '2026-12-01 05:59:59' })
    await seedMail({ n: 2, receivedAt: '2026-12-01 06:00:00' })
    await seedMail({ n: 3, receivedAt: '2026-12-02 05:59:59' })
    await seedMail({ n: 4, receivedAt: '2026-12-02 06:00:00' })
    await seedMail({ n: 5, receivedAt: '2026-12-09 12:00:00' })
    const ids = async (query: string) => ((await (await list(query, { as: admin })).json()) as { messages: Array<{ id: string }> }).messages.map((m) => m.id).sort()
    expect(await ids('?start=2026-12-01&end=2026-12-01')).toEqual([idOf(2), idOf(3)])
    expect(await ids('?start=2026-12-02')).toEqual([idOf(4), idOf(5)])
    expect(await ids('?end=2026-12-01')).toEqual([idOf(1), idOf(2), idOf(3)])
    expect(await ids('?start=not-a-day&end=2026-13-45')).toHaveLength(5)
    expect(await ids('?start=2026-02-30')).toHaveLength(5)
  })

  it('combines every filter with a page', async () => {
    const admin = await seedAdmin()
    for (let n = 1; n <= 40; n++) await seedMail({ n, to: n % 2 ? 'info@louisianachess.org' : 'president@louisianachess.org', subject: `Dues question ${n}` })
    const body = (await (await list('?address=president&q=dues&page=1', { as: admin })).json()) as { total: number; messages: unknown[] }
    expect(body.total).toBe(20)
    expect(body.messages).toHaveLength(20)
  })
})

describe('one message', () => {
  it('answers its contract with the headers from the row and the text from the stored file', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, headerTo: 'President <president@louisianachess.org>', headerCc: 'Sam Sample <sam@sample.test.lca>', file: PLAIN })
    const { message } = await expectContract(await read(id, { as: admin }), contracts['admin/mail-archive/[id]'].GET.response)
    expect(message).toMatchObject({
      id, headerTo: 'President <president@louisianachess.org>', headerCc: 'Sam Sample <sam@sample.test.lca>', fileRead: true, fromHtml: false, textCut: false,
      text: 'Hello,\n\nIs there still room in the under 1200 section?\nThank you.', messageId: '<plain-1@sample.test.lca>', date: '2026-12-15T16:30:00.000Z', attachments: [],
      likelyJunk: false, canRemove: true,
    })
  })

  it('draws an HTML only message as text and says so, with no markup in the answer', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 2, file: HTML_ONLY })
    const { message } = await expectContract(await read(id, { as: admin }), contracts['admin/mail-archive/[id]'].GET.response)
    expect(message.fromHtml).toBe(true)
    expect(message.text).toContain('First paragraph & more.')
    expect(message.text).not.toMatch(/[<>]|alert|color/)
  })

  it('names the attachments and never carries their content', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 3, attachments: 1, file: WITH_ATTACHMENT })
    const raw = await (await read(id, { as: admin })).response.text()
    const { message } = JSON.parse(raw) as { message: { attachments: unknown[] } }
    expect(message.attachments).toEqual([{ index: 0, name: 'receipt.pdf', type: 'application/pdf', size: 24 }])
    expect(raw).not.toContain('JVBERi')
  })

  it('says an LCA admin may remove it and the President and the Treasurer may not', async () => {
    const id = await seedMail({ n: 7 })
    const admin = await seedAdmin()
    const president = await seedMember({ role: 'member' })
    await hold('president', president)
    const treasurer = await seedMember({ role: 'lca_officer' })
    await hold('treasurer', treasurer)
    const canRemove = async (who: string) => ((await (await read(id, { as: who })).json()) as { message: { canRemove: boolean } }).message.canRemove
    expect(await canRemove(admin)).toBe(true)
    expect(await canRemove(president)).toBe(false)
    expect(await canRemove(treasurer)).toBe(false)
  })

  it('numbers the attachments from 0 in the order the file holds them, and names the unusual ones as the message wrote them', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 8, attachments: 1, file: TWO_ATTACHMENTS })
    const { message } = await expectContract(await read(id, { as: admin }), contracts['admin/mail-archive/[id]'].GET.response)
    expect(message.attachments.map((a) => [a.index, a.type, a.size])).toEqual([[0, 'text/html', HTML_PAGE_BYTES.length], [1, 'text/plain', TEXT_FILE_BYTES.length]])
    expect(message.attachments[1].name).toBe('notes.txt')
  })

  it('strips direction controls and hidden characters from the text', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 4, file: SNEAKY })
    const { message } = (await (await read(id, { as: admin })).json()) as { message: { text: string } }
    expect(message.text).toBe('Pay now at evil.example please.')
  })

  it('reads a message with broken headers from what its first lines give', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 5, file: BROKEN_HEADERS })
    const body = await expectContract(await read(id, { as: admin }), contracts['admin/mail-archive/[id]'].GET.response)
    expect(body.message.fileRead).toBe(true)
  })

  it('answers a row whose file is gone from the row, with fileRead false', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 6, file: null, snippet: 'Saved summary words' })
    await env.DB.prepare('UPDATE mail_archive SET r2_key = ? WHERE id = ?').bind(archiveKey(id, new Date('2026-12-10T15:00:00Z')), id).run()
    const { message } = await expectContract(await read(id, { as: admin }), contracts['admin/mail-archive/[id]'].GET.response)
    expect(message).toMatchObject({ fileRead: false, text: '', snippet: 'Saved summary words', hasFile: true })
  })

  it('answers 404 for an id no row has and for ids of the wrong shape', async () => {
    const admin = await seedAdmin()
    await seedMail({ n: 255 })
    for (const id of [idOf(999), 'short', 'G'.repeat(32), '../../etc/passwd', idOf(255).toUpperCase(), `${idOf(1)}0`, '%2e%2e']) {
      expect((await read(id, { as: admin })).status, id).toBe(404)
      expect((await download(id, { as: admin })).status, id).toBe(404)
      expect((await attachment(id, 0, { as: admin })).status, id).toBe(404)
    }
  })

  it('never asks the bucket for a key that is not the archive own, whatever a row holds', async () => {
    const admin = await seedAdmin()
    await bucket.put('scans/some-photo/1', 'a scoresheet photo, not mail')
    const gets: string[] = []
    const spied = new Proxy(bucket, { get: (target, prop) => (prop === 'get' ? async (key: string) => { gets.push(key); return target.get(key) } : Reflect.get(target, prop).bind?.(target) ?? Reflect.get(target, prop)) }) as unknown as R2Bucket
    for (const [n, key] of [[1, 'scans/some-photo/1'], [2, '../mail/2026/12/x.eml'], [3, `mail/2026/12/${idOf(3)}.eml/`], [4, '']] as const) {
      const id = await seedMail({ n, key })
      const message = await read(id, { as: admin, env: { MAIL_ARCHIVE: spied } })
      expect(message.status).toBe(200)
      expect(((await message.json()) as { message: { fileRead: boolean; hasFile: boolean } }).message).toMatchObject({ fileRead: false, hasFile: false })
      expect((await download(id, { as: admin, env: { MAIL_ARCHIVE: spied } })).status).toBe(404)
      expect((await attachment(id, 0, { as: admin, env: { MAIL_ARCHIVE: spied } })).status).toBe(404)
    }
    expect(gets).toEqual([])
  })
})

describe('the download', () => {
  it('streams the stored file byte for byte as an attachment, with nosniff and no caching', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, file: WITH_ATTACHMENT, subject: 'Receipt "attached"\r\nX-Injected: yes' })
    const result = await download(id, { as: admin })
    expect(result.status).toBe(200)
    const headers = result.response.headers
    expect(headers.get('Content-Disposition')).toBe(`attachment; filename="lca-mail-${id.slice(0, 12)}.eml"`)
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(headers.get('Content-Type')).toBe('message/rfc822')
    expect(headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox")
    expect(headers.get('Cache-Control')).toBe('private, no-store')
    expect(headers.get('X-Injected')).toBeNull()
    expect(headers.get('Content-Length')).toBe(String(new TextEncoder().encode(WITH_ATTACHMENT).byteLength))
    expect(new TextDecoder().decode(await result.response.arrayBuffer())).toBe(WITH_ATTACHMENT)
  })

  it('answers 404 for a row with no file, and for a file that is gone', async () => {
    const admin = await seedAdmin()
    const none = await seedMail({ n: 1, key: null })
    expect((await download(none, { as: admin })).status).toBe(404)
    const gone = await seedMail({ n: 2, file: null })
    await env.DB.prepare('UPDATE mail_archive SET r2_key = ? WHERE id = ?').bind(archiveKey(gone, new Date('2026-12-10T15:00:00Z')), gone).run()
    expect((await download(gone, { as: admin })).status).toBe(404)
    expect(await reads()).toEqual([])
  })

  it('answers 503 when the site has no bucket bound, and writes nothing to the log', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1 })
    const result = await download(id, { as: admin, env: { MAIL_ARCHIVE: undefined } })
    expect(result.status).toBe(503)
    expect(await reads()).toEqual([])
    const view = await read(id, { as: admin, env: { MAIL_ARCHIVE: undefined } })
    expect(view.status).toBe(200)
    expect(((await view.json()) as { message: { fileRead: boolean } }).message.fileRead).toBe(false)
  })
})

describe('one attachment', () => {
  // The second step is asked of the seats only while the authenticator switch is on (seat-step-switch.test.ts holds both).
  beforeEach(async () => {
    await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value) VALUES ('setting.seatSecondStep', '{"value":"on","events":[]}')`).run()
    clearSiteSettingsCache()
  })

  it('sends one file of the message as a download that a browser can neither show nor run, whatever kind the message says it is', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, attachments: 1, file: TWO_ATTACHMENTS })
    const html = await attachment(id, 0, { as: admin })
    expect(html.status).toBe(200)
    const headers = html.response.headers
    // The message calls it text/html. It is sent as bytes to save.
    expect(headers.get('Content-Type')).toBe('application/octet-stream')
    expect(headers.get('Content-Disposition')).toMatch(/^attachment; filename="[A-Za-z0-9._ -]+"$/)
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox")
    expect(headers.get('Cache-Control')).toBe('private, no-store')
    expect(headers.get('Content-Length')).toBe(String(HTML_PAGE_BYTES.length))
    expect(new TextDecoder().decode(await html.response.arrayBuffer())).toBe(HTML_PAGE_BYTES)

    const text = await attachment(id, 1, { as: admin })
    expect(text.response.headers.get('Content-Disposition')).toBe('attachment; filename="notes.txt"')
    expect(text.response.headers.get('Content-Type')).toBe('application/octet-stream')
    expect(new TextDecoder().decode(await text.response.arrayBuffer())).toBe(TEXT_FILE_BYTES)
  })

  it('cleans the file name the message gave: no folders, no quotes, no line breaks', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, attachments: 1, file: TWO_ATTACHMENTS })
    const disposition = (await attachment(id, 0, { as: admin })).response.headers.get('Content-Disposition') ?? ''
    expect(disposition).toBe('attachment; filename="sneaky _page_.html"')
    expect(disposition).not.toMatch(/\.\.|[\\/]|\r|\n/)
  })

  it('lets in the same people as the original file, an LCA admin and the two seats, each with a second factor', async () => {
    const id = await seedMail({ n: 1, attachments: 1, file: WITH_ATTACHMENT })
    const admin = await seedAdmin()
    const president = await seedMember({ role: 'member' })
    await hold('president', president)
    const treasurer = await seedMember({ role: 'lca_officer' })
    await hold('treasurer', treasurer)
    for (const who of [admin, president, treasurer]) expect((await attachment(id, 0, { as: who })).status).toBe(200)
    for (const who of [admin, president, treasurer]) {
      const without = await attachment(id, 0, { as: who, aal: 'aal1' })
      expect(without.status).toBe(403)
      expect(await without.json()).toMatchObject({ mfaRequired: true })
    }
  })

  it('answers 404 for a place with no attachment, a place that is not a small number, and a message with none', async () => {
    const admin = await seedAdmin()
    const two = await seedMail({ n: 1, attachments: 1, file: TWO_ATTACHMENTS })
    const none = await seedMail({ n: 2, file: PLAIN })
    for (const place of ['2', '24', '25', '99', '100', '-1', '1.5', 'abc', '', '01x', '1e1', '%2e']) expect((await attachment(two, place, { as: admin })).status, place).toBe(404)
    expect((await attachment(none, 0, { as: admin })).status).toBe(404)
    expect(await reads()).toEqual([])
  })

  it('answers 404 for a row with no file or a file that is gone, and 503 when the site has no bucket, each with nothing in the log', async () => {
    const admin = await seedAdmin()
    const nothing = await seedMail({ n: 1, key: null })
    expect((await attachment(nothing, 0, { as: admin })).status).toBe(404)
    const gone = await seedMail({ n: 2, file: null })
    await env.DB.prepare('UPDATE mail_archive SET r2_key = ? WHERE id = ?').bind(archiveKey(gone, new Date('2026-12-10T15:00:00Z')), gone).run()
    expect((await attachment(gone, 0, { as: admin })).status).toBe(404)
    const kept = await seedMail({ n: 3, file: WITH_ATTACHMENT })
    expect((await attachment(kept, 0, { as: admin, env: { MAIL_ARCHIVE: undefined } })).status).toBe(503)
    expect(await reads()).toEqual([])
  })

  it('answers 413 for a message too large to open here, with nothing in the log', async () => {
    const admin = await seedAdmin()
    const huge = await seedMail({ n: 1, file: 'x' })
    await bucket.put(archiveKey(huge, new Date('2026-12-10T15:00:00Z')), new Uint8Array(31 * 1024 * 1024))
    const refused = await attachment(huge, 0, { as: admin })
    expect(refused.status).toBe(413)
    expect(await refused.json()).toEqual({ error: 'This message is too large to open one file from here. Download the original instead.' })
    expect(await reads()).toEqual([])
  })

  it('writes one Admin activity row before the file goes, naming the message and the place, never the file name', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, attachments: 1, file: TWO_ATTACHMENTS })
    await attachment(id, 1, { as: admin })
    const rows = await reads()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: admin, action: 'mail_archive_download', target_member_id: null, target_label: null })
    expect(JSON.parse(rows[0].detail)).toEqual({ id, attachment: 1 })
    expect(rows[0].detail).not.toMatch(/notes|sneaky|html|txt/i)
  })

  it('shows nothing when the row cannot be written: 503 and no bytes', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, attachments: 1, file: TWO_ATTACHMENTS })
    const failing = new Proxy(env.DB, {
      get(target, prop) {
        if (prop !== 'prepare') return Reflect.get(target, prop).bind?.(target) ?? Reflect.get(target, prop)
        return (sql: string) => {
          if (sql.includes('INSERT INTO admin_audit_log')) throw new Error('audit table down')
          return target.prepare(sql)
        }
      },
    }) as unknown as D1Database
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const result = await attachment(id, 0, { as: admin, env: { DB: failing } })
      expect(result.status).toBe(503)
      const text = await result.response.text()
      expect(text).not.toContain('made-up page')
      expect(JSON.parse(text)).toEqual({ error: 'This read could not be recorded, so nothing was shown. Try again.' })
    } finally {
      quiet.mockRestore()
    }
  })
})

describe('every read is written to Admin activity', () => {
  it('writes a row for a list, a view and a download, naming the reader and the message, never an address, a subject or a word typed', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, subject: 'Secret subject words', headerFrom: 'Pat Example <pat@sample.test.lca>' })
    await list('?address=president%40louisianachess.org&q=secret&page=1', { as: admin })
    await read(id, { as: admin })
    await download(id, { as: admin })
    const rows = await reads()
    expect(rows.map((r) => r.action)).toEqual(['mail_archive_list', 'mail_archive_view', 'mail_archive_download'])
    for (const row of rows) {
      expect(row.actor_id).toBe(admin)
      expect(row.target_member_id).toBeNull()
    }
    expect(JSON.parse(rows[0].detail)).toEqual({ page: 1, filters: ['address', 'q'], count: 0 })
    expect(JSON.parse(rows[1].detail)).toEqual({ id })
    expect(JSON.parse(rows[2].detail)).toEqual({ id })
    const everything = rows.map((r) => `${r.target_label ?? ''}${r.detail}`).join('\n')
    expect(everything).not.toMatch(/president@|secret|pat@|sample\.test/i)
  })

  it('writes the reader who is a seat holder, not an admin', async () => {
    const treasurer = await seedMember()
    await hold('treasurer', treasurer)
    await list('', { as: treasurer })
    expect((await reads()).map((r) => r.actor_id)).toEqual([treasurer])
  })

  it('writes no row for a refused read, an unknown message or a read with the switch off', async () => {
    const admin = await seedAdmin()
    await list('', { as: await seedMember() })
    await list('', { as: admin, aal: 'aal1' })
    await read(idOf(404), { as: admin })
    flags.on = false
    await list('', { as: admin })
    expect(await reads()).toEqual([])
  })

  it('shows nothing when the row cannot be written: 503, no messages, no file', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, subject: 'Hidden unless recorded' })
    const failing = new Proxy(env.DB, {
      get(target, prop) {
        if (prop !== 'prepare') return Reflect.get(target, prop).bind?.(target) ?? Reflect.get(target, prop)
        return (sql: string) => {
          if (sql.includes('INSERT INTO admin_audit_log')) throw new Error('audit table down')
          return target.prepare(sql)
        }
      },
    }) as unknown as D1Database
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      for (const result of [await list('', { as: admin, env: { DB: failing } }), await read(id, { as: admin, env: { DB: failing } }), await download(id, { as: admin, env: { DB: failing } })]) {
        expect(result.status).toBe(503)
        const text = await result.response.text()
        expect(text).not.toContain('Hidden unless recorded')
        expect(JSON.parse(text)).toEqual({ error: 'This read could not be recorded, so nothing was shown. Try again.' })
      }
    } finally {
      quiet.mockRestore()
    }
  })
})

describe('read only, but for the one remove', () => {
  it('exports nothing but a read and OPTIONS from the list, the original file and an attachment, and a remove only from the message route', () => {
    for (const route of [listRoute, downloadRoute, attachmentRoute]) expect(Object.keys(route).sort()).toEqual(['onRequestGet', 'onRequestOptions'])
    expect(Object.keys(messageRoute).sort()).toEqual(['onRequestDelete', 'onRequestGet', 'onRequestOptions'])
  })

  it('leaves every row and file as it was after all the reads', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, attachments: 1, file: TWO_ATTACHMENTS })
    const before = await env.DB.prepare('SELECT * FROM mail_archive').all()
    await list('', { as: admin })
    await list('?junk=hide&q=files', { as: admin })
    await read(id, { as: admin })
    await download(id, { as: admin })
    await attachment(id, 0, { as: admin })
    await attachment(id, 1, { as: admin })
    expect((await env.DB.prepare('SELECT * FROM mail_archive').all()).results).toEqual(before.results)
    expect((await bucket.list()).objects).toHaveLength(1)
  })
})

describe('the one-time links of an email about signing in, in mail filed before they were left out', () => {
  const link = 'https://sample.supabase.co/auth/v1/verify?token=madeuptoken&type=recovery'
  const file = ['From: a@sample.test.lca', 'To: info@louisianachess.org', 'Subject: Reset your password', 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary=b', '',
    '--b', 'Content-Type: text/plain', '', `Reset it here: ${link} within the hour.`,
    '--b', 'Content-Type: text/html; name="page.html"', 'Content-Disposition: attachment; filename="page.html"', '', `<a href="${link}">Reset</a>`, '--b--', ''].join('\r\n')
  const words = `Reset it here: ${link} within the hour.`

  it('are in no answer, and cannot be found by searching', async () => {
    const admin = await seedAdmin()
    const id = await seedMail({ n: 1, subject: 'Reset your password', snippet: words, searchText: words, file })
    const listed = await list('', { as: admin })
    expect(((await listed.json()) as { messages: Array<{ snippet: string }> }).messages[0].snippet).toBe('Reset it here: [sign-in link removed] within the hour.')
    const opened = (await (await read(id, { as: admin })).json()) as { message: { text: string; snippet: string } }
    expect(opened.message.text).toBe('Reset it here: [sign-in link removed] within the hour.')
    expect(JSON.stringify(opened)).not.toContain('madeuptoken')

    const saved = await download(id, { as: admin })
    expect(saved.status).toBe(200)
    const original = await saved.response.text()
    expect(original).toContain('Reset it here: [sign-in link removed] within the hour.')
    expect(original).toContain('<a href="#">Reset</a>')
    expect(saved.response.headers.get('Content-Length')).toBe(String(original.length))
    expect(await (await attachment(id, 0, { as: admin })).response.text()).toContain('<a href="#">Reset</a>')

    const found = async (q: string) => ((await (await list(`?q=${encodeURIComponent(q)}`, { as: admin })).json()) as { total: number }).total
    expect(await found('reset it here')).toBe(1)
    expect(await found('reset your password')).toBe(1)
    for (const q of ['token=m', 'madeuptoken', 'type=recovery']) expect(await found(q), q).toBe(0)
  })
})
