// src/areas/governance/search.ts
//
// One search over the minutes, the bylaws and the tournament rules (WS14),
// read from the documents the site already holds: the matching sentence of
// each document, the word marked, and a count for each kind.

import type { ApiGovernanceDocument } from '@/lib/api'

/** The three kinds one search reads. */
export type SearchKind = 'minutes' | 'bylaws' | 'rules'

export const SEARCH_KINDS: readonly SearchKind[] = ['minutes', 'bylaws', 'rules']

export const KIND_WORDS: Record<SearchKind, string> = { minutes: 'Minutes', bylaws: 'Bylaws', rules: 'Rules' }

export interface SearchRow {
  id: string
  kind: SearchKind
  title: string
  year: number | null
  /** The newest stamp the document carries, for its "Last updated". */
  stamp: string
  /** The sentence that matched; the document's opening when the search is empty. */
  sentence: string
}

export interface SearchResult {
  rows: SearchRow[]
  counts: Record<SearchKind, number>
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' }

/** The words of a stored document: no tags, no entities, one space between words. */
export function plainText(html: string): string {
  return html
    .replace(/<\/(p|li|h[1-6]|div|tr)>/gi, '. ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, ' ')
    .replace(/(\.\s*){2,}/g, '. ')
    .trim()
}

/** The words of a query, lower case, none shorter than one character. */
export function queryWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean)
}

/** The sentences of a text, in order. */
function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean)
}

/** The sentence holding the most of the words, or null when none holds any. */
export function matchingSentence(text: string, words: readonly string[]): string | null {
  let best: string | null = null
  let bestScore = 0
  for (const sentence of sentencesOf(text)) {
    const lower = sentence.toLowerCase()
    const score = words.filter((w) => lower.includes(w)).length
    if (score > bestScore) {
      best = sentence
      bestScore = score
    }
  }
  return best
}

/** A sentence cut into the parts that match a word and the parts that do not, for the page to mark. */
export function markParts(sentence: string, words: readonly string[]): Array<{ text: string; hit: boolean }> {
  if (words.length === 0) return [{ text: sentence, hit: false }]
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(${escaped.join('|')})`, 'gi')
  return sentence.split(pattern).filter((part) => part !== '').map((text) => ({ text, hit: words.includes(text.toLowerCase()) }))
}

function kindOf(category: ApiGovernanceDocument['category']): SearchKind | null {
  return category === 'minutes' || category === 'bylaws' || category === 'rules' ? category : null
}

/** The year a document is filed under. */
export function yearOf(doc: Pick<ApiGovernanceDocument, 'year' | 'doc_date'>): number | null {
  if (doc.year) return doc.year
  const fromDate = doc.doc_date ? Number(doc.doc_date.slice(0, 4)) : NaN
  return Number.isFinite(fromDate) ? fromDate : null
}

/**
 * The documents that match a query, newest first, with the sentence that
 * matched, and how many of each kind matched. With no query every document
 * matches and shows its opening sentence. `year` narrows the rows but not
 * the counts of the year chips, which the caller makes with `yearCounts`.
 */
export function searchDocuments(docs: readonly ApiGovernanceDocument[], query: string, year: number | null = null): SearchResult {
  const words = queryWords(query)
  const counts: Record<SearchKind, number> = { minutes: 0, bylaws: 0, rules: 0 }
  const rows: SearchRow[] = []
  for (const doc of docs) {
    const kind = kindOf(doc.category)
    if (!kind) continue
    const text = doc.content ? plainText(doc.content) : ''
    const haystack = `${doc.title} ${text}`.toLowerCase()
    if (!words.every((w) => haystack.includes(w))) continue
    if (year !== null && yearOf(doc) !== year) continue
    const sentence = words.length === 0 ? (sentencesOf(text)[0] ?? '') : (matchingSentence(text, words) ?? doc.title)
    counts[kind] += 1
    rows.push({ id: doc.id, kind, title: doc.title, year: yearOf(doc), stamp: doc.created_at, sentence })
  }
  rows.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title))
  return { rows, counts }
}

/** The years of the documents that match a query, newest first, with how many each holds. */
export function yearCounts(docs: readonly ApiGovernanceDocument[], query: string): Array<{ year: number; count: number }> {
  const all = searchDocuments(docs, query, null).rows
  const byYear = new Map<number, number>()
  for (const row of all) if (row.year !== null) byYear.set(row.year, (byYear.get(row.year) ?? 0) + 1)
  return [...byYear.entries()].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year)
}

/** "3 matches: 2 in minutes, 1 in bylaws, 0 in rules". */
export function countWords(counts: Record<SearchKind, number>): string {
  const total = SEARCH_KINDS.reduce((sum, k) => sum + counts[k], 0)
  const parts = SEARCH_KINDS.map((k) => `${counts[k]} in ${KIND_WORDS[k].toLowerCase()}`).join(', ')
  return `${total} ${total === 1 ? 'match' : 'matches'}: ${parts}`
}
