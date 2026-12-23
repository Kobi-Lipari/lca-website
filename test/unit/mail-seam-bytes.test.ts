// test/unit/mail-seam-bytes.test.ts
//
// What the site's own two senders put in Amazon SES's request, through the
// seam, deliver() in functions/utils/mail/send.ts: sendEmail in
// functions/utils/email.ts and Group email's in
// functions/utils/admin/campaigns.ts, its test send and a campaign's own.
// fetch is stubbed with a recorder, so no request leaves this file, and
// every body is compared with literal strings, key order included. The
// request's signature has its own suites (sigv4 and ses-sender); here its
// address, method and signed headers are held. The failures keep their
// words: sendEmail's throw, the campaign path's error, and the message a
// thrown fetch carries to trySendEmail's log line; and each send is one
// request.
//
// The keys are AWS's documentation key, which opens nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NO_CLEAR_ANSWER_WORDS, processCampaign, sendTestEmail, wrapBrandedEmail, type CampaignEnv } from '../../functions/utils/admin/campaigns'
import { sendEmail, trySendEmail, type EmailEnv } from '../../functions/utils/email'
import { SENDER_NAME, deliver } from '../../functions/utils/mail/send'

/** A request as the recorder keeps it: its body as the bytes the code handed fetch. */
interface Recorded { url: string; method: string; headers: Record<string, string>; body: string }

let recorded: Recorded[]
/** How the stand-in for Amazon SES answers: a status and its body, or 'throw' for a request that never gets an answer. */
let answer: { status: number; body: string } | 'throw'

beforeEach(() => {
  recorded = []
  answer = { status: 200, body: '{"MessageId":"sample-message-id"}' }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    recorded.push({ url: String(input), method: String(init?.method), headers: init?.headers as Record<string, string>, body: String(init?.body) })
    if (answer === 'throw') throw new TypeError('fetch failed')
    return new Response(answer.body, { status: answer.status })
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const KEYS = { SES_ACCESS_KEY_ID: 'AKIDEXAMPLE', SES_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY' }
const URL_ = 'https://email.us-east-1.amazonaws.com/v2/email/outbound-emails'

/** The gate's read for event mail: an empty do-not-send list. */
const emptyListDb = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) } as unknown as D1Database
const ENV: EmailEnv = { DB: emptyListDb, ...KEYS }

const FROM = '"FromEmailAddress":"Louisiana Chess Association <noreply@louisianachess.org>"'
const TAGS = '"ConfigurationSetName":"lca-mail","EmailTags":[{"Name":"kind","Value":"event"}]}'
const utf8 = (data: string) => `{"Data":${data},"Charset":"UTF-8"}`
/** A body with no plain part, its subject and html given as JSON strings. */
const bodyOf = (to: string, replyTo: string, subject: string, html: string, from = FROM) =>
  `{${from},"Destination":{"ToAddresses":["${to}"]},"ReplyToAddresses":["${replyTo}"],"Content":{"Simple":{"Subject":${utf8(subject)},"Body":{"Html":${utf8(html)}}}},${TAGS}`

/** Holds each request's address, method and signed headers, and answers the bodies. */
function bodies(): string[] {
  for (const request of recorded) {
    expect([request.url, request.method]).toEqual([URL_, 'POST'])
    expect(Object.keys(request.headers).sort()).toEqual(['authorization', 'content-type', 'x-amz-date'])
    expect(request.headers['content-type']).toBe('application/json')
    expect(request.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/\d{8}\/us-east-1\/ses\/aws4_request, /)
  }
  return recorded.map((r) => r.body)
}

/** A message with what JSON escapes in it: quotes, a half point, an ampersand, a new line. */
const MESSAGE = {
  to: 'pat.member@example.org',
  subject: 'You\'re registered: Fall "Open", 3½ points to win',
  html: '<p class="lead">Hi Pat &amp; family,</p>',
  text: 'Hi Pat,\nSee you on Sat, Oct 24 at 9:00 AM.',
}

describe('sendEmail through the seam, byte for byte', () => {
  it('(a) with a text part: one request, the html and then the text', async () => {
    await sendEmail(ENV, MESSAGE)
    expect(bodies()).toEqual([
      `{${FROM},"Destination":{"ToAddresses":["pat.member@example.org"]},"ReplyToAddresses":["LouisianaChess@gmail.com"],"Content":{"Simple":{"Subject":{"Data":"You're registered: Fall \\"Open\\", 3½ points to win","Charset":"UTF-8"},"Body":{"Html":{"Data":"<p class=\\"lead\\">Hi Pat &amp; family,</p>","Charset":"UTF-8"},"Text":{"Data":"Hi Pat,\\nSee you on Sat, Oct 24 at 9:00 AM.","Charset":"UTF-8"}}}},${TAGS}`,
    ])
  })

  it('(b) without a text part, or with an empty one: no text key at all', async () => {
    await sendEmail(ENV, { to: MESSAGE.to, subject: 'Registration is open: Fall Open', html: '<p>Hi</p>' })
    await sendEmail(ENV, { to: MESSAGE.to, subject: 'Registration is open: Fall Open', html: '<p>Hi</p>', text: '' })
    const body = bodyOf(MESSAGE.to, 'LouisianaChess@gmail.com', '"Registration is open: Fall Open"', '"<p>Hi</p>"')
    expect(bodies()).toEqual([body, body])
  })

  it('(c) with the message\'s own replyTo: replies go to it, in an array of one', async () => {
    await sendEmail(ENV, { to: 'staff-inbox@example.org', subject: 'Help (from Pat) [Ticket: 1042]', html: '<p>Help</p>', replyTo: 'pat.member@example.org' })
    expect(bodies()).toEqual([bodyOf('staff-inbox@example.org', 'pat.member@example.org', '"Help (from Pat) [Ticket: 1042]"', '"<p>Help</p>"')])
  })

  it('(d) with FROM_EMAIL and REPLY_TO_EMAIL set: the bindings give the From and the reply-to, and a message\'s own replyTo still wins', async () => {
    const env: EmailEnv = { ...ENV, FROM_EMAIL: 'from-binding@example.org', REPLY_TO_EMAIL: 'board@example.org' }
    await sendEmail(env, { to: MESSAGE.to, subject: 'One week to go: Fall Open', html: '<p>Soon</p>' })
    await sendEmail(env, { to: MESSAGE.to, subject: 'Re: Help', html: '<p>Re</p>', replyTo: 'pat.member@example.org' })
    const from = '"FromEmailAddress":"Louisiana Chess Association <from-binding@example.org>"'
    expect(bodies()).toEqual([
      bodyOf(MESSAGE.to, 'board@example.org', '"One week to go: Fall Open"', '"<p>Soon</p>"', from),
      bodyOf(MESSAGE.to, 'pat.member@example.org', '"Re: Help"', '"<p>Re</p>"', from),
    ])
  })
})

// ── Group email ──────────────────────────────────────────────────────

/** What a campaign path ran against the database: each statement and what it was bound with. */
interface Ran { sql: string; args: unknown[] }

/** A stand-in for D1 holding one campaign and one pending recipient, which keeps every statement run against it. */
function campaignDb() {
  const ran: Ran[] = []
  const statement = (sql: string, args: unknown[] = []) => ({
    sql,
    args,
    bind: (...bound: unknown[]) => statement(sql, bound),
    first: async () => {
      ran.push({ sql, args })
      if (sql.startsWith('SELECT subject, body_html')) return { subject: 'Fall news', body_html: '<p>Hi</p>', list_id: null, filter_json: null }
      if (sql.startsWith('SELECT COUNT(*)')) return { count: 0 }
      return null
    },
    all: async () => {
      ran.push({ sql, args })
      return { results: sql.includes('RETURNING id, email, attempts') ? [{ id: 'rcp-1', email: 'pat.member@example.org', attempts: 1, contact_id: null }] : [] }
    },
    run: async () => {
      ran.push({ sql, args })
      return { meta: { changes: 1 } }
    },
  })
  const db = {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: Array<{ sql: string; args: unknown[] }>) => {
      for (const s of statements) ran.push({ sql: s.sql, args: s.args })
      return statements.map((s) => ({ meta: { changes: s.args.includes('rcp-1') ? 1 : 0 }, results: [] }))
    },
  }
  return { db: db as unknown as D1Database, ran }
}

const SITE = { SITE_URL: 'https://www.louisianachess.org' }
const campaignEnv = (db: D1Database, extra: Partial<CampaignEnv> = {}): CampaignEnv => ({ DB: db, ...KEYS, ...SITE, ...extra })
/** The branded page Group email wraps a message in: the body is held around it, byte for byte. */
const branded = (subject: string, bodyHtml: string) => JSON.stringify(wrapBrandedEmail(SITE, subject, bodyHtml))

const FAILED = 'UPDATE email_campaign_recipients SET status = \'failed\', error = ? WHERE id = ? AND status = \'pending\''
const SENT = 'UPDATE email_campaign_recipients SET status = \'sent\', sent_at = datetime(\'now\'), error = NULL WHERE id = ? AND status = \'pending\''

describe('Group email through the seam, byte for byte', () => {
  it('(e) the test send: one recipient, the site\'s reply-to and no plain part', async () => {
    const { db } = campaignDb()
    expect(await sendTestEmail(campaignEnv(db), 'pat.member@example.org', '[TEST] Fall news', '<p>Hi &amp; welcome</p>')).toEqual({ ok: true })
    expect(bodies()).toEqual([bodyOf('pat.member@example.org', 'LouisianaChess@gmail.com', '"[TEST] Fall news"', branded('[TEST] Fall news', '<p>Hi &amp; welcome</p>'))])
  })

  it('(e) the test send with FROM_EMAIL and REPLY_TO_EMAIL set: the bindings give the From and the reply-to', async () => {
    const { db } = campaignDb()
    await sendTestEmail(campaignEnv(db, { FROM_EMAIL: 'from-binding@example.org', REPLY_TO_EMAIL: 'board@example.org' }), 'pat.member@example.org', 'Fall news', '<p>Hi</p>')
    expect(bodies()).toEqual([
      bodyOf('pat.member@example.org', 'board@example.org', '"Fall news"', branded('Fall news', '<p>Hi</p>'), '"FromEmailAddress":"Louisiana Chess Association <from-binding@example.org>"'),
    ])
  })

  it('(e) a campaign\'s own send, as the request path and the sweep make it: the same request, and the recipient marked sent', async () => {
    const { db, ran } = campaignDb()
    expect(await processCampaign(campaignEnv(db), 'cmp-1')).toEqual({ sent: 1, failed: 0, remaining: 0, done: true })
    expect(bodies()).toEqual([bodyOf('pat.member@example.org', 'LouisianaChess@gmail.com', '"Fall news"', branded('Fall news', '<p>Hi</p>'))])
    expect(ran).toContainEqual({ sql: SENT, args: ['rcp-1'] })
  })
})

describe('(f) failures keep their words, and each send is one request', () => {
  const INVALID = 'Amazon SES 400 BadRequestException: Invalid email.'

  it('a refusal: sendEmail throws Amazon\'s words, and Group email\'s test and campaign keep them', async () => {
    answer = { status: 400, body: '{"__type":"BadRequestException","message":"Invalid email."}' }
    await expect(sendEmail(ENV, MESSAGE)).rejects.toThrow(new Error(`Email send failed: ${INVALID}`))
    expect(await sendTestEmail(campaignEnv(campaignDb().db), 'pat.member@example.org', 'Fall news', '<p>Hi</p>')).toEqual({ ok: false, error: INVALID, fromSes: true })
    const { db, ran } = campaignDb()
    expect(await processCampaign(campaignEnv(db), 'cmp-1')).toEqual({ sent: 0, failed: 1, remaining: 0, done: true })
    expect(ran).toContainEqual({ sql: FAILED, args: [INVALID, 'rcp-1'] })
    expect(recorded).toHaveLength(3)
  })

  it('a thrown fetch: its message reaches sendEmail\'s throw, the test send and trySendEmail\'s log line unchanged, and the campaign never tries it again', async () => {
    answer = 'throw'
    await expect(sendEmail(ENV, MESSAGE)).rejects.toThrow(new Error('fetch failed'))
    expect(await sendTestEmail(campaignEnv(campaignDb().db), 'pat.member@example.org', 'Fall news', '<p>Hi</p>')).toEqual({ ok: false, error: 'fetch failed' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await trySendEmail(ENV, MESSAGE)).toBe(false)
    expect(warn.mock.calls).toEqual([['fetch failed']])
    const { db, ran } = campaignDb()
    expect(await processCampaign(campaignEnv(db), 'cmp-1')).toEqual({ sent: 0, failed: 1, remaining: 0, done: true })
    expect(ran).toContainEqual({ sql: FAILED, args: [NO_CLEAR_ANSWER_WORDS, 'rcp-1'] })
    expect(recorded).toHaveLength(4)
  })

  const mail = { from: 'noreply@louisianachess.org', to: MESSAGE.to, replyTo: 'LouisianaChess@gmail.com', subject: 'x', html: '<p>x</p>' } as const

  it('a send that fails is never handed to a second service or tried twice inside the send', async () => {
    for (const next of [{ status: 500, body: 'oops' }, 'throw' as const]) {
      answer = next
      recorded = []
      expect((await deliver(ENV, mail)).ok).toBe(false)
      expect(recorded.map((r) => r.url)).toEqual([URL_])
    }
  })

  it('the seam answers what came of the send: a refusal with its status and words, a thrown request as no answer, and never throws itself', async () => {
    answer = { status: 422, body: 'bad address' }
    expect(await deliver(ENV, mail)).toEqual({ ok: false, status: 422, fromSes: true, error: 'Amazon SES 422: bad address' })
    answer = 'throw'
    expect(await deliver(ENV, mail)).toEqual({ ok: false, noAnswer: true, error: 'fetch failed' })
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw 'not an Error'
    }))
    expect(await deliver(ENV, mail)).toEqual({ ok: false, noAnswer: true, error: 'Unknown send error' })
  })
})

describe('(g) the display name', () => {
  const froms = () => bodies().map((body) => (JSON.parse(body) as { FromEmailAddress: string }).FromEmailAddress)

  it('is SENDER_NAME when a message names none', async () => {
    expect(SENDER_NAME).toBe('Louisiana Chess Association')
    await deliver(ENV, { from: 'noreply@louisianachess.org', to: MESSAGE.to, replyTo: 'LouisianaChess@gmail.com', subject: 'x', html: '<p>x</p>' })
    expect(froms()).toEqual(['Louisiana Chess Association <noreply@louisianachess.org>'])
  })

  it('is the message\'s own when it names one, and nothing else in the request moves', async () => {
    await deliver(ENV, { from: 'noreply@louisianachess.org', fromName: 'Example Chess Club', to: MESSAGE.to, replyTo: 'sample.club@example.org', subject: 'Sample club note', html: '<p>Example words for a sample club note.</p>' })
    expect(bodies()).toEqual([
      bodyOf(MESSAGE.to, 'sample.club@example.org', '"Sample club note"', '"<p>Example words for a sample club note.</p>"', '"FromEmailAddress":"Example Chess Club <noreply@louisianachess.org>"'),
    ])
  })
})
