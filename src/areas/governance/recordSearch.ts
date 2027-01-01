// src/areas/governance/recordSearch.ts
//
// The Records page's search: every kind of record at once, each match shown
// with the record's own words around it. The words come from the blocks the
// page draws (recordText.ts), so what a search shows is what the record says.
import { markParts, matchingSentence, queryWords } from '@/areas/governance/search'
import { blockText, type RecordBlock } from '@/areas/governance/recordText'

/** How much of a long sentence is shown around the first word that matched. */
const SHOWN = 200

/** A record's words with a break between its blocks, so no sentence runs from one into the next. */
export function recordWords(blocks: readonly RecordBlock[]): string {
  return blocks
    .flatMap((b) => (b.type === 'holders' ? b.rows.map((r) => `${r.label} ${r.value}`) : b.type === 'ledger' ? b.rows.map((r) => `${r.label} ${r.amount}`) : [blockText(b)]))
    .map((t) => t.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

/** True when the title and the words hold every word asked for. An empty query matches everything. */
export function recordMatches(title: string, words: string, query: string): boolean {
  const all = `${title} ${words}`.toLowerCase()
  return queryWords(query).every((w) => all.includes(w))
}

/** The sentence that holds the most of the words asked for, cut around the first of them when it is long, in marked parts; empty when only the title matched. */
export function matchParts(words: string, query: string): Array<{ text: string; hit: boolean }> {
  const asked = queryWords(query)
  let best = ''
  let bestScore = 0
  for (const block of words.split('\n')) {
    const sentence = matchingSentence(block, asked)
    if (!sentence) continue
    const score = asked.filter((w) => sentence.toLowerCase().includes(w)).length
    if (score > bestScore) { best = sentence; bestScore = score }
  }
  if (!best) return []
  if (best.length > SHOWN) {
    const first = Math.min(...asked.map((w) => best.toLowerCase().indexOf(w)).filter((i) => i >= 0))
    const from = Math.max(0, Math.min(first - 60, best.length - SHOWN))
    const start = from === 0 ? 0 : best.indexOf(' ', from) + 1
    const stop = start + SHOWN >= best.length ? best.length : best.lastIndexOf(' ', start + SHOWN)
    best = `${start > 0 ? '… ' : ''}${best.slice(start, stop)}${stop < best.length ? ' …' : ''}`
  }
  return markParts(best, asked)
}
