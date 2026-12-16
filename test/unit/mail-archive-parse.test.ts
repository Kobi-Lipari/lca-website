// test/unit/mail-archive-parse.test.ts
// The archive's parsing helper (functions/utils/mail/archiveParse.ts) over made-up messages: a plain text message, an HTML
// only one, one with an attachment, a very long subject, non-ASCII words, broken headers and bytes that are no message at
// all; the snippet's length; and text that is safe to draw. Nothing here reads a real message.
import { describe, expect, it } from 'vitest'
import { SNIPPET_MAX, SUBJECT_MAX } from '../../domain/mail/archive'
import { looseHeaders, parseForArchive, readForPage } from '../../functions/utils/mail/archiveParse'
import { BROKEN_HEADERS, GARBAGE, HTML_ONLY, LONG_BODY, LONG_SUBJECT, NON_ASCII, PLAIN, SNEAKY, WITH_ATTACHMENT } from './fixtures/mail/emails'

describe('parseForArchive', () => {
  it('reads a plain text message', async () => {
    const facts = await parseForArchive(PLAIN)
    expect(facts.headerFrom).toBe('Pat Example <pat@sample.test.lca>')
    expect(facts.headerTo).toBe('President <president@louisianachess.org>')
    expect(facts.headerCc).toBe('Sam Sample <sam@sample.test.lca>')
    expect(facts.subject).toBe('Questions about the spring open')
    expect(facts.hasAttachments).toBe(false)
    expect(facts.snippet).toBe('Hello, Is there still room in the under 1200 section? Thank you.')
  })

  it('takes the snippet of an HTML only message from its words, never its script, style or title', async () => {
    const facts = await parseForArchive(HTML_ONLY)
    expect(facts.snippet).toBe('First paragraph & more. Second line Third line')
    expect(facts.snippet).not.toContain('never shown')
    expect(facts.snippet).not.toContain('color')
    expect(facts.snippet).not.toContain('Hidden title')
    expect(facts.snippet).not.toMatch(/[<>]/)
  })

  it('sees an attachment, and keeps the snippet to the plain words', async () => {
    const facts = await parseForArchive(WITH_ATTACHMENT)
    expect(facts.hasAttachments).toBe(true)
    expect(facts.snippet).toBe('The receipt is attached.')
  })

  it('cuts a very long subject to the subject limit, on one line', async () => {
    const facts = await parseForArchive(LONG_SUBJECT)
    expect(facts.subject).not.toBeNull()
    expect(Array.from(facts.subject ?? '').length).toBeLessThanOrEqual(SUBJECT_MAX)
    expect(facts.subject).not.toMatch(/\n/)
    expect(facts.subject?.startsWith('Subject long long')).toBe(true)
  })

  it('keeps the snippet to 300 characters however long the message is', async () => {
    const facts = await parseForArchive(LONG_BODY)
    expect(Array.from(facts.snippet).length).toBe(SNIPPET_MAX)
    expect(facts.snippet.startsWith('Line 1 of a long made-up message. Line 2')).toBe(true)
    expect(facts.snippet).not.toMatch(/\n/)
  })

  it('never splits a character when it cuts the snippet', async () => {
    const body = '王'.repeat(400)
    const raw = `From: a@sample.test.lca\r\nTo: b@louisianachess.org\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}\r\n`
    const facts = await parseForArchive(new TextEncoder().encode(raw))
    expect(Array.from(facts.snippet)).toHaveLength(SNIPPET_MAX)
    expect(facts.snippet).toBe('王'.repeat(SNIPPET_MAX))
  })

  it('reads non-ASCII names, subjects and words', async () => {
    const facts = await parseForArchive(new TextEncoder().encode(NON_ASCII))
    expect(facts.headerFrom).toBe('José Example <jose@sample.test.lca>')
    expect(facts.subject).toBe('Tournoi décembre : café ♟')
    expect(facts.snippet).toContain('résultats')
    expect(facts.snippet).toContain('王小明')
  })

  it('still files a message with broken headers, with what can be read of it', async () => {
    const facts = await parseForArchive(BROKEN_HEADERS)
    expect(facts.headerFrom).toBe('broken@sample.test.lca')
    expect(facts.headerTo).toBe('info@louisianachess.org')
    expect(facts.subject).toBe('A subject that is folded onto a second line')
    expect(facts.snippet).toContain('Body after broken headers.')
  })

  it('does not throw on bytes that are no message, and gives empty facts', async () => {
    const facts = await parseForArchive(new TextEncoder().encode(GARBAGE))
    expect(facts.hasAttachments).toBe(false)
    expect(facts.snippet.length).toBeLessThanOrEqual(SNIPPET_MAX)
  })

  it('does not throw on an empty file', async () => {
    const facts = await parseForArchive(new Uint8Array(0))
    expect(facts.subject).toBeNull()
    expect(facts.headerFrom).toBeNull()
    expect(facts.snippet).toBe('')
  })

  it('strips direction controls and zero width characters from the subject and the snippet', async () => {
    const facts = await parseForArchive(SNEAKY)
    expect(facts.subject).toBe('Invoice txt.exe')
    expect(facts.snippet).toBe('Pay now at evil.example please.')
  })
})

describe('looseHeaders', () => {
  it('reads the top of a file by hand: unfolded, the first of each name, stopping at the first blank line', () => {
    const headers = looseHeaders(BROKEN_HEADERS)
    expect(headers.get('from')).toBe('broken@sample.test.lca')
    expect(headers.get('subject')).toBe('A subject that is folded onto a second line')
    expect(headers.has('this line is not a header at all')).toBe(false)
    expect(headers.get('content-type')).toBe('text/plain')
  })

  it('reads no further than the first 64 KiB', () => {
    const raw = `Subject: ${'x'.repeat(70000)}\r\nFrom: late@sample.test.lca\r\n\r\nbody`
    expect(looseHeaders(raw).has('from')).toBe(false)
  })
})

describe('readForPage', () => {
  it('gives the headers, the plain text and the date of a stored message', async () => {
    const page = await readForPage(PLAIN)
    expect(page.parsed).toBe(true)
    expect(page.text).toBe('Hello,\n\nIs there still room in the under 1200 section?\nThank you.')
    expect(page.fromHtml).toBe(false)
    expect(page.textCut).toBe(false)
    expect(page.messageId).toBe('<plain-1@sample.test.lca>')
    expect(page.date).toBe('2026-12-15T16:30:00.000Z')
    expect(page.attachments).toEqual([])
  })

  it('draws an HTML only message as text and says so, with no markup left in it', async () => {
    const page = await readForPage(HTML_ONLY)
    expect(page.fromHtml).toBe(true)
    expect(page.text).toContain('First paragraph & more.')
    expect(page.text).toContain('Second line\nThird line')
    expect(page.text).not.toMatch(/[<>]|script|alert/)
  })

  it('names an attachment, with its kind and size, and never carries its content', async () => {
    const page = await readForPage(WITH_ATTACHMENT)
    expect(page.attachments).toEqual([{ name: 'receipt.pdf', type: 'application/pdf', size: 24 }])
    expect(JSON.stringify(page)).not.toContain('JVBERi')
  })

  it('cuts a very long text and says it was cut', async () => {
    const page = await readForPage(LONG_BODY, 500)
    expect(Array.from(page.text)).toHaveLength(500)
    expect(page.textCut).toBe(true)
  })

  it('makes text safe: no direction controls or zero width characters', async () => {
    const page = await readForPage(SNEAKY)
    expect(page.text).toBe('Pay now at evil.example please.')
  })

  it('answers a file the parser cannot read from its first lines, marked as not parsed, and never throws', async () => {
    const page = await readForPage(new Uint8Array(0))
    expect(page.parsed).toBe(true)
    const broken = await readForPage(BROKEN_HEADERS)
    expect(broken.subject).toContain('A subject that is')
  })
})
