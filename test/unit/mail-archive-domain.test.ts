// test/unit/mail-archive-domain.test.ts
// The archive's plain rules (domain/mail/archive.ts): file names and keys, addresses, text made safe, the snippet's length,
// and where a message is passed on to (the forward plan and its status).
import { describe, expect, it } from 'vitest'
import {
  ARCHIVE_KEY,
  SNIPPET_MAX,
  archiveKey,
  bodyText,
  cutText,
  forwardPlan,
  forwardStatusOf,
  htmlToText,
  isArchiveId,
  isArchiveKey,
  newArchiveId,
  normalizeAddress,
  oneLine,
  readDestinations,
  safeText,
  snippetOf,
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

  it('reads a numeric entity that is no character as a space', () => {
    expect(htmlToText('a&#0;b&#xD800;c&#9999999;d')).toBe('a b c d')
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
