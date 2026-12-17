// test/integration/contracts/mail-archive.test.ts
// GET /api/admin/mail-archive and GET and DELETE /api/admin/mail-archive/[id] keep their contracts (domain/contracts/mailArchive.ts),
// through the real handlers, with the mail archive's switch set through a getter on the mocked switches module, and their
// refusals keep the error body's. The downloads of the original file and of an attachment answer with the file, so they have no contract. Every name and address is made up;
// who may read, the filters, the log rows and the files are in test/integration/mail-archive.test.ts.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema } from '../../../domain/contracts'
import { onRequestGet as listGet } from '../../../functions/api/admin/mail-archive'
import { onRequestDelete as messageDelete, onRequestGet as messageGet } from '../../../functions/api/admin/mail-archive/[id]'
import { onRequestDelete as routeDelete, onRequestPut as routePut } from '../../../functions/api/admin/mail-archive/routes'
import { PLAIN, TWO_ATTACHMENTS } from '../../unit/fixtures/mail/emails'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_ARCHIVE_ON() {
      return flags.on
    },
  }
})

const ID = 'c0ffee00c0ffee00c0ffee00c0ffee00'
const KEY = `mail/2026/12/${ID}.eml`

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.prepare('DELETE FROM mail_archive').run()
  await env.DB.prepare('DELETE FROM mail_archive_routes').run()
  await env.DB.prepare(`DELETE FROM admin_audit_log WHERE action LIKE 'mail_archive_%'`).run()
  await (env as unknown as { MAIL_ARCHIVE: R2Bucket }).MAIL_ARCHIVE.put(KEY, PLAIN)
  await env.DB.prepare(
    `INSERT INTO mail_archive (id, received_at, envelope_from, envelope_to, header_from, header_to, subject, size, snippet, r2_key, forward_status)
     VALUES (?, '2026-12-10 15:00:00', 'bounce@sample.test.lca', 'president@louisianachess.org', 'Pat Example <pat@sample.test.lca>', 'President <president@louisianachess.org>', 'Questions about the spring open', ?, 'Hello, is there still room?', ?, 'forwarded')`,
  ).bind(ID, PLAIN.length, KEY).run()
})

describe('the mail archive keeps its contracts', () => {
  it('answers the list and one message', async () => {
    const admin = await seedAdmin()
    const list = await expectContract(await invoke(listGet as never, { as: admin, path: '/api/admin/mail-archive' }), contracts['admin/mail-archive'].GET.response)
    expect(list.messages.map((m) => m.id)).toEqual([ID])
    const one = await expectContract(await invoke(messageGet as never, { as: admin, params: { id: ID }, path: `/api/admin/mail-archive/${ID}` }), contracts['admin/mail-archive/[id]'].GET.response)
    expect(one.message.text).toContain('Is there still room')
    expect(one.message).toMatchObject({ canRemove: true, likelyJunk: false })
  })

  it('answers a message with attachments, each with its place', async () => {
    const admin = await seedAdmin()
    const id = 'c0ffee00c0ffee00c0ffee00c0ffee01'
    const key = `mail/2026/12/${id}.eml`
    await (env as unknown as { MAIL_ARCHIVE: R2Bucket }).MAIL_ARCHIVE.put(key, TWO_ATTACHMENTS)
    await env.DB.prepare(`INSERT INTO mail_archive (id, received_at, subject, size, has_attachments, r2_key) VALUES (?, '2026-12-11 15:00:00', 'Two files', 1, 1, ?)`).bind(id, key).run()
    const one = await expectContract(await invoke(messageGet as never, { as: admin, params: { id }, path: `/api/admin/mail-archive/${id}` }), contracts['admin/mail-archive/[id]'].GET.response)
    expect(one.message.attachments.map((a) => a.index)).toEqual([0, 1])
  })

  it('answers a remove, and keeps the error body for its refusals', async () => {
    const admin = await seedAdmin()
    const removed = await invoke(messageDelete as never, { method: 'DELETE', as: admin, params: { id: ID }, path: `/api/admin/mail-archive/${ID}`, body: { reason: 'A privacy request from the sender' } })
    expect(removed.status).toBe(200)
    expect(await expectContract(removed, contracts['admin/mail-archive/[id]'].DELETE.response)).toEqual({ removed: true })
    await expectContract(await invoke(messageDelete as never, { method: 'DELETE', as: admin, params: { id: ID }, path: `/api/admin/mail-archive/${ID}`, body: { reason: 'A privacy request from the sender' } }), errorBodySchema)
    await expectContract(await invoke(messageDelete as never, { method: 'DELETE', as: await seedMember(), params: { id: ID }, path: `/api/admin/mail-archive/${ID}`, body: { reason: 'A privacy request from the sender' } }), errorBodySchema)
  })

  it('answers a save and a remove of a forwarding address, and their refusals', async () => {
    const admin = await seedAdmin()
    const saved = await invoke(routePut as never, { method: 'PUT', as: admin, path: '/api/admin/mail-archive/routes', body: { address: 'info', destinations: ['volunteer@sample.test.lca'] } })
    expect(saved.status).toBe(200)
    const list = await expectContract(saved, contracts['admin/mail-archive/routes'].PUT.response)
    expect(list.routes).toEqual([{ address: 'info@louisianachess.org', destinations: ['volunteer@sample.test.lca'] }])
    expect(contracts['admin/mail-archive/routes'].PUT.request.safeParse({ address: 'info', destinations: ['volunteer@sample.test.lca'] }).success).toBe(true)
    await expectContract(await invoke(routePut as never, { method: 'PUT', as: admin, path: '/api/admin/mail-archive/routes', body: { address: 'info', destinations: [] } }), fieldErrorBodySchema)
    expect(contracts['admin/mail-archive/routes'].DELETE.request.safeParse({ address: 'info' }).success).toBe(true)
    const removed = await invoke(routeDelete as never, { method: 'DELETE', as: admin, path: '/api/admin/mail-archive/routes', body: { address: 'info' } })
    expect((await expectContract(removed, contracts['admin/mail-archive/routes'].DELETE.response)).routes).toEqual([])
    await expectContract(await invoke(routeDelete as never, { method: 'DELETE', as: admin, path: '/api/admin/mail-archive/routes', body: { address: 'info' } }), errorBodySchema)
    await expectContract(await invoke(routePut as never, { method: 'PUT', as: await seedMember(), path: '/api/admin/mail-archive/routes', body: { address: 'info', destinations: ['a@sample.test.lca'] } }), errorBodySchema)
  })

  it('answers a refusal, an unknown message and the switch unset with an error body', async () => {
    const admin = await seedAdmin()
    await expectContract(await invoke(listGet as never, { as: await seedMember(), path: '/api/admin/mail-archive' }), errorBodySchema)
    await expectContract(await invoke(messageGet as never, { as: admin, params: { id: 'f'.repeat(32) }, path: '/api/admin/mail-archive/x' }), errorBodySchema)
    flags.on = false
    await expectContract(await invoke(listGet as never, { as: admin, path: '/api/admin/mail-archive' }), errorBodySchema)
  })

  it('the contract is strict: a key it does not name, a status it does not know and an id of the wrong shape are refused', () => {
    const item = { id: ID, receivedAt: '2026-12-10 15:00:00', from: 'a', to: 'b', subject: null, snippet: '', size: 1, hasAttachments: false, forward: 'forwarded', hasFile: true, likelyJunk: false }
    const answer = contracts['admin/mail-archive'].GET.response
    const body = { page: 1, pageSize: 25, total: 1, pages: 1, messages: [item], addresses: [], routes: [], canEdit: false }
    expect(answer.safeParse(body).success).toBe(true)
    expect(answer.safeParse({ ...body, messages: [{ ...item, htmlBody: '<p>x</p>' }] }).success).toBe(false)
    expect(answer.safeParse({ ...body, messages: [{ ...item, forward: 'lost' }] }).success).toBe(false)
    expect(answer.safeParse({ ...body, messages: [{ ...item, id: 'not-an-id' }] }).success).toBe(false)
    expect(answer.safeParse({ ...body, messages: [{ ...item, snippet: 'x'.repeat(301) }] }).success).toBe(false)
    expect(answer.safeParse({ ...body, pageSize: 50 }).success).toBe(false)
    expect(answer.safeParse({ ...body, canEdit: undefined }).success).toBe(false)
    expect(answer.safeParse({ ...body, messages: [{ ...item, likelyJunk: undefined }] }).success).toBe(false)
    expect(answer.safeParse({ ...body, messages: [{ ...item, likelyJunk: 1 }] }).success).toBe(false)
  })

  it('the message contract is strict: an attachment needs its place, and the reader says whether they may remove it', () => {
    const answer = contracts['admin/mail-archive/[id]'].GET.response
    const message = {
      id: ID, receivedAt: '2026-12-10 15:00:00', from: 'a', to: 'b', subject: null, snippet: '', size: 1, hasAttachments: true, forward: 'forwarded', hasFile: true, likelyJunk: false,
      envelopeFrom: 'c', headerTo: null, headerCc: null, replyTo: null, date: null, messageId: null, text: '', textCut: false, fromHtml: false,
      attachments: [{ index: 0, name: 'a.pdf', type: 'application/pdf', size: 1 }], attachmentsMore: 0, fileRead: true, canRemove: false,
    }
    expect(answer.safeParse({ message }).success).toBe(true)
    expect(answer.safeParse({ message: { ...message, canRemove: undefined } }).success).toBe(false)
    expect(answer.safeParse({ message: { ...message, attachments: [{ name: 'a.pdf', type: 'application/pdf', size: 1 }] } }).success).toBe(false)
    expect(answer.safeParse({ message: { ...message, attachments: [{ index: -1, name: 'a.pdf', type: 'application/pdf', size: 1 }] } }).success).toBe(false)
    expect(answer.safeParse({ message: { ...message, attachments: [{ index: 0, name: 'a.pdf', type: 'application/pdf', size: 1, content: 'JVBERi' }] } }).success).toBe(false)
  })
})
