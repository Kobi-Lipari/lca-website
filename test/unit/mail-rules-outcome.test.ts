// test/unit/mail-rules-outcome.test.ts
//
// The small files of the mail seam that the byte tests reach only through
// the senders (WS16 step 1): what the two constants mean together
// (functions/utils/mail/rules.ts, read at each call), the retry rule for an
// answer, classifyOnce with configFault (functions/utils/mail/outcome.ts), the seam's answer for a
// sender it holds no transport for (functions/utils/mail/send.ts), and the
// one module that holds every address (domain/mail/addresses.ts), which
// holds today's three values and, since WS16 step 4, each LCA list's
// sender in the form decisions 36 and 37 set from the address map on
// Wednesday, November 11, 2026 (the newsletter's, and since WS16 part 3,
// change C, LCA tournament email's), and nothing more. The
// suite mocks functions/utils/mail/switches over the real
// module and sets the sender in every case, so a value the code ships with
// decides none.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as addresses from '../../domain/mail/addresses'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { DEFAULT_FROM, DEFAULT_REPLY_TO } from '../../functions/utils/email'
import { classifyOnce, configFault } from '../../functions/utils/mail/outcome'
import { senderNow } from '../../functions/utils/mail/rules'
import { SENDER_NAME, deliver } from '../../functions/utils/mail/send'
import type { SendResult } from '../../functions/utils/mail/send'

const flags = vi.hoisted(() => ({ sender: 'ses' }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_SENDER() {
      return flags.sender
    },
  }
})

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

beforeEach(() => {
  flags.sender = 'ses'
})

describe('rules: what the constants mean together, read at each call', () => {
  it('senderNow answers MAIL_SENDER as it is at the call, so a getter on the mocked module decides it', () => {
    expect(senderNow()).toBe('ses')
    flags.sender = 'no-such-service'
    expect(senderNow()).toBe('no-such-service')
    flags.sender = 'ses'
    expect(senderNow()).toBe('ses')
  })
})

describe('outcome: classifyOnce tries a message again only when the answer proves it was not taken', () => {
  const answer = (over: Partial<Extract<SendResult, { ok: false }>>): SendResult => ({ ok: false, error: 'words', ...over })

  it('an accepted message is sent, with or without an id from the service', () => {
    expect(classifyOnce({ ok: true })).toBe('sent')
    expect(classifyOnce({ ok: true, providerId: 'msg-1' })).toBe('sent')
  })

  it('the gate\'s three refusals are never tried again, whatever else the answer carries', () => {
    for (const refusal of ['not_sendable', 'do_not_send', 'opted_out'] as const) {
      expect(classifyOnce(answer({ refused: refusal })), refusal).toBe('never')
      expect(classifyOnce(answer({ refused: refusal, status: 503 })), refusal).toBe('never')
    }
  })

  it('list mail held back by a gate that could not be read, and a call the runtime refused, are tried again later', () => {
    expect(classifyOnce(answer({ gateUnread: true }))).toBe('later')
    expect(classifyOnce(answer({ limitRefused: true }))).toBe('later')
  })

  it('the seam\'s answer for list mail without its headers is never tried again', () => {
    expect(classifyOnce(answer({ refused: 'not_list_mail' }))).toBe('never')
    expect(classifyOnce(answer({ refused: 'not_list_mail', status: 503 }))).toBe('never')
  })

  it('429 and 503 are tried again later; every other status, each other 5xx among them, never', () => {
    for (const status of [429, 503]) expect(classifyOnce(answer({ status })), String(status)).toBe('later')
    for (const status of [400, 404, 408, 409, 422, 428, 430, 500, 501, 502, 504, 599]) expect(classifyOnce(answer({ status })), String(status)).toBe('never')
  })

  it('Amazon\'s codes for a throttle, a pause or a suspended account are tried again later, and any other code never', () => {
    for (const code of ['TooManyRequestsException', 'ThrottlingException', 'Throttling', 'SendingPausedException', 'AccountSuspendedException']) {
      expect(classifyOnce(answer({ code, status: 400 })), code).toBe('later')
    }
    // Since WS16 step 7 MailFromDomainNotVerifiedException is a fault of the account's own setup, tried again later.
    for (const code of ['MessageRejected', 'throttling', 'BadRequestException']) {
      expect(classifyOnce(answer({ code, status: 400 })), code).toBe('never')
    }
  })

  it('the faults of the key and of the account\'s setup of WS16 step 7 are later, and configFault names them, a missing key among them', () => {
    for (const code of ['NotFoundException', 'MailFromDomainNotVerifiedException', 'AccessDeniedException', 'SignatureDoesNotMatch', 'NotAuthorized']) {
      expect(classifyOnce(answer({ code, status: 400 })), code).toBe('later')
      expect(configFault(answer({ code, status: 400 })), code).toBe(true)
    }
    expect(classifyOnce(answer({ keyMissing: true }))).toBe('later')
    expect(configFault(answer({ keyMissing: true }))).toBe(true)
    for (const code of ['TooManyRequestsException', 'SendingPausedException', 'MessageRejected']) expect(configFault(answer({ code, status: 400 })), code).toBe(false)
  })

  it('a key or permission fault is tried again later, and configFault names it and nothing else', () => {
    for (const status of [401, 403]) {
      expect(configFault(answer({ status })), String(status)).toBe(true)
      expect(classifyOnce(answer({ status })), String(status)).toBe('later')
    }
    for (const result of [answer({ status: 400 }), answer({ status: 429 }), answer({ status: 500 }), answer({}), { ok: true } as const]) {
      expect(configFault(result), JSON.stringify(result)).toBe(false)
    }
  })

  it('a request with no answer is never tried again, since it may have reached the service, and neither is a refusal with no status', () => {
    expect(classifyOnce(answer({ noAnswer: true }))).toBe('never')
    expect(classifyOnce(answer({}))).toBe('never')
    expect(classifyOnce({ ok: false, error: 'No transport for no-such-service' })).toBe('never')
  })
})

describe('the seam: a sender it holds no transport for', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('makes no request and answers a refusal without the no-answer mark, which is never tried again', async () => {
    flags.sender = 'no-such-service'
    const requests = vi.fn(async () => new Response('{"id":"sent"}', { status: 200 }))
    vi.stubGlobal('fetch', requests)
    const result = await deliver(
      { DB: {} as D1Database },
      { from: DEFAULT_FROM, to: 'pat.member@example.org', replyTo: DEFAULT_REPLY_TO, subject: 'Fall news', html: '<p>Hi</p>' },
    )
    expect(requests).not.toHaveBeenCalled()
    expect(result).toStrictEqual({ ok: false, error: 'No transport for no-such-service' })
    expect(Object.keys(result)).not.toContain('noAnswer')
    expect(classifyOnce(result)).toBe('never')
  })
})

describe('addresses: today\'s three values and each list\'s sender in one place, and nothing more', () => {
  it('holds exactly the sender of record, the reply-to address, the display name and the newsletter\'s sender, word for word', () => {
    expect(Object.keys(addresses).sort()).toEqual(['DEFAULT_FROM', 'DEFAULT_REPLY_TO', 'LIST_SENDERS', 'SENDER_NAME'])
    expect(addresses.DEFAULT_FROM).toBe('noreply@louisianachess.org')
    expect(addresses.DEFAULT_REPLY_TO).toBe('LouisianaChess@gmail.com')
    expect(addresses.SENDER_NAME).toBe('Louisiana Chess Association')
    // Each list's sender as decisions 36 and 37 set them on Wednesday, November 11, 2026, keyed by the list's own id:
    // the newsletter's, and LCA tournament email's since WS16 part 3, change C.
    expect(addresses.LIST_SENDERS).toEqual({
      [NEWSLETTER_LIST_ID]: { from: 'newsletter@news.louisianachess.org', name: 'Louisiana Chess Association' },
      [TOURNAMENTS_LIST_ID]: { from: 'tournaments@news.louisianachess.org', name: 'LCA Tournaments' },
    })
  })

  it('is read through email.ts and the seam as the same values, so every old import still finds them', () => {
    expect(DEFAULT_FROM).toBe(addresses.DEFAULT_FROM)
    expect(DEFAULT_REPLY_TO).toBe(addresses.DEFAULT_REPLY_TO)
    expect(SENDER_NAME).toBe(addresses.SENDER_NAME)
  })

  it('writes exactly the two addresses it has always held, the newsletter\'s and, since WS16 part 3, change C, LCA tournament email\'s, no other address and no postal address', () => {
    const code = read('domain/mail/addresses.ts')
      .split('\n')
      .filter((line) => !/^\s*(?:\/\/|\/\*\*|\*)/.test(line))
      .join('\n')
    expect(code.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)).toEqual(['noreply@louisianachess.org', 'LouisianaChess@gmail.com', 'newsletter@news.louisianachess.org', 'tournaments@news.louisianachess.org'])
    expect(code).not.toMatch(/postal|street|P\.?O\.? box|zip/i)
    expect(code.match(/^export const /gm)).toHaveLength(4)
    expect(read('domain/mail/addresses.ts')).not.toMatch(/^\s*import\b/m)
  })
})

describe('the seam\'s new files follow the plain-language rules', () => {
  const FILES = [
    'domain/mail/addresses.ts',
    'functions/utils/mail/switches.ts',
    'functions/utils/mail/rules.ts',
    'functions/utils/mail/send.ts',
    'functions/utils/mail/outcome.ts',
  ]
  const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
  const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
  const TOOLS = new RegExp(`\\b(${['cla' + 'ude', 'anthr' + 'opic', 'chat' + 'gpt', 'open' + 'ai', 'copi' + 'lot', 'gem' + 'ini', 'A' + 'I-generated', 'generated ' + 'with', 'co-' + 'authored'].join('|')})\\b|\\b${'A' + 'I'}\\b`, 'i')

  it('holds no em or en dash, no old initials for US Chess and no mention of how it was written', () => {
    for (const file of FILES) {
      const text = read(file)
      expect(text, `${file}: a dash`).not.toMatch(DASHES)
      expect(text, `${file}: old initials`).not.toMatch(OLD_INITIALS)
      expect(text, `${file}: a tool`).not.toMatch(TOOLS)
    }
  })

  it('the seam, its rules and its outcome read no setting of the environment and import no package', () => {
    for (const file of ['functions/utils/mail/switches.ts', 'functions/utils/mail/rules.ts', 'functions/utils/mail/outcome.ts', 'domain/mail/addresses.ts']) {
      const text = read(file)
      expect(text, file).not.toMatch(/process\.|import\.meta/)
      expect(text, file).not.toMatch(/from '(?!\.)/)
    }
  })
})
