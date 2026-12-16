// src/areas/governance/previewText.ts
//
// The plain words of a governance document's HTML, for the short preview
// under its title on Minutes and Bylaws. A document is a run of blocks
// (headings, paragraphs, list items, table cells), and the text of one block
// ends where the next begins with no space between them in the markup, so
// reading the text alone ran them together ("MinutesLouisiana Chess
// Association Business MeetingSeptember 2"). Each block and each line break
// here counts as a space, and runs of spaces are kept to one (decision 119).

/** Elements that start a new line in the page: their words never join the words beside them. */
const BLOCKS = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BR', 'CAPTION', 'DD', 'DIV', 'DL', 'DT',
  'FIGCAPTION', 'FIGURE', 'FOOTER', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR',
  'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'TABLE', 'TBODY', 'TD', 'TFOOT',
  'TH', 'THEAD', 'TR', 'UL',
])

/** Elements whose content is never words a reader sees. */
const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'])

function collect(node: Node, out: string[]): void {
  if (node.nodeType === 3) {
    out.push(node.nodeValue ?? '')
    return
  }
  if (node.nodeType !== 1 && node.nodeType !== 11) return
  const name = node.nodeType === 1 ? (node as Element).tagName.toUpperCase() : ''
  if (SKIPPED.has(name)) return
  const block = BLOCKS.has(name)
  if (block) out.push(' ')
  node.childNodes.forEach((child) => collect(child, out))
  if (block) out.push(' ')
}

/** The document's words with one space between blocks and no markup, trimmed. */
export function previewText(html: string): string {
  if (!html) return ''
  // A template's content is parsed but never run: no script starts and no picture loads.
  const template = document.createElement('template')
  template.innerHTML = html
  const out: string[] = []
  collect(template.content, out)
  return out.join('').replace(/\s+/g, ' ').trim()
}

/** The preview, cut at a word near `max` characters with an ellipsis when longer. */
export function previewSnippet(html: string, max = 220): string {
  const text = previewText(html)
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}
