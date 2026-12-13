// @vitest-environment jsdom
// test/unit/safe-html.test.ts
//
// The browser's cleaner for stored rich text (src/lib/safeHtml.ts): what the
// editor writes, including the editor's own output run through the real
// editor, and the repo's seed documents, come out unchanged; every attack
// comes out with nothing live in it.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import { safeHtml } from '@/lib/safeHtml'
import { ATTACKS, EDITOR_OUTPUT, liveProblems, seedDocuments } from '../shared/richTextSamples'

describe('what the editor writes is not changed', () => {
  for (const [name, html] of Object.entries(EDITOR_OUTPUT)) {
    it(name, () => expect(safeHtml(html)).toBe(html))
  }

  it('the repo seed documents', () => {
    const docs = seedDocuments(readFileSync('scripts/seed/fixtures.sql', 'utf8'))
    expect(docs.length).toBe(3)
    for (const doc of docs) expect(safeHtml(doc)).toBe(doc)
  })

  it('the real editor, fed a long document, writes only what is kept, unchanged', () => {
    const editor = new Editor({
      extensions: [StarterKit, Link.configure({ openOnClick: false })],
      content: EDITOR_OUTPUT.everything + '<p><a href="javascript:alert(1)">bad</a></p>',
    })
    const written = editor.getHTML()
    expect(written).toContain('rel="noopener noreferrer nofollow"')
    expect(safeHtml(written)).toBe(written)
    editor.destroy()
  })

  it('a link written without rel or target gains rel, nothing else', () => {
    expect(safeHtml('<p><a href="https://example.com/x">x</a></p>')).toBe('<p><a href="https://example.com/x" rel="noopener noreferrer">x</a></p>')
  })

  it('nothing in, nothing out', () => {
    expect(safeHtml('')).toBe('')
    expect(safeHtml(null)).toBe('')
    expect(safeHtml(undefined)).toBe('')
  })
})

describe('attacks are neutralized', () => {
  for (const [name, html] of Object.entries(ATTACKS)) {
    it(name, () => {
      const out = safeHtml(html)
      expect(liveProblems(out)).toEqual([])
      // Words that merely spell an attack stay, escaped as text; what must not be left is a tag or an address.
      expect(out).not.toMatch(/<(?:script|iframe|svg|style|img|math|form|object|embed)|href="(?:javascript|data|vbscript)/i)
      // Cleaning what was already cleaned changes nothing.
      expect(safeHtml(out)).toBe(out)
    })
  }

  it('words around a removed tag stay', () => {
    expect(safeHtml('<p>a</p><script>alert(1)</script><p>b</p>')).toBe('<p>a</p><p>b</p>')
    expect(safeHtml('<div><span>kept words</span></div>')).toBe('kept words')
  })

  it('a link keeps only safe protocols and always gets rel', () => {
    expect(safeHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>')
    expect(safeHtml('<a href="https://example.com" target="_top" rel="opener">x</a>')).toBe('<a href="https://example.com" rel="noopener noreferrer">x</a>')
    expect(safeHtml('<a href="mailto:a@b.org">x</a>')).toBe('<a href="mailto:a@b.org" rel="noopener noreferrer">x</a>')
    expect(safeHtml('<a href="/about">x</a>')).toBe('<a href="/about" rel="noopener noreferrer">x</a>')
  })
})
