// test/unit/mail-archive-sign-in-links.test.ts
// The one-time links of an email about signing in are taken out of a message's text, of its file and of a file attached to it,
// and everything else is left as it was (domain/mail/signInLinks.ts, functions/utils/mail/archiveLinks.ts). Every address and
// token is made up.
import { describe, expect, it } from 'vitest'
import PostalMime from 'postal-mime'
import { LINK_REMOVED, cutSignInLinks, hasSignInLink } from '../../domain/mail/signInLinks'
import { fileWithoutLinks, messageWithoutLinks } from '../../functions/utils/mail/archiveLinks'
import { parseForArchive, readAttachment, readForPage } from '../../functions/utils/mail/archiveParse'
import { HTML_ONLY, NON_ASCII, PLAIN, TWO_ATTACHMENTS, WITH_ATTACHMENT } from './fixtures/mail/emails'

const SECRET = 'pkce_0123456789abcdefMADEUP'
const LINK = `https://sample.supabase.co/auth/v1/verify?token=${SECRET}&type=recovery&redirect_to=https://www.louisianachess.org/reset-password`
const bytes = (text: string) => new TextEncoder().encode(text)
const text = (b: Uint8Array | null) => new TextDecoder().decode(b!)
const b64 = (s: string) => btoa(s).replace(/.{76}/g, '$&\r\n')
const qp = (s: string) => s.replace(/=/g, '=3D').replace(/.{60}/g, '$&=\r\n')
const mail = (headers: string[], body: string) => ['From: Sign in <no-reply@sample.test.lca>', 'To: info@louisianachess.org', 'Subject: Reset your password', 'MIME-Version: 1.0', ...headers, '', body].join('\r\n')

describe('cutSignInLinks', () => {
  it.each([
    ['the sign-in service', LINK],
    ['its new form', `https://www.louisianachess.org/reset-password?token_hash=${SECRET}&type=recovery`],
    ['a sign-in that came back', `https://www.louisianachess.org/dashboard#access_token=${SECRET}&refresh_token=abc`],
    ['a code in the address', `https://www.louisianachess.org/reset-password?code=${SECRET}`],
    ['inside a click counter', `https://click.sample.test.lca/L0/${encodeURIComponent(LINK)}/1/0100`],
    ['twice inside one', `https://click.sample.test.lca/?u=${encodeURIComponent(encodeURIComponent(LINK))}`],
    ['written with entities', LINK.replace(/&/g, '&amp;')],
    ['with no https', LINK.slice('https://'.length)],
  ])('takes out a link of %s and leaves the words', (_, link) => {
    const out = cutSignInLinks(`Hello,\nFollow this link (${link}). It works once.\nThank you.`)
    expect(out).toBe(`Hello,\nFollow this link (${LINK_REMOVED}). It works once.\nThank you.`)
  })

  it('keeps the button of an HTML message, leading nowhere, and takes out a one-time code beside a link', () => {
    const out = cutSignInLinks(`<p>Hi</p><a class="b" href="${LINK.replace(/&/g, '&amp;')}">Reset password</a><p>Or enter the code: <b>123456</b>, by 5:00 PM.</p>`)
    expect(out).toBe('<p>Hi</p><a class="b" href="#">Reset password</a><p>Or enter the code: <b>[code removed]</b>, by 5:00 PM.</p>')
  })

  it('leaves every other link and number alone', () => {
    const other = 'Your ZIP code 70112, order 123456. https://www.louisianachess.org/events/open?code_of_conduct=1 https://sample.test.lca/verify?id=9 https://new.uschess.org/token-chess '
      + 'https://www.louisianachess.org/mail/preferences?token=abc https://sample.test.lca/?code=abc'
    expect(hasSignInLink(other)).toBe(false)
    expect(cutSignInLinks(other)).toBe(other)
  })

  it('takes the rest of a link that a cut has shortened', () => {
    expect(cutSignInLinks(`Go to ${LINK.slice(0, 60)}`)).toBe(`Go to ${LINK_REMOVED}`)
  })
})

describe('a message file', () => {
  const HTML = `<html><body><p>Hello</p><a href="${LINK.replace(/&/g, '&amp;')}">Reset password</a></body></html>`
  const WORDS = `Hello,\r\n\r\nReset your password: ${LINK}\r\n\r\nIf this was not you, do nothing.`
  const both = (a: [string, string], b: [string, string]) => mail(['Content-Type: multipart/alternative; boundary="=_b (1)"'], [
    '--=_b (1)', 'Content-Type: text/plain; charset=utf-8', `Content-Transfer-Encoding: ${a[0]}`, '', a[1],
    '--=_b (1)', 'Content-Type: text/html; charset=utf-8', `Content-Transfer-Encoding: ${b[0]}`, '', b[1], '--=_b (1)--', ''].join('\r\n'))
  const PARTS = both(['quoted-printable', qp(WORDS.slice(0, 27)) + qp(WORDS.slice(27))], ['base64', b64(HTML)])

  it.each([
    ['plain', mail(['Content-Type: text/plain; charset=utf-8'], WORDS)],
    ['plain, no headers about it', mail([], WORDS)],
    ['quoted printable and base64 parts', PARTS],
    ['7bit parts', both(['7bit', WORDS], ['7bit', HTML])],
    ['passed on inside another message', mail(['Content-Type: multipart/mixed; boundary=out'], ['--out', 'Content-Type: text/plain', '', 'See below.', '--out', 'Content-Type: message/rfc822', '', PARTS, '--out--', ''].join('\r\n'))],
    ['attached as a file', mail(['Content-Type: multipart/mixed; boundary=out'], ['--out', 'Content-Type: text/plain', '', 'See attached.', '--out', 'Content-Type: application/octet-stream; name="mail.eml"', 'Content-Disposition: attachment; filename="mail.eml"', 'Content-Transfer-Encoding: base64', '', b64(PARTS), '--out--', ''].join('\r\n'))],
  ])('%s: the link is gone and the message still reads', async (_, raw) => {
    const out = await messageWithoutLinks(bytes(raw))
    expect(out).not.toBeNull()
    const read = await PostalMime.parse(out!)
    const everything = [text(out), read.text, read.html, ...read.attachments.map((a) => text(new Uint8Array(a.content as ArrayBuffer)))].join('\n')
    for (const form of [everything, everything.replace(/=\r?\n/g, ''), ...everything.split(/\r?\n\r?\n/).map((p) => { try { return atob(p.replace(/\s/g, '')) } catch { return '' } })]) {
      expect(form).not.toContain(SECRET)
    }
    expect(read.subject).toBe('Reset your password')
    expect(everything).toMatch(/Hello|See/)
  })

  it('keeps both parts of an alternative message readable', async () => {
    const read = await PostalMime.parse((await messageWithoutLinks(bytes(PARTS)))!)
    expect(read.text!.trim()).toBe(`Hello,\n\nReset your password: ${LINK_REMOVED}\n\nIf this was not you, do nothing.`)
    expect(read.html).toContain('<a href="#">Reset password</a>')
  })

  it('is the very same bytes when it has none', async () => {
    for (const raw of [PLAIN, HTML_ONLY, WITH_ATTACHMENT, TWO_ATTACHMENTS, NON_ASCII]) {
      const given = bytes(raw)
      expect(await messageWithoutLinks(given)).toBe(given)
    }
  })

  it('is held back when the link cannot be taken out', async () => {
    // Nested deeper than is walked, with the words encoded each time.
    let raw = mail(['Content-Type: text/plain', 'Content-Transfer-Encoding: base64'], b64(WORDS))
    for (let i = 0; i < 20; i += 1) raw = mail([`Content-Type: multipart/mixed; boundary=n${i}`], [`--n${i}`, 'Content-Type: message/rfc822', '', raw, `--n${i}--`, ''].join('\r\n'))
    const out = await messageWithoutLinks(bytes(raw))
    expect(out).toBeNull()
  })

  it('has no link in what the archive files or the page shows', async () => {
    const facts = await parseForArchive(bytes(PARTS))
    expect(facts.snippet).toBe(`Hello, Reset your password: ${LINK_REMOVED} If this was not you, do nothing.`)
    expect(facts.searchText).toBe(facts.snippet)
    const page = await readForPage(bytes(mail(['Content-Type: text/html'], `<p>Hello</p><p>${LINK.replace(/&/g, '&amp;')}</p>`)))
    expect(page.text).toBe(`Hello\n\n${LINK_REMOVED}`)
  })

  it('has none in a file taken out of it, and another file is not touched', async () => {
    const raw = mail(['Content-Type: multipart/mixed; boundary=out'], ['--out', 'Content-Type: text/plain', '', 'See attached.', '--out', 'Content-Type: text/html; name="mail.html"', 'Content-Disposition: attachment; filename="mail.html"', '', HTML, '--out--', ''].join('\r\n'))
    const file = await readAttachment(bytes(raw), 0)
    expect(file.status).toBe('ok')
    if (file.status === 'ok') expect(text(file.bytes).trim()).toBe('<html><body><p>Hello</p><a href="#">Reset password</a></body></html>')
    const picture = bytes('\u0089PNG made up')
    expect(await fileWithoutLinks(picture, 'image/png', 'a.png')).toBe(picture)
  })
})
