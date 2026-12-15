// test/integration/governance-documents-clean.test.ts
//
// The cleaner a governance document passes through before it is saved,
// sanitizeDocumentHtml in functions/utils/richText.ts, run in the Workers
// runtime the site runs on, and the two handlers that save a document. What
// the editor writes, and the repo's seed documents, come out byte for byte;
// every attack comes out with nothing live in it, read a second time by
// parse5 as a browser would; a document that cannot be made safe is refused
// and nothing is stored. Every input is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness } from './harness'
import { seedAdmin } from './factories'
import { sanitizeDocumentHtml } from '../../functions/utils/richText'
import { onRequestPost as createDocument } from '../../functions/api/governance/documents'
import { onRequestPut as updateDocument } from '../../functions/api/governance/documents/[id]'
import { ATTACKS, EDITOR_OUTPUT, liveProblems, seedDocuments } from '../shared/richTextSamples'

const FIXTURES = Object.values(import.meta.glob('../../scripts/seed/fixtures.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0]

beforeEach(resetHarness)

describe('what the editor writes is not changed', () => {
  for (const [name, html] of Object.entries(EDITOR_OUTPUT)) {
    it(name, async () => expect(await sanitizeDocumentHtml(html)).toBe(html))
  }

  it('the repo seed documents', async () => {
    const docs = seedDocuments(FIXTURES)
    expect(docs.length).toBe(3)
    for (const doc of docs) expect(await sanitizeDocumentHtml(doc)).toBe(doc)
  })

  it('a link written without rel gains it, nothing else changes', async () => {
    expect(await sanitizeDocumentHtml('<p><a href="https://example.com/x">x</a></p>')).toBe('<p><a href="https://example.com/x" rel="noopener noreferrer">x</a></p>')
  })
})

describe('attacks are neutralized', () => {
  for (const [name, html] of Object.entries(ATTACKS)) {
    it(name, async () => {
      const out = await sanitizeDocumentHtml(html)
      // Either refused outright, or cleaned to nothing live that cleaning again leaves as it is.
      if (out === null) return
      expect(liveProblems(out)).toEqual([])
      expect(out).not.toMatch(/<(?:script|iframe|svg|style|img|math|form|object|embed)|href="(?:javascript|data|vbscript)/i)
      expect(await sanitizeDocumentHtml(out)).toBe(out)
    })
  }

  it('words around a removed tag stay', async () => {
    expect(await sanitizeDocumentHtml('<p>a</p><script>alert(1)</script><p>b</p>')).toBe('<p>a</p><p>b</p>')
    expect(await sanitizeDocumentHtml('<div><span>kept words</span></div>')).toBe('kept words')
  })

  it('a link keeps only safe protocols and always gets rel', async () => {
    expect(await sanitizeDocumentHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>')
    expect(await sanitizeDocumentHtml('<a href="https://example.com" target="_top" rel="opener">x</a>')).toBe('<a href="https://example.com" rel="noopener noreferrer">x</a>')
    expect(await sanitizeDocumentHtml('<a href="mailto:a@b.org">x</a>')).toBe('<a href="mailto:a@b.org" rel="noopener noreferrer">x</a>')
  })

  it.each([
    ['imgOnerror', '<p></p>'],
    ['onclick', '<p>x</p>'],
    ['jsLinkEntity', '<p><a>x</a></p>'],
    ['dataLink', '<p><a>x</a></p>'],
    ['protocolRelative', '<p><a>x</a></p>'],
    ['svgOnload', '<p>after</p>'],
    ['styleExpr', '<p>x</p>'],
    ['comment', '<p>a</p><p>b</p>'],
    ['attrBreak', '<p><a>x</a></p>'],
    ['relTarget', '<a href="https://example.com" rel="noopener noreferrer">x</a>'],
    ['styleInA', '<a href="https://example.com" rel="noopener noreferrer">x</a>'],
    ['nullBytes', '<p>x</p>'],
    ['iframe', ''],
    ['form', ''],
  ])('%s comes out as exactly this', async (name, expected) => {
    expect(await sanitizeDocumentHtml(ATTACKS[name])).toBe(expected)
  })

  it.each(['textarea', 'noscript', 'nestedSplit', 'nestedBracket'])('%s is refused outright', async (name) => {
    expect(await sanitizeDocumentHtml(ATTACKS[name])).toBeNull()
  })

  it('a script is removed and the words beside it stay', async () => {
    expect(await sanitizeDocumentHtml(ATTACKS.script)).toBe('<p>a</p><p>b</p>')
  })
})

type Doc = { id: string; content: string | null }

describe('the save handlers', () => {
  const base = { category: 'bylaws', title: 'Sample bylaws' }

  async function stored(id: string): Promise<string | null> {
    return (await env.DB.prepare('SELECT content FROM governance_documents WHERE id = ?').bind(id).first<{ content: string | null }>())?.content ?? null
  }

  it('create stores the cleaned document', async () => {
    const admin = await seedAdmin()
    const res = await invoke(createDocument, { method: 'POST', as: admin, body: { ...base, content: '<h2>Article</h2><script>alert(1)</script><p onclick="x">Words</p>' } })
    expect(res.status).toBe(201)
    const { document } = await res.json<{ document: Doc }>()
    expect(document.content).toBe('<h2>Article</h2><p>Words</p>')
    expect(await stored(document.id)).toBe('<h2>Article</h2><p>Words</p>')
  })

  it('create stores what the editor writes as it was written', async () => {
    const admin = await seedAdmin()
    const res = await invoke(createDocument, { method: 'POST', as: admin, body: { ...base, content: EDITOR_OUTPUT.everything } })
    expect(res.status).toBe(201)
    expect((await res.json<{ document: Doc }>()).document.content).toBe(EDITOR_OUTPUT.everything)
  })

  it('create with no content still stores none', async () => {
    const admin = await seedAdmin()
    for (const content of [undefined, null, '']) {
      const res = await invoke(createDocument, { method: 'POST', as: admin, body: { ...base, content, file_url: 'https://example.com/a.pdf' } })
      expect(res.status).toBe(201)
      expect((await res.json<{ document: Doc }>()).document.content).toBeNull()
    }
  })

  it('create refuses content that is not text, and stores nothing', async () => {
    const admin = await seedAdmin()
    const before = await env.DB.prepare('SELECT COUNT(*) AS n FROM governance_documents').first<{ n: number }>()
    const res = await invoke(createDocument, { method: 'POST', as: admin, body: { ...base, content: { html: '<script>' } } })
    expect(res.status).toBe(400)
    const after = await env.DB.prepare('SELECT COUNT(*) AS n FROM governance_documents').first<{ n: number }>()
    expect(after?.n).toBe(before?.n)
  })

  it('update stores the cleaned document', async () => {
    const admin = await seedAdmin()
    const made = await invoke(createDocument, { method: 'POST', as: admin, body: { ...base, content: '<p>Original</p>' } })
    const { document } = await made.json<{ document: Doc }>()
    const res = await invoke(updateDocument, {
      method: 'PUT', as: admin, params: { id: document.id },
      body: { ...base, content: '<p>New <img src=x onerror=alert(1)><a href="javascript:alert(1)">link</a></p>' },
    })
    expect(res.status).toBe(200)
    expect(await stored(document.id)).toBe('<p>New <a>link</a></p>')
  })

  it('update refuses content that is not text and leaves the document as it was', async () => {
    const admin = await seedAdmin()
    const made = await invoke(createDocument, { method: 'POST', as: admin, body: { ...base, content: '<p>Original</p>' } })
    const { document } = await made.json<{ document: Doc }>()
    const res = await invoke(updateDocument, { method: 'PUT', as: admin, params: { id: document.id }, body: { ...base, content: ['<script>'] } })
    expect(res.status).toBe(400)
    expect(await stored(document.id)).toBe('<p>Original</p>')
  })
})

describe('the PDF address of a document (governanceTidy)', () => {
  const base = { category: 'bylaws', title: 'Sample bylaws', content: '<p>Words</p>' }
  type Stored = { id: string; file_url: string | null }
  const stored = async (id: string) =>
    (await env.DB.prepare('SELECT file_url FROM governance_documents WHERE id = ?').bind(id).first<{ file_url: string | null }>())?.file_url ?? null

  it('create keeps a plain https address, trimmed', async () => {
    const admin = await seedAdmin()
    const res = await invoke(createDocument, { method: 'POST', as: admin, body: { ...base, file_url: '  https://example.org/bylaws.pdf ' } })
    expect(res.status).toBe(201)
    const { document } = await res.json<{ document: Stored }>()
    expect(await stored(document.id)).toBe('https://example.org/bylaws.pdf')
  })

  it.each([
    'http://example.org/a.pdf',
    'javascript:alert(1)',
    'data:application/pdf;base64,AAAA',
    '/uploads/a.pdf',
    'https://user:pw@example.org/a.pdf',
    'https://example.org/a b.pdf',
    'https://example.org/<b>.pdf',
    `https://example.org/${'a'.repeat(500)}`,
  ])('create refuses %s and stores nothing', async (file_url) => {
    const admin = await seedAdmin()
    const before = (await env.DB.prepare('SELECT COUNT(*) AS n FROM governance_documents').first<{ n: number }>())!.n
    const res = await invoke(createDocument, { method: 'POST', as: admin, body: { ...base, file_url } })
    expect(res.status).toBe(400)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM governance_documents').first<{ n: number }>())!.n).toBe(before)
  })

  it('update sets, keeps and clears the address, and refuses a bad one', async () => {
    const admin = await seedAdmin()
    const made = await invoke(createDocument, { method: 'POST', as: admin, body: base })
    const { document } = await made.json<{ document: Stored }>()
    const put = (file_url: string | null) => invoke(updateDocument, { method: 'PUT', as: admin, params: { id: document.id }, body: { ...base, file_url } })
    expect((await put('https://example.org/a.pdf')).status).toBe(200)
    expect(await stored(document.id)).toBe('https://example.org/a.pdf')
    expect((await put('http://example.org/a.pdf')).status).toBe(400)
    expect(await stored(document.id)).toBe('https://example.org/a.pdf')
    expect((await put(null)).status).toBe(200)
    expect(await stored(document.id)).toBeNull()
  })

  it('update lets a document keep an address it already had, even one this rule would refuse', async () => {
    const admin = await seedAdmin()
    const made = await invoke(createDocument, { method: 'POST', as: admin, body: base })
    const { document } = await made.json<{ document: Stored }>()
    await env.DB.prepare('UPDATE governance_documents SET file_url = ? WHERE id = ?').bind('/legacy/bylaws.pdf', document.id).run()
    const res = await invoke(updateDocument, { method: 'PUT', as: admin, params: { id: document.id }, body: { ...base, title: 'Renamed', file_url: '/legacy/bylaws.pdf' } })
    expect(res.status).toBe(200)
    expect(await stored(document.id)).toBe('/legacy/bylaws.pdf')
  })
})
