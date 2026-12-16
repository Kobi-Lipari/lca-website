// test/unit/fixtures/mail/emails.ts
//
// Made-up raw messages for the mail archive's tests: each is a whole .eml as the archive Worker would be handed it. Every
// name, address and word in them is invented; no real person or message is behind any of them.
const CRLF = '\r\n'
const join = (lines: string[]): string => lines.join(CRLF)

/** A plain text message from a person to the president's address. */
export const PLAIN = join([
  'From: Pat Example <pat@sample.test.lca>',
  'To: President <president@louisianachess.org>',
  'Cc: Sam Sample <sam@sample.test.lca>',
  'Subject: Questions about the spring open',
  'Date: Tue, 15 Dec 2026 10:30:00 -0600',
  'Message-ID: <plain-1@sample.test.lca>',
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Hello,',
  '',
  'Is there still room in the under 1200 section?',
  'Thank you.',
  '',
])

/** An HTML only message, with a script and a style block that must not reach the text. */
export const HTML_ONLY = join([
  'From: newsletter@sample.test.lca',
  'To: info@louisianachess.org',
  'Subject: Weekly update',
  'MIME-Version: 1.0',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<html><head><style>p { color: red }</style><title>Hidden title</title></head>',
  '<body><script>alert("never shown")</script><p>First <b>paragraph</b> &amp; more.</p>',
  '<div>Second line<br>Third line</div></body></html>',
  '',
])

/** A message with a plain part and one attachment. */
export const WITH_ATTACHMENT = join([
  'From: Riley Example <riley@sample.test.lca>',
  'To: treasurer@louisianachess.org',
  'Subject: Receipt attached',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="b1"',
  '',
  '--b1',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'The receipt is attached.',
  '--b1',
  'Content-Type: application/pdf; name="receipt.pdf"',
  'Content-Disposition: attachment; filename="receipt.pdf"',
  'Content-Transfer-Encoding: base64',
  '',
  'JVBERi0xLjQKJSBtYWRlIHVwIGZpbGUK',
  '--b1--',
  '',
])

/** A message with a very long subject. */
export const LONG_SUBJECT_TEXT = `Subject ${'long '.repeat(300)}end`
export const LONG_SUBJECT = join([
  'From: long@sample.test.lca',
  'To: info@louisianachess.org',
  `Subject: ${LONG_SUBJECT_TEXT}`,
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Body.',
  '',
])

/** A message with a long plain body, to test the snippet's length. */
export const LONG_BODY_TEXT = Array.from({ length: 200 }, (_, i) => `Line ${i + 1} of a long made-up message.`).join('\n')
export const LONG_BODY = join([
  'From: long@sample.test.lca',
  'To: info@louisianachess.org',
  'Subject: Long body',
  'Content-Type: text/plain; charset=utf-8',
  '',
  ...LONG_BODY_TEXT.split('\n'),
  '',
])

/** A message with non-ASCII words: an encoded subject, an encoded display name and a UTF-8 body. */
export const NON_ASCII = join([
  'From: =?UTF-8?Q?Jos=C3=A9_Example?= <jose@sample.test.lca>',
  'To: info@louisianachess.org',
  'Subject: =?UTF-8?B?VG91cm5vaSBkw6ljZW1icmUgOiBjYWbDqSDimZ8=?=',
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=utf-8',
  'Content-Transfer-Encoding: 8bit',
  '',
  'Bonjour, voici les résultats: Zoë, Müller et 王小明 ont gagné ♟.',
  '',
])

/** Broken headers: a stray line with no colon, a folded subject, and a missing blank line before the body. */
export const BROKEN_HEADERS = join([
  'Received by nobody in particular',
  'From: broken@sample.test.lca',
  'To: info@louisianachess.org',
  'Subject: A subject that is',
  '  folded onto a second line',
  'This line is not a header at all',
  'Content-Type: text/plain',
  '',
  'Body after broken headers.',
  '',
])

/** Not a message: no headers, only bytes. */
export const GARBAGE = '\u0000\u0001\u0002 not a message at all \uffff'

/** A message that tries to pass for something else: direction controls and a zero width space in the text and subject. */
export const SNEAKY = join([
  'From: sneaky@sample.test.lca',
  'To: info@louisianachess.org',
  'Subject: Invoice \u202Etxt.exe\u202C',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Pay now\u200B at \u202Eevil.example\u202C please.',
  '',
])
