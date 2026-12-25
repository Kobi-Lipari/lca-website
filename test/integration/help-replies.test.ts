// test/integration/help-replies.test.ts
//
// An emailed reply about a help request is filed with that request (HELP_REPLIES_ON), through the real handlers and
// the mail archive Worker on D1, with the mail taken by the harness. Every person, address and message is made up.
//
// - with the switch unset: the site's emails keep their usual reply address, and the Worker files nothing even for a
//   message sent to a request's reply address; the message is still kept and passed on;
// - with it set: the confirmation and each answer carry the request's own reply address; a reply sent there by the
//   person who asked is added to the request as their message and reopens it, and is still kept and passed on;
// - a reply is not filed, and the request is untouched, when it is from another address, is automatic, is likely
//   junk, has no words of its own, names no request, or the request has had its day's share; the same email arriving
//   twice is filed once;
// - whatever goes wrong with the filing, the message is still kept and passed on.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HELP_REPLIES_PER_DAY } from '../../domain/mail/helpReply'
import { onRequestPost as adminReplyPost } from '../../functions/api/admin/support/[id]'
import { onRequestGet as memberTicketGet } from '../../functions/api/support/[id]'
import { onRequestPost as supportPost } from '../../functions/api/support'
import { handleEmail, type Env as WorkerEnv, type MailMessage } from '../../workers/mail-archive/src/index'
import { seedAdmin, seedMember } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/mail/helpRepliesSwitch', () => ({
  get HELP_REPLIES_ON() {
    return flags.on
  },
}))

beforeEach(() => {
  resetHarness()
  flags.on = true
})

const SHARED = 'shared@sample.test.lca'
const CRLF = '\r\n'
let seq = 0

/** Opens a help request through the public form, as a visitor with no account, and answers its id. */
async function openRequest(email = `asker${++seq}@example.org`, as?: string): Promise<{ id: string; email: string }> {
  const res = await invoke(supportPost, {
    method: 'POST', as, headers: { 'CF-Connecting-IP': `198.51.100.${(seq % 200) + 1}` },
    body: { name: 'Ada Example', email, subject: 'Entry question', body: 'Can I still enter the open section?' },
  })
  expect(res.status).toBe(201)
  const { ticketId } = await res.json() as { ticketId: string }
  return { id: ticketId, email }
}

const messagesOf = async (ticketId: string) =>
  (await env.DB.prepare('SELECT id, sender_id, sender_type, body, is_note FROM support_messages WHERE ticket_id = ? ORDER BY created_at, rowid').bind(ticketId)
    .all<{ id: string; sender_id: string | null; sender_type: string; body: string; is_note: number }>()).results ?? []
const statusOf = async (ticketId: string) =>
  (await env.DB.prepare('SELECT status FROM support_tickets WHERE id = ?').bind(ticketId).first<{ status: string }>())?.status
const archived = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM mail_archive').first<{ n: number }>())?.n ?? 0

interface Reply {
  from?: string
  to: string
  body?: string
  messageId?: string
  headers?: Record<string, string>
  subject?: string
}

/** A reply as a mail program sends it, handed to the Worker as Cloudflare would hand it. */
function reply(r: Reply): MailMessage & { forwarded: string[] } {
  const extra = Object.entries(r.headers ?? {})
  const raw = [
    `From: ${r.from ?? 'Ada Example <asker@example.org>'}`,
    `To: Louisiana Chess Association <${r.to}>`,
    `Subject: ${r.subject ?? 'Re: Entry question'}`,
    'Date: Tue, 15 Dec 2026 10:30:00 -0600',
    `Message-ID: ${r.messageId ?? `<reply-${++seq}@example.org>`}`,
    ...extra.map(([name, value]) => `${name}: ${value}`),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    r.body ?? ['Thank you, I will bring my US Chess card.', '', 'On Tue, Dec 15, 2026 at 9:00 AM Louisiana Chess Association <info@louisianachess.org> wrote:', '> Yes, there is room.'].join(CRLF),
    '',
  ].join(CRLF)
  const bytes = new TextEncoder().encode(raw)
  const forwarded: string[] = []
  return {
    from: 'bounce@example.org',
    to: r.to,
    rawSize: bytes.byteLength,
    raw: new Response(bytes).body as ReadableStream<Uint8Array>,
    // Cloudflare hands the Worker every header of the message, its From line among them.
    headers: new Headers([['From', r.from ?? 'Ada Example <asker@example.org>'], ...extra]),
    forward: async (address: string) => { forwarded.push(address) },
    forwarded,
  } as unknown as MailMessage & { forwarded: string[] }
}

const workerEnv = (db: D1Database = env.DB): WorkerEnv =>
  ({ DB: db, MAIL_ARCHIVE: (env as unknown as { MAIL_ARCHIVE: R2Bucket }).MAIL_ARCHIVE, SHARED_INBOX: SHARED })

const addressOf = (ticketId: string) => `info+help-${ticketId}@louisianachess.org`

describe('with the switch unset', () => {
  it('the confirmation and an answer keep their usual reply address', async () => {
    flags.on = false
    const admin = await seedAdmin()
    const request = await openRequest()
    expect((await invoke(adminReplyPost, { method: 'POST', as: admin, params: { id: request.id }, body: { body: 'Yes, there is room.' } })).status).toBe(201)
    const toAsker = emailOutbox.filter((e) => e.to === request.email)
    expect(toAsker).toHaveLength(2)
    for (const mail of toAsker) expect(mail.replyTo).toBeUndefined()
  })

  it('a message sent to a request\'s reply address is kept and passed on, and nothing is filed', async () => {
    const request = await openRequest()
    flags.on = false
    const before = await archived()
    const mail = reply({ from: request.email, to: addressOf(request.id) })
    await handleEmail(mail, workerEnv())
    expect(mail.forwarded).toEqual([SHARED])
    expect(await archived()).toBe(before + 1)
    expect(await messagesOf(request.id)).toHaveLength(1)
  })
})

describe('the emails about a request', () => {
  it('carry the request\'s own reply address: the confirmation and each answer; the note to the organizers does not', async () => {
    const admin = await seedAdmin()
    const request = await openRequest()
    expect((await invoke(adminReplyPost, { method: 'POST', as: admin, params: { id: request.id }, body: { body: 'Yes, there is room.' } })).status).toBe(201)
    const toAsker = emailOutbox.filter((e) => e.to === request.email)
    expect(toAsker.map((e) => e.replyTo)).toEqual([addressOf(request.id), addressOf(request.id)])
    for (const mail of emailOutbox.filter((e) => e.to !== request.email)) expect(mail.replyTo).toBeUndefined()
  })
})

describe('a reply by email', () => {
  it('is added to the request as the person\'s message, without the quoted part, and reopens it', async () => {
    const admin = await seedAdmin()
    const request = await openRequest()
    await invoke(adminReplyPost, { method: 'POST', as: admin, params: { id: request.id }, body: { body: 'Yes, there is room.' } })
    expect(await statusOf(request.id)).toBe('in_progress')
    const before = await archived()

    const mail = reply({ from: `Ada Example <${request.email.toUpperCase()}>`, to: addressOf(request.id) })
    await handleEmail(mail, workerEnv())

    const messages = await messagesOf(request.id)
    expect(messages).toHaveLength(3)
    expect(messages[2]).toMatchObject({ sender_type: 'guest', sender_id: null, body: 'Thank you, I will bring my US Chess card.', is_note: 0 })
    expect(messages[2].id).toMatch(/^msg-mail-[0-9a-f]{32}$/)
    expect(await statusOf(request.id)).toBe('open')
    // It is still mail: kept in the archive and passed on to the shared inbox, as before.
    expect(mail.forwarded).toEqual([SHARED])
    expect(await archived()).toBe(before + 1)
  })

  it('is filed under the member\'s account when the request belongs to one, and the member reads it on the site', async () => {
    const member = await seedMember({ email: 'member.asker@example.org', fullName: 'Ada Example' })
    const request = await openRequest('member.asker@example.org', member)
    await handleEmail(reply({ from: 'member.asker@example.org', to: addressOf(request.id), body: 'One more thing: is there parking?' }), workerEnv())
    const messages = await messagesOf(request.id)
    expect(messages[1]).toMatchObject({ sender_type: 'member', sender_id: member, body: 'One more thing: is there parking?' })
    const read = await (await invoke(memberTicketGet, { method: 'GET', as: member, params: { id: request.id } })).json() as { messages: Array<{ body: string }> }
    expect(read.messages.map((m) => m.body)).toContain('One more thing: is there parking?')
  })

  it('is filed once when the same email arrives twice', async () => {
    const request = await openRequest()
    const twice = { from: request.email, to: addressOf(request.id), messageId: '<same-one@example.org>' }
    await handleEmail(reply(twice), workerEnv())
    await env.DB.prepare(`UPDATE support_tickets SET status = 'resolved' WHERE id = ?`).bind(request.id).run()
    const second = reply(twice)
    await handleEmail(second, workerEnv())
    expect(await messagesOf(request.id)).toHaveLength(2)
    // The second copy changed nothing on the request, and was still passed on.
    expect(await statusOf(request.id)).toBe('resolved')
    expect(second.forwarded).toEqual([SHARED])
  })

  it('files two different replies as two messages', async () => {
    const request = await openRequest()
    await handleEmail(reply({ from: request.email, to: addressOf(request.id), body: 'First.' }), workerEnv())
    await handleEmail(reply({ from: request.email, to: addressOf(request.id), body: 'Second.' }), workerEnv())
    expect((await messagesOf(request.id)).map((m) => m.body)).toEqual(['Can I still enter the open section?', 'First.', 'Second.'])
  })
})

describe('a reply that is not filed leaves the request as it was, and is still kept and passed on', () => {
  async function refused(make: (request: { id: string; email: string }) => Reply, prepare?: (request: { id: string }) => Promise<void>) {
    const request = await openRequest()
    await env.DB.prepare(`UPDATE support_tickets SET status = 'resolved' WHERE id = ?`).bind(request.id).run()
    await prepare?.(request)
    const had = (await messagesOf(request.id)).length
    const before = await archived()
    const mail = reply(make(request))
    await handleEmail(mail, workerEnv())
    expect((await messagesOf(request.id)).length).toBe(had)
    expect(await statusOf(request.id)).toBe('resolved')
    expect(mail.forwarded).toEqual([SHARED])
    expect(await archived()).toBe(before + 1)
  }

  it('from another address', () => refused((r) => ({ from: 'Mallory <mallory@example.org>', to: addressOf(r.id) })))
  it('with a From line that names two addresses', () => refused((r) => ({ from: `${r.email}, mallory@example.org`, to: addressOf(r.id) })))
  it('an automatic reply', () => refused((r) => ({ from: r.email, to: addressOf(r.id), body: 'I am out of the office until Monday.', headers: { 'Auto-Submitted': 'auto-replied' } })))
  it('a bulk message', () => refused((r) => ({ from: r.email, to: addressOf(r.id), headers: { Precedence: 'bulk' } })))
  it('with no words of its own', () => refused((r) => ({ from: r.email, to: addressOf(r.id), body: '> Yes, there is room.' })))
  it('sent to the plain address, with no tag', () => refused((r) => ({ from: r.email, to: 'info@louisianachess.org' })))
  it('sent with another tag', () => refused((r) => ({ from: r.email, to: `info+news-${r.id}@louisianachess.org` })))
  it('once the request has had its day\'s share of emailed replies', () =>
    refused(
      (r) => ({ from: r.email, to: addressOf(r.id), body: 'One too many.' }),
      async (r) => {
        for (let i = 0; i < HELP_REPLIES_PER_DAY; i++) {
          await env.DB.prepare(`INSERT INTO support_messages (id, ticket_id, sender_id, sender_type, body) VALUES (?, ?, NULL, 'guest', 'earlier')`).bind(`msg-mail-earlier-${r.id}-${i}`, r.id).run()
        }
      },
    ))

  it('naming a request that does not exist', async () => {
    const request = await openRequest()
    const mail = reply({ from: request.email, to: addressOf('ticket-1700000000000-zzzzzz') })
    await handleEmail(mail, workerEnv())
    expect(await messagesOf(request.id)).toHaveLength(1)
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM support_messages WHERE ticket_id = 'ticket-1700000000000-zzzzzz'`).first<{ n: number }>()).toEqual({ n: 0 })
    expect(mail.forwarded).toEqual([SHARED])
  })

  it('naming another person\'s request: the tag alone opens nothing', async () => {
    const theirs = await openRequest()
    const mine = await openRequest()
    const mail = reply({ from: mine.email, to: addressOf(theirs.id), body: 'Let me into this one.' })
    await handleEmail(mail, workerEnv())
    expect(await messagesOf(theirs.id)).toHaveLength(1)
    expect(await messagesOf(mine.id)).toHaveLength(1)
  })
})

describe('the mail is never held up by the filing', () => {
  it('is kept and passed on when the request cannot be read', async () => {
    const request = await openRequest()
    const before = await archived()
    const failing = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'prepare') {
          return (sqlText: string) => {
            if (sqlText.includes('support_tickets') || sqlText.includes('support_messages')) throw new Error('database down')
            return target.prepare(sqlText)
          }
        }
        const value = Reflect.get(target, prop)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
    const mail = reply({ from: request.email, to: addressOf(request.id) })
    await expect(handleEmail(mail, workerEnv(failing))).resolves.toBeUndefined()
    expect(mail.forwarded).toEqual([SHARED])
    expect(await archived()).toBe(before + 1)
    expect(await messagesOf(request.id)).toHaveLength(1)
  })
})
