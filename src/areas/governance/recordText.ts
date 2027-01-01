// src/areas/governance/recordText.ts
//
// Lays out a stored record for reading. Records were typed or pasted over many
// years: some hold one paragraph for every printed line of a page, some one
// quote around the whole meeting, and headings, lists of officers and sums of
// money are mostly plain lines. This reads the stored markup (already cleaned
// by safeHtml) and gives back the same words as blocks the page can draw:
// headings, paragraphs, a list of who holds what, a ledger.
//
// It never changes, adds or drops a word. Every block's words are the stored
// words in their stored order, and recordBlocks compares the two before it
// answers (the spaces aside); if they ever differ, it gives the stored markup
// back whole, to be drawn as it is.
import type { RecordKind } from '@domain/governance/records'

/** A heading: `level` 1 is a part of the record, 2 a part of a part. `mark` is the number it opens with, when it has one. */
export interface HeadingBlock { type: 'heading'; level: 1 | 2; id: string; mark: string; html: string; text: string }

export type RecordBlock =
  | HeadingBlock
  /** The lines a record opens with: who met, and when. */
  | { type: 'opening'; lines: string[] }
  | { type: 'paragraph'; html: string }
  /** A numbered provision of the bylaws; depth 2 is a lettered one under it. */
  | { type: 'provision'; depth: 1 | 2; mark: string; html: string }
  /** Words that belong to the provision above them. */
  | { type: 'under'; html: string }
  /** "President: A Name", several together. */
  | { type: 'holders'; rows: { label: string; value: string }[] }
  | { type: 'ledger'; rows: { label: string; amount: string; total: boolean }[] }
  /** Resolutions, each standing alone. */
  | { type: 'resolutions'; items: string[] }
  /** Markup kept as it is: a list, a quote, a rule, or a whole record. */
  | { type: 'markup'; html: string }

/** One line of a record: its markup, and its words alone. An empty one is a blank line. */
interface Line { html: string; text: string }
type Piece = Line | { block: string } | { heading: 1 | 2; line: Line }

const INLINE = new Set(['strong', 'b', 'em', 'i', 'u', 's', 'a', 'code'])

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Words with no spaces at all, for comparing one drawing of a record with another. */
const bare = (s: string) => s.replace(/\s+/g, '')
const isLine = (p: Piece): p is Line => 'text' in p

/** The lines of a paragraph, cut at its line breaks; a bold or italic run that crosses a break is closed and opened again. */
function linesOf(el: Element): Line[] {
  const lines: Line[] = []
  let html = ''
  let text = ''
  const open: Element[] = []
  const start = (e: Element) => (e.cloneNode(false) as Element).outerHTML.replace(/<\/[^>]+>$/, '')
  const end = () => {
    lines.push({ html: html.replace(/\s+/g, ' ').trim(), text: text.replace(/\s+/g, ' ').trim() })
    html = open.map(start).join('')
    text = ''
  }
  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) {
        html += escape(child.nodeValue ?? '')
        text += child.nodeValue ?? ''
      } else if (child.nodeType === 1) {
        const e = child as Element
        const tag = e.localName
        if (tag === 'br') {
          html += [...open].reverse().map((o) => `</${o.localName}>`).join('')
          end()
        } else if (INLINE.has(tag)) {
          open.push(e)
          html += start(e)
          walk(e)
          html += `</${tag}>`
          open.pop()
        } else walk(e)
      }
    }
  }
  walk(el)
  end()
  return lines
}

/** The record's own top level: inside the one quote, when a single quote holds the whole of it. */
function topOf(body: Element): Element {
  const filled = Array.from(body.childNodes).filter((n) => (n.textContent ?? '').trim() !== '')
  return filled.length === 1 && filled[0].nodeType === 1 && (filled[0] as Element).localName === 'blockquote' ? topOf(filled[0] as Element) : body
}

function piecesOf(top: Element): Piece[] {
  const out: Piece[] = []
  for (const node of Array.from(top.childNodes)) {
    if (node.nodeType === 3 && (node.nodeValue ?? '').trim()) {
      const text = (node.nodeValue ?? '').replace(/\s+/g, ' ').trim()
      out.push({ html: escape(text), text })
    }
    if (node.nodeType !== 1) continue
    const el = node as Element
    if (el.localName === 'p') out.push(...linesOf(el))
    else if (/^h[1-6]$/.test(el.localName)) {
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (text) out.push({ heading: Number(el.localName[1]) <= 2 ? 1 : 2, line: { html: linesOf(el).map((l) => l.html).filter(Boolean).join(' '), text } })
    } else out.push({ block: el.outerHTML })
  }
  return out
}

/** A line that opens something new even where the line above it ran to the edge: a number, a letter or a bullet. */
const OPENS = /^(\d{1,2}\. [A-Z]|[A-H]\. |[IVX]{1,5}\. |[▪•] ?)/

/** A line that reads "A post: who holds it", or "A post – who holds it". */
const HOLDER = /^((?:[▪•] ?)?[A-Z][^:<–]{1,45}?(?::|\s[–-]))\s+([^<]+)$/

/**
 * The edge of the printed page, in characters, when the lines are its printed lines, one paragraph each; else null: none is longer than a printed line, and most
 * of those followed by another run to about the same edge with no end of a sentence.
 */
function printedLines(pieces: readonly Piece[]): number | null {
  const lines = pieces.filter(isLine).filter((l) => l.text)
  const edge = Math.max(0, ...lines.map((l) => l.text.length))
  if (lines.length < 8 || edge > 140 || edge < 50) return null
  const broken = lines.filter((l) => l.text.length > edge * 0.74 && !/[.!?:;”")]$/.test(l.text))
  return broken.length >= lines.length * 0.25 ? edge : null
}

/** True when a printed line went on to the next: it ran to about the edge, or stopped short of it in mid sentence because the next word did not fit. */
function runsOn(above: string, next: string, edge: number): boolean {
  if (above.length > edge * 0.74) return true
  return !/[.!?:;”")]$/.test(above) && above.length + 1 + (next.split(' ', 1)[0] ?? '').length > edge * 0.88
}

/** The paragraphs: blank lines dropped, and the printed lines of one paragraph put back together. */
function paragraphs(pieces: readonly Piece[], edge: number | null): Piece[] {
  const out: Piece[] = []
  let above: Line | null = null
  for (const piece of pieces) {
    if (!isLine(piece)) {
      out.push(piece)
      above = null
      continue
    }
    if (!piece.text) {
      above = null
      continue
    }
    const last = out[out.length - 1]
    if (edge !== null && above && last && isLine(last) && runsOn(above.text, piece.text, edge) && !OPENS.test(piece.text) && !(HOLDER.test(above.text) && HOLDER.test(piece.text))) {
      // A word cut at the end of a printed line keeps its hyphen and takes its second half.
      const gap = /[\p{L}\p{N}-]-$/u.test(above.text) ? '' : ' '
      last.html += gap + piece.html
      last.text += gap + piece.text
    } else out.push({ ...piece })
    above = piece
  }
  return out
}

const MONEY = /(?:\$ ?)?\(?\d[\d,]*\.\d\d\)?/
const LEDGER_ROW = new RegExp(`^(.*?)\\s*(${MONEY.source}(?: \\d{1,4})?)$`)
const TOTAL = /^(total|beginning|ending|opening|closing|balance)\b/i
/** A day written out: "September 7, 2026". */
const DAY = /\b(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(st|nd|rd|th)?, \d{4}\b/i
const ARTICLE = /^(Article\s+(?:[IVXLC]+|\d+)\s*[:.–—-]?)(\s*[^.]{0,100})$/i

/** The blocks of a record of this kind. Words that could not be laid out whole come back as one block of their own markup. */
export function recordBlocks(safe: string, kind: RecordKind): RecordBlock[] {
  if (!safe.trim()) return []
  const body = new DOMParser().parseFromString(safe, 'text/html').body
  const blocks = layOut(body, kind)
  return bare(blockWords(blocks)) === bare(body.textContent ?? '') ? blocks : [{ type: 'markup', html: safe }]
}

function layOut(body: Element, kind: RecordKind): RecordBlock[] {
  const pieces = piecesOf(topOf(body))
  const lines = pieces.filter(isLine).filter((l) => l.text)
  const ledger = kind === 'treasurer' && lines.filter((l) => MONEY.test(l.text)).length >= 3
  const articles = lines.some((l) => ARTICLE.test(l.text)) || pieces.some((p) => 'heading' in p && ARTICLE.test(p.line.text))
  const ids = new Set<string>()
  const idOf = (text: string) => {
    const article = /^Article\s+([IVXLC]+|\d+)\b/i.exec(text)
    const base = article ? `article-${article[1].toLowerCase()}` : `part-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'record'}`
    let id = base
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`
    ids.add(id)
    return id
  }
  const heading = (line: Line, level: 1 | 2): HeadingBlock => {
    // The number is set apart only where it is plain words at the start of the markup.
    const mark = /^(\d{1,2}\.|[A-H]\.|Article\s+(?:[IVXLC]+|\d+)\s*:)(?=\s)/i.exec(line.html)?.[1] ?? ''
    return { type: 'heading', level, id: idOf(line.text), mark, html: line.html.slice(mark.length).trim(), text: line.text }
  }

  if (kind === 'amendments' && pieces.every((p) => isLine(p) || ('block' in p && /^<[uo]l[\s>]/.test(p.block)))) return resolutions(pieces)

  const parts = paragraphs(pieces, ledger || articles ? null : printedLines(pieces))
  const out: RecordBlock[] = []
  let at = 0
  // The lines a record opens with, before its first sentence: who met, and the day, which tells them from any other short line.
  if (!articles) {
    while (at < 3 && at < parts.length - 1) {
      const p = parts[at]
      if (!isLine(p) || p.text.length > 75 || /[.:;,]$/.test(p.text) || MONEY.test(p.text) || OPENS.test(p.text)) break
      at++
    }
    if (!(parts.slice(0, at) as Line[]).some((l) => DAY.test(l.text))) at = 0
    if (at > 0) out.push({ type: 'opening', lines: (parts.slice(0, at) as Line[]).map((l) => l.html) })
  }

  let inArticle = false
  for (let i = at; i < parts.length; i++) {
    const p = parts[i]
    if ('block' in p) { out.push({ type: 'markup', html: p.block }); continue }
    if ('heading' in p) { inArticle ||= ARTICLE.test(p.line.text); out.push(heading(p.line, p.heading)); continue }
    const last = out[out.length - 1]
    if (articles) {
      const provision = /^(\d{1,2}\.|[a-z]\.)\s+(.*)$/.exec(p.html)
      if (ARTICLE.test(p.text)) { inArticle = true; out.push(heading(p, 1)) }
      else if (/^\d{1,2}\. [A-Z][^.:]{0,40}$/.test(p.text)) out.push(heading(p, 2))
      else if (provision) out.push({ type: 'provision', depth: /^\d/.test(provision[1]) ? 1 : 2, mark: provision[1], html: provision[2] })
      else out.push({ type: inArticle && (last?.type === 'provision' || last?.type === 'under') ? 'under' : 'paragraph', html: p.html })
      continue
    }
    if (ledger) {
      const next = parts[i + 1]
      const row = LEDGER_ROW.exec(p.text)
      const pending = last?.type === 'ledger' ? /^([^:]{2,60}:) (\S.{0,24})$/.exec(p.text) : null
      const add = (label: string, amount: string) => {
        const one = { label, amount, total: TOTAL.test(label) }
        if (last?.type === 'ledger') last.rows.push(one)
        else out.push({ type: 'ledger', rows: [one] })
      }
      if (row && row[1]) add(row[1], row[2])
      // A sum on a line of its own belongs to the words just above it.
      else if (!row && next && isLine(next) && LEDGER_ROW.exec(next.text)?.[1] === '') { add(p.text, next.text); i++ }
      else if (row) add('', row[2])
      // A sum not yet known: "Bulletin #2: Pending".
      else if (pending) add(pending[1], pending[2])
      else if (p.text.length <= 60) out.push(heading(p, /report/i.test(p.text) ? 1 : 2))
      else out.push({ type: 'paragraph', html: p.html })
      continue
    }
    const shouted = p.text.length <= 60 && /[A-Z]{3}/.test(p.text) && p.text === p.text.toUpperCase()
    if (shouted || /^\d{1,2}\. [A-Z].{0,50}$/.test(p.text) && !/[.!?]$/.test(p.text)) out.push(heading(p, 1))
    else if (/^[A-H]\. [A-Z].{0,75}$/.test(p.text) && !/[.!?]$/.test(p.text)) out.push(heading(p, 2))
    else {
      const run = holders(parts, i)
      if (run.length >= 3) { out.push({ type: 'holders', rows: run }); i += run.length - 1 }
      else out.push({ type: 'paragraph', html: p.html })
    }
  }
  return out
}

/** The lines from `from` on that each read "A post: who holds it". */
function holders(parts: readonly Piece[], from: number): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = []
  for (let i = from; i < parts.length; i++) {
    const p = parts[i]
    if (!isLine(p) || p.text.length > 100) break
    const m = HOLDER.exec(p.html)
    if (!m) break
    rows.push({ label: m[1], value: m[2] })
  }
  return rows
}

/** Amendments and resolutions: each list item, and each line outside a list, stands alone. */
function resolutions(pieces: readonly Piece[]): RecordBlock[] {
  const items: string[] = []
  for (const p of pieces) {
    if (isLine(p)) { if (p.text) items.push(p.html) }
    else if ('block' in p) {
      const list = new DOMParser().parseFromString(p.block, 'text/html').body.firstElementChild!
      // A numbered list says its own numbers, which are not in its words, so it is kept as it is.
      if (list.localName === 'ol' || list.querySelector('ul, ol')) return [{ type: 'markup', html: pieces.map((q) => ('block' in q ? q.block : isLine(q) ? `<p>${q.html}</p>` : '')).join('') }]
      for (const li of Array.from(list.children)) {
        const own = Array.from(li.children).some((c) => c.localName === 'p') ? Array.from(li.children).map((c) => c.innerHTML).join('<br>') : li.innerHTML
        if ((li.textContent ?? '').trim()) items.push(own)
      }
    }
  }
  return [{ type: 'resolutions', items }]
}

const words = (html: string) => new DOMParser().parseFromString(html.replace(/<br>/g, ' '), 'text/html').body.textContent ?? ''

/** The words of one block, as they are read. */
export function blockText(block: RecordBlock): string {
  switch (block.type) {
    case 'heading': return block.text
    case 'opening': return block.lines.map(words).join(' ')
    case 'provision': return `${block.mark} ${words(block.html)}`
    case 'holders': return block.rows.map((r) => `${words(r.label)} ${words(r.value)}`).join(' ')
    case 'ledger': return block.rows.map((r) => `${r.label} ${r.amount}`).join(' ')
    case 'resolutions': return block.items.map(words).join(' ')
    default: return words(block.html)
  }
}

/** Every word of the blocks, in order, as they are drawn. */
function blockWords(blocks: readonly RecordBlock[]): string {
  return blocks.map((b) => (b.type === 'heading' ? `${b.mark} ${words(b.html)}` : blockText(b))).join(' ')
}

/** The parts of a record for its contents list: its first-level headings, when there are at least three. */
export function recordParts(blocks: readonly RecordBlock[]): { id: string; label: string }[] {
  const found = blocks.filter((b): b is HeadingBlock => b.type === 'heading' && b.level === 1)
  return found.length >= 3 ? found.map((b) => ({ id: b.id, label: b.text })) : []
}
