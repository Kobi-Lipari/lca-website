// test/unit/mail-archive-domain.test.ts
// The archive's plain rules (domain/mail/archive.ts): file names and keys, addresses, text made safe, the snippet's length,
// and where a message is passed on to (the forward plan and its status).
import { describe, expect, it } from 'vitest'
import {
  ARCHIVE_KEY,
  REMOVE_REASON_MAX,
  REMOVE_REASON_MIN,
  SEARCH_TEXT_MAX,
  SNIPPET_MAX,
  archiveKey,
  authenticationFailed,
  bodyText,
  cutText,
  forwardPlan,
  forwardStatusOf,
  htmlToText,
  isArchiveId,
  isRouteDestination,
  isArchiveKey,
  isLikelyJunk,
  newArchiveId,
  normalizeAddress,
  oneLine,
  readDestinations,
  routeAddressOf,
  routeAddressProblem,
  routeDestinationProblem,
  routeNameOf,
  safeText,
  searchTextOf,
  snippetOf,
  splitPeople,
  storedMonth,
  storedTime,
  withoutPlusTag,
} from '../../domain/mail/archive'

describe('ids, keys and times', () => {
  it('makes 32 lowercase hex digit ids, never the same twice', () => {
    const ids = new Set(Array.from({ length: 50 }, newArchiveId))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(isArchiveId(id)).toBe(true)
  })

  it('files a message under mail/YYYY/MM/<id>.eml by its UTC month', () => {
    const id = 'a'.repeat(32)
    expect(archiveKey(id, new Date('2026-12-16T03:00:00Z'))).toBe(`mail/2026/12/${id}.eml`)
    expect(archiveKey(id, new Date('2027-01-01T00:00:00Z'))).toBe(`mail/2027/01/${id}.eml`)
    expect(isArchiveKey(archiveKey(id, new Date('2026-02-03T00:00:00Z')))).toBe(true)
  })

  it('accepts only the archive own key shape', () => {
    const id = 'b'.repeat(32)
    for (const bad of [
      `mail/2026/13/${id}.eml`, `mail/2026/00/${id}.eml`, `mail/26/12/${id}.eml`, `mail/2026/12/${id}.EML`, `mail/2026/12/${id}.eml/`,
      `scans/2026/12/${id}.eml`, `mail/2026/12/../../x/${id}.eml`, `/mail/2026/12/${id}.eml`, `mail/2026/12/${'B'.repeat(32)}.eml`,
      `mail/2026/12/${'b'.repeat(31)}.eml`, 'mail/2026/12/x.eml', '', null, undefined, 42, `mail/2026/12/${id}.eml\n`,
    ]) expect(isArchiveKey(bad), String(bad)).toBe(false)
    expect(ARCHIVE_KEY.test(`mail/2026/12/${id}.eml`)).toBe(true)
  })

  it('writes and reads the stored time form', () => {
    expect(storedTime(new Date('2026-12-16T15:04:05.678Z'))).toBe('2026-12-16 15:04:05')
    expect(storedMonth('2026-12-16 15:04:05')).toBe('2026-12')
    expect(storedMonth('nonsense')).toBeNull()
  })
})

describe('addresses', () => {
  it('trims, lowercases and takes the plain address of a named one', () => {
    expect(normalizeAddress('  President@LouisianaChess.org ')).toBe('president@louisianachess.org')
    expect(normalizeAddress('Pat Example <PAT@Sample.Test.lca>')).toBe('pat@sample.test.lca')
    expect(normalizeAddress('<a@b.test>')).toBe('a@b.test')
    expect(normalizeAddress('no-at-sign')).toBe('no-at-sign')
  })

  it('drops a +tag from the name part only', () => {
    expect(withoutPlusTag('chair+dues@x.test')).toBe('chair@x.test')
    expect(withoutPlusTag('chair@x.test')).toBe('chair@x.test')
    expect(withoutPlusTag('chair@x+y.test')).toBe('chair@x+y.test')
    expect(withoutPlusTag('+only@x.test')).toBe('+only@x.test')
    expect(withoutPlusTag('plain')).toBe('plain')
  })
})

describe('text', () => {
  it('turns HTML into words: no scripts, styles, comments or tags, entities read, block ends as line breaks', () => {
    const text = htmlToText('<!-- c --><style>a{}</style><p>One &amp; two &lt;b&gt; &#65;&#x42; &nbsp;x</p><ul><li>a</li><li>b</li></ul><script>1</script>')
    expect(text).toContain('One & two <b> AB')
    expect(text).not.toMatch(/style|script|a\{\}/)
    expect(text.split('\n').filter((l) => l.trim()).map((l) => l.trim())).toEqual(['One & two <b> AB  x', 'a', 'b'])
  })

  it('keeps the words of two table cells apart, and each row on its own line', () => {
    expect(htmlToText('<table><tr><th>Item</th><th>Cost</th></tr><tr><td>Entry fee</td><td>$25</td></tr></table>')).toBe('\nItem\tCost\t\n\nEntry fee\t$25\t\n\n')
    expect(snippetOf(htmlToText('<table><tr><td>Entry fee</td><td>$25</td></tr></table>'))).toBe('Entry fee $25')
    expect(safeText(htmlToText('<table><tr><td>Entry fee</td><td>$25</td></tr></table>'))).toBe('Entry fee\t$25')
  })

  it('reads the named signs and accented letters a message is likely to hold, each in its own case', () => {
    expect(htmlToText('&euro;25, &pound;20, 72&deg;, &frac12; point, &laquo;a&raquo; &bull; b&middot;c 3&times;4 8&divide;2')).toBe('\u20ac25, \u00a320, 72\u00b0, 1/2 point, "a" * b\u00b7c 3x4 8/2')
    expect(htmlToText('Ren&eacute;e &Eacute;lan, Fran&ccedil;ois, Bj&ouml;rn, Stra&szlig;e, &Agrave; &yuml;')).toBe('Ren\u00e9e \u00c9lan, Fran\u00e7ois, Bj\u00f6rn, Stra\u00dfe, \u00c0 \u00ff')
    expect(htmlToText('soft&shy;hyphen a&ensp;b')).toBe('softhyphen a b')
  })

  it('leaves a name that is no character as it was written, a name every object answers to included', () => {
    expect(htmlToText('&nosuchname; &constructor; &toString; &__proto__; &hasOwnProperty;')).toBe('&nosuchname; &constructor; &toString; &__proto__; &hasOwnProperty;')
  })

  it('reads a numeric entity that is no character as a space', () => {
    expect(htmlToText('a&#0;b&#xD800;c&#9999999;d')).toBe('a b c d')
  })

  it('reads a comment, script or tag that never ends as it always did, and takes one pass over a long run of them', () => {
    expect(htmlToText('a<!-- b')).toBe('a<!-- b')
    expect(htmlToText('a<script>b')).toBe('ab')
    expect(htmlToText('a<b <c>d <e')).toBe('ad <e')
    expect(htmlToText('<title>t</title>a<TITLE >u</Title  >b<title>c')).toBe(' a bc')
    expect(htmlToText('<p>one</p')).toBe('\none</p')
    const size = 400_000
    const started = performance.now()
    for (const piece of ['<', '<!--', '<p ', '<title ', '<style>', '</p ', '<br ']) htmlToText(piece.repeat(size / piece.length))
    expect(safeText(`${' '.repeat(size)}x`)).toBe('x')
    expect(performance.now() - started).toBeLessThan(3000)
  })

  it('takes one pass when the only tag end belongs to a later break or block end', () => {
    const started = performance.now()
    for (const piece of ['<p ', '<div ', '<li ', '<br ']) {
      for (const last of ['</p>', '<br>', '<br/>']) htmlToText(`${piece.repeat(100_000)}${last}`)
    }
    expect(performance.now() - started).toBeLessThan(3000)
  })

  it('makes text safe: plain line breaks, no hidden or direction control characters, runs of blank lines shortened', () => {
    expect(safeText('a\r\nb\rc\u2028d\n\n\n\n\ne')).toBe('a\nb\nc\nd\n\ne')
    expect(safeText('x\u0000y\u202Ez\u200Bw\ufeffv\u0007u')).toBe('xyzwvu')
    expect(safeText('tab\there')).toBe('tab\there')
    expect(safeText('  padded  \n')).toBe('padded')
  })

  it('cuts by characters, never in the middle of one, and never walks a long text', () => {
    expect(cutText('abc', 5)).toBe('abc')
    expect(cutText('abcdef', 3)).toBe('abc')
    expect(cutText('😀'.repeat(10), 4)).toBe('😀'.repeat(4))
    const long = 'x'.repeat(5_000_000)
    expect(cutText(long, 10)).toBe('x'.repeat(10))
  })

  it('puts a header on one line', () => {
    expect(oneLine('a \n b\t\tc', 100)).toBe('a b c')
    expect(oneLine('x'.repeat(20), 5)).toBe('xxxxx')
  })

  it('keeps a snippet to 300 characters on one line, and gives none for no words', () => {
    const snippet = snippetOf(`${'word '.repeat(200)}\n\nmore`)
    expect(Array.from(snippet).length).toBe(SNIPPET_MAX)
    expect(snippet).not.toMatch(/\n/)
    expect(snippetOf('   ')).toBe('')
    expect(snippetOf('short one')).toBe('short one')
  })

  it('keeps 2,000 characters for searching, on one line, where the snippet keeps 300', () => {
    expect(SEARCH_TEXT_MAX).toBe(2000)
    expect(SNIPPET_MAX).toBe(300)
    const kept = searchTextOf(`${'word '.repeat(1000)}\n\nmore`)
    expect(Array.from(kept).length).toBe(SEARCH_TEXT_MAX)
    expect(kept).not.toMatch(/\n/)
    expect(searchTextOf('   ')).toBe('')
    expect(searchTextOf('short\none')).toBe('short one')
    expect(searchTextOf('王'.repeat(2500))).toBe('王'.repeat(SEARCH_TEXT_MAX))
  })

  it('takes the plain part when it has words, the HTML otherwise, and nothing when neither', () => {
    expect(bodyText({ text: 'plain', html: '<p>html</p>' })).toBe('plain')
    expect(bodyText({ text: '  ', html: '<p>html</p>' }).trim()).toBe('html')
    expect(bodyText({ text: null, html: null })).toBe('')
    expect(bodyText({})).toBe('')
  })
})

describe('where a message is passed on to', () => {
  const SHARED = 'Shared.Inbox@sample.test.lca'

  it('names the route first and the shared inbox last, each once', () => {
    expect(forwardPlan(['one@sample.test.lca', 'two@sample.test.lca'], SHARED)).toEqual(['one@sample.test.lca', 'two@sample.test.lca', 'shared.inbox@sample.test.lca'])
  })

  it('sends an address with no route to the shared inbox alone', () => {
    expect(forwardPlan([], SHARED)).toEqual(['shared.inbox@sample.test.lca'])
  })

  it('does not name the shared inbox twice, however it is written', () => {
    expect(forwardPlan(['SHARED.inbox@sample.test.lca', 'a@sample.test.lca', 'a@sample.test.lca'], SHARED)).toEqual(['shared.inbox@sample.test.lca', 'a@sample.test.lca'])
  })

  it('leaves out anything that is not an address, and gives the route alone when no shared inbox is set', () => {
    expect(forwardPlan(['nonsense', ''], SHARED)).toEqual(['shared.inbox@sample.test.lca'])
    expect(forwardPlan(['a@sample.test.lca'], '')).toEqual(['a@sample.test.lca'])
    expect(forwardPlan([], '')).toEqual([])
  })

  it('reads a stored destinations list, and an empty one for anything that is not a list of addresses', () => {
    expect(readDestinations('["A@Sample.Test.lca"," b@sample.test.lca "]')).toEqual(['a@sample.test.lca', 'b@sample.test.lca'])
    for (const bad of ['', 'not json', '{"a":1}', '"a@b.test"', '[1,null,{}]', null, undefined]) expect(readDestinations(bad as string | null | undefined), String(bad)).toEqual([])
    expect(readDestinations('["nonsense","a@sample.test.lca"]')).toEqual(['a@sample.test.lca'])
  })

  it('ends a run in the status the counts give', () => {
    expect(forwardStatusOf(2, 2)).toBe('forwarded')
    expect(forwardStatusOf(1, 2)).toBe('partial')
    expect(forwardStatusOf(0, 2)).toBe('failed')
    expect(forwardStatusOf(0, 0)).toBe('failed')
  })
})

describe('forwarding addresses', () => {
  it('reads a typed address as the whole LCA address it means, lowercased', () => {
    expect(routeAddressOf('president')).toBe('president@louisianachess.org')
    expect(routeAddressOf('  President@LouisianaChess.org ')).toBe('president@louisianachess.org')
    expect(routeAddressOf('scholastic.director')).toBe('scholastic.director@louisianachess.org')
    expect(routeAddressOf('a')).toBe('a@louisianachess.org')
    expect(routeAddressOf('club_news-2')).toBe('club_news-2@louisianachess.org')
  })

  it.each(['', '  ', 'a b', 'info+tag', 'info@gmail.com', 'info@louisianachess.org.evil.test', '@louisianachess.org', 'a..b', '-info', 'info-', '.info', 'info.', 'in/fo', 'x'.repeat(65), 'in\nfo', 'info@louisianachess.org@louisianachess.org'])('does not read %j as an LCA address', (input) => {
    expect(routeAddressOf(input)).toBeNull()
    expect(routeAddressProblem(input)).toMatch(/before the @/)
  })

  it('names an address by the part before the @', () => {
    expect(routeNameOf('president@louisianachess.org')).toBe('president')
  })

  it('takes a plain email address as somewhere to pass mail on to, in any case, trimmed', () => {
    for (const ok of ['a@b.co', ' Pat.Example+dues@Sample.Test.lca ', 'x_y-z@mail.sample.test.lca']) expect(isRouteDestination(ok), ok).toBe(true)
  })

  it.each(['', 'a', 'a@b', 'a@@b.test', 'a b@sample.test.lca', 'a@sample.test.lca,b@sample.test.lca', '<a@sample.test.lca>', 'a@-sample.test.lca', 'a@sample..test.lca', `${'x'.repeat(65)}@sample.test.lca`, 'a@sample.test.l'])('does not take %j as an email address', (input) => {
    expect(isRouteDestination(input)).toBe(false)
    expect(routeDestinationProblem(input)).toMatch(/is not an email address/)
  })

  it('refuses an LCA address as a place to pass mail on to, because it would come straight back, in any case', () => {
    for (const loop of ['loop@louisianachess.org', 'Loop@LouisianaChess.ORG']) {
      expect(isRouteDestination(loop)).toBe(false)
      expect(routeDestinationProblem(loop)).toMatch(/come straight back here/)
    }
    expect(isRouteDestination('person@mail.louisianachess.org.example.test')).toBe(true)
  })

  it('splits the people typed in a box by lines, commas, semicolons or spaces, lowercased and once each', () => {
    expect(splitPeople('A@x.test\nb@x.test, C@x.test;a@x.test   d@x.test\n\n')).toEqual(['a@x.test', 'b@x.test', 'c@x.test', 'd@x.test'])
    expect(splitPeople('   ')).toEqual([])
  })
})

describe('the likely junk rule', () => {
  it('counts a plain spf=fail or dkim=fail, in any case and with spaces around the equals sign', () => {
    expect(authenticationFailed('mx.test.lca; spf=fail smtp.mailfrom=a@b.test')).toBe(true)
    expect(authenticationFailed('mx.test.lca; dkim=fail header.d=b.test')).toBe(true)
    expect(authenticationFailed('MX.TEST.LCA; SPF = FAIL')).toBe(true)
    expect(authenticationFailed('mx.test.lca; dkim=none; spf=fail; dmarc=fail')).toBe(true)
  })

  it('does not count a softfail, a neutral, a none, an error or a pass', () => {
    for (const result of ['softfail', 'neutral', 'none', 'temperror', 'permerror', 'pass']) expect(authenticationFailed(`mx.test.lca; spf=${result}; dkim=${result}`), result).toBe(false)
  })

  it('does not count a failure when a signature or the policy passed', () => {
    expect(authenticationFailed('mx.test.lca; spf=fail; dkim=pass')).toBe(false)
    expect(authenticationFailed('mx.test.lca; dkim=pass; spf=fail; dmarc=fail')).toBe(false)
    expect(authenticationFailed('mx.test.lca; spf=fail; dmarc=pass')).toBe(false)
    expect(authenticationFailed('mx.test.lca; dkim=fail; dkim=pass')).toBe(false)
  })

  it('does not count a word that only contains the letters, or nothing at all', () => {
    expect(authenticationFailed('mx.test.lca; xspf=fail')).toBe(false)
    expect(authenticationFailed('mx.test.lca; spf=failure')).toBe(false)
    expect(authenticationFailed('')).toBe(false)
    expect(authenticationFailed(null)).toBe(false)
    expect(authenticationFailed(undefined)).toBe(false)
  })

  it('flags a failed check, and an empty message with no attachment, and nothing else', () => {
    const base = { authResults: null, subject: 'Hello', text: 'Words', hasAttachments: false }
    expect(isLikelyJunk(base)).toBe(false)
    expect(isLikelyJunk({ ...base, authResults: 'mx; spf=fail' })).toBe(true)
    expect(isLikelyJunk({ ...base, subject: null, text: '' })).toBe(true)
    expect(isLikelyJunk({ ...base, subject: '   ', text: ' \n ' })).toBe(true)
    expect(isLikelyJunk({ ...base, subject: null, text: '' , hasAttachments: true })).toBe(false)
    expect(isLikelyJunk({ ...base, subject: null })).toBe(false)
    expect(isLikelyJunk({ ...base, text: '' })).toBe(false)
  })

  it('never calls a message empty when its words are not known', () => {
    expect(isLikelyJunk({ authResults: null, subject: null, text: null, hasAttachments: false })).toBe(false)
    expect(isLikelyJunk({ authResults: 'mx; dkim=fail', subject: null, text: null, hasAttachments: false })).toBe(true)
  })
})

describe('the reason for removing a message', () => {
  it('is 10 to 500 characters', () => {
    expect(REMOVE_REASON_MIN).toBe(10)
    expect(REMOVE_REASON_MAX).toBe(500)
  })
})
