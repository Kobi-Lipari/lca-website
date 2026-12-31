// test/unit/mail-archive-worker.test.ts
// The archive Worker (workers/mail-archive/src/index.ts) with its bindings mocked: the original is stored, one row is filed,
// the message is passed on to its route and the shared inbox, and mail is never lost: a storage failure still forwards, and a
// message no one accepts is thrown back so Cloudflare bounces it. Every address is made up.
import { describe, expect, it, vi } from 'vitest'
import worker, { handleEmail, routeFor, type Env, type MailMessage } from '../../workers/mail-archive/src/index'
import { PARSE_MAX_BYTES } from '../../functions/utils/mail/archiveParse'
import { DKIM_FAILED, EMPTY_MESSAGE, LATE_WORD, LONG_BODY, PLAIN, SPF_FAILED, SPF_FAILED_DKIM_PASSED, SUBJECT_ONLY, WITH_ATTACHMENT } from './fixtures/mail/emails'

const SHARED = 'shared@sample.test.lca'

interface Run {
  env: Env
  puts: Array<{ key: string; bytes: number; type: string | undefined }>
  inserts: unknown[][]
  routeReads: string[]
  /** What happened, in order: 'put', 'route', 'forward <address>' and 'insert'. */
  order: string[]
}

/** A database that knows the three statements the Worker makes, and a bucket that remembers what is put in it. */
function setup(options: { routes?: Record<string, string>; bucketFails?: boolean; insertFails?: boolean; routeFails?: boolean; shared?: string | undefined } = {}): Run {
  const run: Run = { env: undefined as unknown as Env, puts: [], inserts: [], routeReads: [], order: [] }
  const db = {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          return {
            async first() {
              if (!sql.includes('FROM mail_archive_routes')) throw new Error(`unexpected read: ${sql}`)
              if (options.routeFails) throw new Error('database down')
              run.routeReads.push(String(values[0]))
              run.order.push('route')
              const stored = options.routes?.[String(values[0])]
              return stored === undefined ? null : { destinations: stored }
            },
            async run() {
              if (sql.includes('INSERT INTO mail_archive')) {
                if (options.insertFails) throw new Error('database down')
                run.order.push('insert')
                run.inserts.push(values)
              } else throw new Error(`unexpected write: ${sql}`)
              return { success: true }
            },
          }
        },
      }
    },
  }
  const bucket = {
    async put(key: string, value: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }) {
      if (options.bucketFails) throw new Error('bucket down')
      run.order.push('put')
      run.puts.push({ key, bytes: value.byteLength, type: opts?.httpMetadata?.contentType })
    },
  }
  run.env = { DB: db as unknown as D1Database, MAIL_ARCHIVE: bucket as unknown as R2Bucket, ...('shared' in options ? { SHARED_INBOX: options.shared } : { SHARED_INBOX: SHARED }) }
  return run
}

function message(raw: string, extra: Partial<MailMessage> & { refuse?: string[]; order?: string[] } = {}): MailMessage & { forwarded: string[] } {
  const bytes = new TextEncoder().encode(raw)
  const forwarded: string[] = []
  const { refuse = [], order, ...rest } = extra
  return {
    from: 'Bounce-Address@Sample.Test.lca',
    to: 'President@LouisianaChess.org',
    rawSize: bytes.byteLength,
    raw: new Response(bytes).body as ReadableStream<Uint8Array>,
    headers: new Headers({ subject: 'From the headers' }),
    async forward(destination: string) {
      if (refuse.includes(destination)) throw new Error('destination address not verified')
      order?.push(`forward ${destination}`)
      forwarded.push(destination)
    },
    ...rest,
    forwarded,
  } as MailMessage & { forwarded: string[] }
}

const NOW = new Date('2026-12-16T15:04:05Z')

describe('the archive Worker keeps a message', () => {
  it('stores the original byte for byte under mail/YYYY/MM/<id>.eml and files one row about it', async () => {
    const run = setup()
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(run.puts).toHaveLength(1)
    const [{ key, bytes, type }] = run.puts
    expect(key).toMatch(/^mail\/2026\/12\/[0-9a-f]{32}\.eml$/)
    expect(bytes).toBe(new TextEncoder().encode(PLAIN).byteLength)
    expect(type).toBe('message/rfc822')

    expect(run.inserts).toHaveLength(1)
    const [id, receivedAt, from, to, headerFrom, headerTo, headerCc, subject, size, attachments, snippet, r2Key] = run.inserts[0]
    expect(key).toBe(`mail/2026/12/${String(id)}.eml`)
    expect(receivedAt).toBe('2026-12-16 15:04:05')
    expect(from).toBe('bounce-address@sample.test.lca')
    expect(to).toBe('president@louisianachess.org')
    expect(headerFrom).toBe('Pat Example <pat@sample.test.lca>')
    expect(headerTo).toBe('President <president@louisianachess.org>')
    expect(headerCc).toBe('Sam Sample <sam@sample.test.lca>')
    expect(subject).toBe('Questions about the spring open')
    expect(size).toBe(bytes)
    expect(attachments).toBe(0)
    expect(snippet).toBe('Hello, Is there still room in the under 1200 section? Thank you.')
    expect(r2Key).toBe(key)
  })

  it('files the 2,000 characters of text the list searches, apart from the 300 character snippet, in the same write', async () => {
    const run = setup()
    await handleEmail(message(LONG_BODY), run.env, NOW)
    expect(run.inserts).toHaveLength(1)
    const snippet = run.inserts[0][10]
    const searchText = run.inserts[0][13]
    expect(Array.from(String(snippet))).toHaveLength(300)
    expect(Array.from(String(searchText))).toHaveLength(2000)
    expect(String(searchText).startsWith(String(snippet))).toBe(true)
    expect(String(searchText)).toContain('Line 30 of a long made-up message.')
  })

  it('files a word far down a message into the searchable text and not the snippet', async () => {
    const run = setup()
    await handleEmail(message(LATE_WORD), run.env, NOW)
    expect(String(run.inserts[0][10])).not.toContain('needle')
    expect(String(run.inserts[0][13])).toContain('needle')
  })

  it('names the two new columns in the one insert, with a value for each', async () => {
    const run = setup()
    const writes: string[] = []
    const prepare = run.env.DB.prepare.bind(run.env.DB)
    run.env.DB.prepare = ((sql: string) => { if (sql.includes('INSERT INTO mail_archive')) writes.push(sql); return prepare(sql) }) as D1Database['prepare']
    await handleEmail(message(PLAIN), run.env, NOW)
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatch(/search_text, likely_junk\)/)
    expect(run.inserts[0]).toHaveLength(15)
  })

  it('files an ordinary message as not junk (0), with its text kept for searching', async () => {
    const run = setup()
    await handleEmail(message(PLAIN), run.env, NOW)
    expect(run.inserts[0][14]).toBe(0)
    expect(run.inserts[0][13]).toBe('Hello, Is there still room in the under 1200 section? Thank you.')
  })

  it('files a message whose sender failed SPF or DKIM as likely junk (1), and still passes it on', async () => {
    for (const raw of [SPF_FAILED, DKIM_FAILED]) {
      const run = setup()
      const m = message(raw)
      await handleEmail(m, run.env, NOW)
      expect(run.inserts[0][14]).toBe(1)
      expect(m.forwarded).toEqual([SHARED])
    }
  })

  it('files a failure that a signature or the policy outweighed as not junk', async () => {
    const run = setup()
    await handleEmail(message(SPF_FAILED_DKIM_PASSED), run.env, NOW)
    expect(run.inserts[0][14]).toBe(0)
  })

  it('files a message with nothing in it as likely junk, and one with a subject or a file as not', async () => {
    const empty = setup()
    await handleEmail(message(EMPTY_MESSAGE), empty.env, NOW)
    expect(empty.inserts[0][14]).toBe(1)
    for (const raw of [SUBJECT_ONLY, WITH_ATTACHMENT]) {
      const run = setup()
      await handleEmail(message(raw), run.env, NOW)
      expect(run.inserts[0][14]).toBe(0)
    }
  })

  it('files the flag as 0 and no search text when the file could not be read, and says nothing is junk about what it did not read', async () => {
    const run = setup()
    const m = message(PLAIN)
    Object.defineProperty(m, 'raw', { get() { throw new Error('stream gone') } })
    await handleEmail(m, run.env, NOW)
    expect(run.inserts[0][13]).toBe('')
    expect(run.inserts[0][14]).toBe(0)
  })

  it('files whether it has an attachment', async () => {
    const run = setup()
    await handleEmail(message(WITH_ATTACHMENT), run.env, NOW)
    expect(run.inserts[0][9]).toBe(1)
  })

  it('files a snippet of at most 300 characters', async () => {
    const run = setup()
    const long = `From: a@sample.test.lca\r\nTo: info@louisianachess.org\r\nSubject: s\r\n\r\n${'word '.repeat(500)}\r\n`
    await handleEmail(message(long), run.env, NOW)
    expect(Array.from(String(run.inserts[0][10])).length).toBe(300)
  })

  it('files two messages under two ids', async () => {
    const run = setup()
    await handleEmail(message(PLAIN), run.env, NOW)
    await handleEmail(message(PLAIN), run.env, NOW)
    expect(new Set(run.inserts.map((v) => v[0])).size).toBe(2)
    expect(new Set(run.puts.map((p) => p.key)).size).toBe(2)
  })

  it('files a message with no readable headers all the same', async () => {
    const run = setup()
    await handleEmail(message('\u0000\u0001 bytes, not a message'), run.env, NOW)
    expect(run.inserts).toHaveLength(1)
    expect(run.puts).toHaveLength(1)
  })

  it('files the row with the status the forwarding ended in, in the one write', async () => {
    const run = setup()
    await handleEmail(message(PLAIN), run.env, NOW)
    expect(run.inserts[0][12]).toBe('forwarded')
  })

  it('stores the file, then passes the message on, and only then reads it and files the row', async () => {
    const run = setup({ routes: { 'president@louisianachess.org': '["one@sample.test.lca"]' } })
    await handleEmail(message(PLAIN, { order: run.order }), run.env, NOW)
    expect(run.order).toEqual(['put', 'route', 'forward one@sample.test.lca', `forward ${SHARED}`, 'insert'])
  })

  it('files a message over the parse limit from the top of its file alone, with no snippet, after passing it on', async () => {
    const run = setup()
    const huge = `From: Big <big@sample.test.lca>\r\nTo: info@louisianachess.org\r\nSubject: Big one\r\nContent-Type: multipart/mixed; boundary="b"\r\n\r\n--b\r\n\r\n${'A'.repeat(PARSE_MAX_BYTES + 10)}\r\n--b--\r\n`
    const m = message(huge)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
    const [, , , , headerFrom, , , subject, size, attachments, snippet] = run.inserts[0]
    expect(headerFrom).toBe('Big <big@sample.test.lca>')
    expect(subject).toBe('Big one')
    expect(Number(size)).toBeGreaterThan(PARSE_MAX_BYTES)
    expect(attachments).toBe(1)
    expect(snippet).toBe('')
  })
})

describe('the archive Worker passes a message on', () => {
  it('sends an address with no route to the shared inbox alone', async () => {
    const run = setup()
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
  })

  it('sends it to its route and always to the shared inbox as well, the shared inbox last', async () => {
    const run = setup({ routes: { 'president@louisianachess.org': '["one@sample.test.lca","Two@Sample.Test.lca"]' } })
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual(['one@sample.test.lca', 'two@sample.test.lca', SHARED])
  })

  it('does not forward twice to a person who is also the shared inbox', async () => {
    const run = setup({ routes: { 'president@louisianachess.org': `["${SHARED.toUpperCase()}"]` } })
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
  })

  it('looks up the address as written, then without a +tag', async () => {
    const run = setup({ routes: { 'chair@louisianachess.org': '["chair.person@sample.test.lca"]' } })
    const m = message(PLAIN, { to: 'Chair+Dues@LouisianaChess.org' })
    await handleEmail(m, run.env, NOW)
    expect(run.routeReads).toEqual(['chair+dues@louisianachess.org', 'chair@louisianachess.org'])
    expect(m.forwarded).toEqual(['chair.person@sample.test.lca', SHARED])
  })

  it('reads one route only when the address has no tag', async () => {
    const run = setup()
    await handleEmail(message(PLAIN), run.env, NOW)
    expect(run.routeReads).toEqual(['president@louisianachess.org'])
  })

  it('falls back to the shared inbox when a route is a broken list', async () => {
    const run = setup({ routes: { 'president@louisianachess.org': 'not json' } })
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
  })

  it('still passes it to the shared inbox when the route cannot be read', async () => {
    const run = setup({ routeFails: true })
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
  })
})

describe('the archive Worker never loses mail', () => {
  it('still passes the message on when the bucket fails, and files the row with no file', async () => {
    const run = setup({ bucketFails: true })
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
    expect(run.inserts).toHaveLength(1)
    expect(run.inserts[0][11]).toBeNull()
  })

  it('still passes the message on when the database fails, and stores the file', async () => {
    const run = setup({ insertFails: true })
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
    expect(run.puts).toHaveLength(1)
    expect(run.inserts).toEqual([])
  })

  it('still passes the message on when both fail', async () => {
    const run = setup({ bucketFails: true, insertFails: true })
    const m = message(PLAIN)
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
  })

  it('still passes the message on when its stream cannot be read, filing what the headers say', async () => {
    const run = setup()
    const failing = new ReadableStream<Uint8Array>({ start(controller) { controller.error(new Error('stream broke')) } })
    const m = message(PLAIN, { raw: failing })
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual([SHARED])
    expect(run.puts).toEqual([])
    expect(run.inserts[0][7]).toBe('From the headers')
    expect(run.inserts[0][11]).toBeNull()
  })

  it('throws, so Cloudflare bounces the message, when no destination accepts it, and marks the row failed', async () => {
    const run = setup({ routes: { 'president@louisianachess.org': '["one@sample.test.lca"]' } })
    const m = message(PLAIN, { refuse: ['one@sample.test.lca', SHARED] })
    await expect(handleEmail(m, run.env, NOW)).rejects.toThrow(/could not be passed on to any of 2 addresses/)
    expect(run.inserts[0][12]).toBe('failed')
    expect(run.puts).toHaveLength(1)
  })

  it('does not throw when some destinations accept it: the message is in those boxes and in the archive, and the row says partial', async () => {
    const run = setup({ routes: { 'president@louisianachess.org': '["one@sample.test.lca"]' } })
    const m = message(PLAIN, { refuse: ['one@sample.test.lca'] })
    await expect(handleEmail(m, run.env, NOW)).resolves.toBeUndefined()
    expect(m.forwarded).toEqual([SHARED])
    expect(run.inserts[0][12]).toBe('partial')
  })

  it('still tries every destination after one refuses', async () => {
    const run = setup({ routes: { 'president@louisianachess.org': '["one@sample.test.lca","two@sample.test.lca"]' } })
    const m = message(PLAIN, { refuse: ['one@sample.test.lca'] })
    await handleEmail(m, run.env, NOW)
    expect(m.forwarded).toEqual(['two@sample.test.lca', SHARED])
  })

  it('throws when there is no route and no shared inbox, so nothing is dropped', async () => {
    const run = setup({ shared: undefined })
    const m = message(PLAIN)
    await expect(handleEmail(m, run.env, NOW)).rejects.toThrow(/nowhere to go/)
    expect(m.forwarded).toEqual([])
    expect(run.puts).toHaveLength(1)
  })

  it('writes no address, subject or word of a message to the log', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const run = setup({ bucketFails: true, insertFails: true, routeFails: true })
      await handleEmail(message(PLAIN, { refuse: [SHARED] }), run.env, NOW).catch(() => {})
      const logged = warn.mock.calls.flat().join('\n')
      expect(logged).not.toMatch(/sample\.test\.lca|louisianachess|Questions|spring|Hello/i)
      expect(logged.length).toBeGreaterThan(0)
    } finally {
      warn.mockRestore()
    }
  })
})

describe('the Worker entry and routeFor', () => {
  it('hands each message to handleEmail through the email handler', async () => {
    const run = setup()
    const m = message(PLAIN)
    await worker.email(m as unknown as ForwardableEmailMessage, run.env, {} as ExecutionContext)
    expect(m.forwarded).toEqual([SHARED])
    expect(run.inserts).toHaveLength(1)
  })

  it('routeFor answers no route as an empty list', async () => {
    const run = setup()
    expect(await routeFor(run.env.DB, 'nobody@louisianachess.org')).toEqual([])
  })
})

describe('a message about signing in', () => {
  const link = 'https://sample.supabase.co/auth/v1/verify?token=made-up-token&type=recovery'
  const raw = `From: a@sample.test.lca\r\nTo: president@louisianachess.org\r\nSubject: Reset your password\r\nContent-Type: text/plain\r\n\r\nHello, ${link} works once.\r\n`

  it('is passed on first, then filed and kept without its one-time link', async () => {
    const run = setup()
    await handleEmail(message(raw, { order: run.order }), run.env)
    expect(run.order).toEqual(['put', 'route', `forward ${SHARED}`, 'insert', 'put'])
    expect(run.puts[1].key).toBe(run.puts[0].key)
    expect(run.puts[1].bytes).toBeLessThan(run.puts[0].bytes)
    expect(run.inserts[0]).toContain('Hello, [sign-in link removed] works once.')
    expect(JSON.stringify(run.inserts)).not.toContain('made-up-token')
  })
})
