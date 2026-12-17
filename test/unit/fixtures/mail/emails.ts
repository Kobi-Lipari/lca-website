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

/** The receiving server's own check header, then a plain message: the sender's SPF check failed and nothing passed. */
const withAuth = (authenticationResults: string[], rest: string[] = []): string =>
  join([
    ...authenticationResults.map((value) => `Authentication-Results: ${value}`),
    'From: Odd Sender <odd@sample.test.lca>',
    'To: info@louisianachess.org',
    ...rest,
    'Subject: A made-up offer',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Words in the message.',
    '',
  ])

export const SPF_FAILED = withAuth(['mx.sample.test.lca; dkim=none; spf=fail smtp.mailfrom=odd@sample.test.lca; dmarc=fail'])
export const DKIM_FAILED = withAuth(['mx.sample.test.lca; dkim=fail header.d=sample.test.lca; spf=pass; dmarc=fail'])
/** SPF failed, but a signature passed and so did the policy: mail that went through a list looks like this. */
export const SPF_FAILED_DKIM_PASSED = withAuth(['mx.sample.test.lca; dkim=pass header.d=sample.test.lca; spf=fail; dmarc=pass'])
/** A softfail, a neutral and a none are what honest mail gets from a sender with a loose policy. */
export const SPF_SOFTFAIL = withAuth(['mx.sample.test.lca; dkim=none; spf=softfail; dmarc=none'])
export const ALL_PASSED = withAuth(['mx.sample.test.lca; dkim=pass; spf=pass; dmarc=pass'])
/** The receiving server's header passes; a failure is written lower down, by the sender, and must not count. */
export const FAILURE_BELOW_THE_TOP = withAuth(['mx.sample.test.lca; dkim=pass; spf=pass; dmarc=pass'], ['Authentication-Results: forged.sample.test.lca; spf=fail; dkim=fail'])
/** A message with no Authentication-Results header at all: nothing is known about the sender, so nothing is flagged for it. */
export const NO_AUTH_HEADER = PLAIN

/** No subject, no words and no attachment. */
export const EMPTY_MESSAGE = join([
  'From: empty@sample.test.lca',
  'To: info@louisianachess.org',
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=utf-8',
  '',
  '',
])

/** No subject and no words, but a file: a photo sent from a phone, which is not junk. */
export const FILE_ONLY = join([
  'From: phone@sample.test.lca',
  'To: info@louisianachess.org',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="f1"',
  '',
  '--f1',
  'Content-Type: application/pdf; name="scan.pdf"',
  'Content-Disposition: attachment; filename="scan.pdf"',
  'Content-Transfer-Encoding: base64',
  '',
  'JVBERi0xLjQKJSBtYWRlIHVwIGZpbGUK',
  '--f1--',
  '',
])

/** A subject and no words: a subject line is something to read, so it is not junk. */
export const SUBJECT_ONLY = join([
  'From: short@sample.test.lca',
  'To: info@louisianachess.org',
  'Subject: Call me',
  'Content-Type: text/plain; charset=utf-8',
  '',
  '',
])

/** The text of a long message whose last word is far past the first 300 characters, and inside the first 2,000. */
export const LATE_WORD_BODY = `${'filler '.repeat(100)}needle ${'more '.repeat(600)}`
export const LATE_WORD = join([
  'From: late@sample.test.lca',
  'To: info@louisianachess.org',
  'Subject: A long one',
  'Content-Type: text/plain; charset=utf-8',
  '',
  LATE_WORD_BODY,
  '',
])

/** Two attachments: an HTML page whose name tries to climb out of a folder and break out of its quotes, and a plain text file. */
export const HTML_PAGE_BYTES = '<html><script>window.attachmentRan = true</script><p>A made-up page.</p></html>'
export const TEXT_FILE_BYTES = 'Plain words in a made-up file.\n'
const b64 = (text: string): string => btoa(text)
export const TWO_ATTACHMENTS = join([
  'From: Riley Example <riley@sample.test.lca>',
  'To: treasurer@louisianachess.org',
  'Subject: Two files',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="t1"',
  '',
  '--t1',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Two files are attached.',
  '--t1',
  'Content-Type: text/html; name="page.html"',
  'Content-Disposition: attachment; filename="..\\..\\folder/sneaky \\"page\\".html"',
  'Content-Transfer-Encoding: base64',
  '',
  b64(HTML_PAGE_BYTES),
  '--t1',
  'Content-Type: text/plain; name="notes.txt"',
  'Content-Disposition: attachment; filename="notes.txt"',
  'Content-Transfer-Encoding: base64',
  '',
  b64(TEXT_FILE_BYTES),
  '--t1--',
  '',
])
