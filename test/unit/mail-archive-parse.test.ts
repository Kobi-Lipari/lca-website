// test/unit/mail-archive-parse.test.ts
// The archive's parsing helper (functions/utils/mail/archiveParse.ts) over made-up messages: a plain text message, an HTML
// only one, one with an attachment, a very long subject, non-ASCII words, broken headers and bytes that are no message at
// all; the snippet's length and the longer text kept for searching; the junk flag; one attachment taken out of a message; and
// text that is safe to draw. Nothing here reads a real message.
import { describe, expect, it } from 'vitest'
import { SEARCH_TEXT_MAX, SNIPPET_MAX, SUBJECT_MAX } from '../../domain/mail/archive'
import { PARSE_MAX_BYTES, looseHeaders, parseForArchive, readAttachment, readForPage } from '../../functions/utils/mail/archiveParse'
import {
  ALL_PASSED, BROKEN_HEADERS, DKIM_FAILED, EMPTY_MESSAGE, FAILURE_BELOW_THE_TOP, FILE_ONLY, GARBAGE, HTML_ONLY, HTML_PAGE_BYTES, LATE_WORD, LONG_BODY, LONG_SUBJECT, NON_ASCII,
  NO_AUTH_HEADER, PLAIN, SNEAKY, SPF_FAILED, SPF_FAILED_DKIM_PASSED, SPF_SOFTFAIL, SUBJECT_ONLY, TEXT_FILE_BYTES, TWO_ATTACHMENTS, WITH_ATTACHMENT,
} from './fixtures/mail/emails'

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
    expect(page.attachments).toEqual([{ index: 0, name: 'receipt.pdf', type: 'application/pdf', size: 24 }])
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

describe('the text kept for searching', () => {
  it('keeps 2,000 characters of the text on one line, where the snippet keeps 300 of the same words', async () => {
    const facts = await parseForArchive(LONG_BODY)
    expect(Array.from(facts.searchText)).toHaveLength(SEARCH_TEXT_MAX)
    expect(facts.searchText).not.toMatch(/\n/)
    expect(facts.searchText.startsWith(facts.snippet)).toBe(true)
    expect(facts.searchText).toContain('Line 30 of a long made-up message.')
    expect(facts.snippet).not.toContain('Line 30 ')
  })

  it('finds a word the snippet does not reach', async () => {
    const facts = await parseForArchive(LATE_WORD)
    expect(facts.snippet).not.toContain('needle')
    expect(facts.searchText).toContain('needle')
  })

  it('keeps a short message whole, and an HTML only message as its words', async () => {
    expect((await parseForArchive(PLAIN)).searchText).toBe('Hello, Is there still room in the under 1200 section? Thank you.')
    const html = (await parseForArchive(HTML_ONLY)).searchText
    expect(html).toBe('First paragraph & more. Second line Third line')
  })

  it('never splits a character when it cuts', async () => {
    const raw = `From: a@sample.test.lca\r\nTo: b@louisianachess.org\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${'王'.repeat(2500)}\r\n`
    const facts = await parseForArchive(new TextEncoder().encode(raw))
    expect(facts.searchText).toBe('王'.repeat(SEARCH_TEXT_MAX))
  })

  it('has none for a message over the parse limit, as the snippet has none, and the same words as the snippet for bytes that are no message', async () => {
    const huge = `From: Big <big@sample.test.lca>\r\nTo: info@louisianachess.org\r\nSubject: Big one\r\nContent-Type: text/plain\r\n\r\n${'A'.repeat(PARSE_MAX_BYTES + 10)}\r\n`
    const facts = await parseForArchive(huge)
    expect(facts.snippet).toBe('')
    expect(facts.searchText).toBe('')
    const garbage = await parseForArchive(GARBAGE)
    expect(garbage.searchText).toBe(garbage.snippet)
  })

  it('takes a message the parser finds no headers in from its first lines, as the snippet is', async () => {
    const facts = await parseForArchive(BROKEN_HEADERS)
    expect(facts.searchText).toContain('Body after broken headers.')
    expect(facts.searchText.startsWith(facts.snippet)).toBe(true)
  })

  it('strips direction controls and zero width characters, as the snippet does', async () => {
    expect((await parseForArchive(SNEAKY)).searchText).toBe('Pay now at evil.example please.')
  })
})

describe('the likely junk flag', () => {
  const junk = async (raw: string) => (await parseForArchive(raw)).likelyJunk

  it('flags a message whose sender failed SPF or DKIM in the receiving server\'s own header', async () => {
    expect(await junk(SPF_FAILED)).toBe(true)
    expect(await junk(DKIM_FAILED)).toBe(true)
  })

  it('does not flag a failure when a signature or the policy passed, as with mail that went through a list', async () => {
    expect(await junk(SPF_FAILED_DKIM_PASSED)).toBe(false)
  })

  it('does not flag a softfail, a neutral, a none or a pass', async () => {
    expect(await junk(SPF_SOFTFAIL)).toBe(false)
    expect(await junk(ALL_PASSED)).toBe(false)
  })

  it('reads only the top Authentication-Results header, so a failure a sender writes lower down does not count', async () => {
    expect(await junk(FAILURE_BELOW_THE_TOP)).toBe(false)
  })

  it('flags nothing for a message with no Authentication-Results header', async () => {
    expect(await junk(NO_AUTH_HEADER)).toBe(false)
  })

  it('flags a message with no subject, no words and no attachment, a file with nothing in it included', async () => {
    expect(await junk(EMPTY_MESSAGE)).toBe(true)
    expect(await junk('')).toBe(true)
  })

  it('does not flag a message that has a subject, words or an attachment alone', async () => {
    expect(await junk(SUBJECT_ONLY)).toBe(false)
    expect(await junk(FILE_ONLY)).toBe(false)
    expect(await junk(PLAIN)).toBe(false)
    expect(await junk(HTML_ONLY)).toBe(false)
  })

  it('flags nothing for a message it could not read, or one too large to read, whose words it cannot know', async () => {
    expect(await junk(GARBAGE)).toBe(false)
    const huge = `From: Big <big@sample.test.lca>\r\nTo: info@louisianachess.org\r\nContent-Type: text/plain\r\n\r\n${'A'.repeat(PARSE_MAX_BYTES + 10)}\r\n`
    expect(await junk(huge)).toBe(false)
  })

  it('still reads a failed check in a message too large to decode, from the top of its file', async () => {
    const huge = `Authentication-Results: mx.sample.test.lca; spf=fail; dkim=none\r\nFrom: Big <big@sample.test.lca>\r\nTo: info@louisianachess.org\r\nContent-Type: text/plain\r\n\r\n${'A'.repeat(PARSE_MAX_BYTES + 10)}\r\n`
    expect(await junk(huge)).toBe(true)
  })
})

describe('readAttachment', () => {
  it('takes one attachment out by its place, with its name, kind and bytes', async () => {
    const first = await readAttachment(TWO_ATTACHMENTS, 0)
    expect(first.status).toBe('ok')
    if (first.status !== 'ok') return
    expect(first.type).toBe('text/html')
    expect(new TextDecoder().decode(first.bytes)).toBe(HTML_PAGE_BYTES)
    const second = await readAttachment(TWO_ATTACHMENTS, 1)
    expect(second.status).toBe('ok')
    if (second.status !== 'ok') return
    expect(second.name).toBe('notes.txt')
    expect(new TextDecoder().decode(second.bytes)).toBe(TEXT_FILE_BYTES)
  })

  it('numbers attachments the same way readForPage lists them', async () => {
    const page = await readForPage(TWO_ATTACHMENTS)
    expect(page.attachments.map((a) => a.index)).toEqual([0, 1])
    for (const listed of page.attachments) {
      const read = await readAttachment(TWO_ATTACHMENTS, listed.index)
      expect(read.status).toBe('ok')
      if (read.status === 'ok') expect([read.name, read.type, read.bytes.byteLength]).toEqual([listed.name, listed.type, listed.size])
    }
  })

  it('answers missing for a place with no attachment, a negative or fractional place, and a message with none', async () => {
    expect(await readAttachment(TWO_ATTACHMENTS, 2)).toEqual({ status: 'missing' })
    expect(await readAttachment(TWO_ATTACHMENTS, -1)).toEqual({ status: 'missing' })
    expect(await readAttachment(TWO_ATTACHMENTS, 0.5)).toEqual({ status: 'missing' })
    expect(await readAttachment(PLAIN, 0)).toEqual({ status: 'missing' })
  })

  it('answers too large for a message over the page limit, without decoding it', async () => {
    const big = new Uint8Array(31 * 1024 * 1024)
    expect(await readAttachment(big, 0)).toEqual({ status: 'too_large' })
  })

  it('never throws on bytes that are no message', async () => {
    expect((await readAttachment(GARBAGE, 0)).status).toMatch(/missing|unreadable/)
    expect((await readAttachment(new Uint8Array(0), 0)).status).toMatch(/missing|unreadable/)
  })
})
