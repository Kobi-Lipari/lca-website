// src/components/search/searchModel.ts
//
// What the search panel, the home box and /search show for a query (WS02
// step 10), as plain data so the rules are tested without drawing anything.
//
// The server answers four groups of listed things (tournaments, clubs, news,
// results, champions: GET /api/search, domain/contracts/search.ts). The
// device adds the rest, matched with the same normaliser the server uses
// (domain/format/searchText.ts): the site's own pages and the club regions
// (never a person), and, for a signed-in volunteer, "Your tools". A name is
// never matched anywhere: a query that looks like a name or a US Chess ID
// gets one more row, a link out to US Chess's own lookup, which carries the
// text only when the visitor follows it.
import type { SearchGroup, SearchItem } from '@domain/contracts/search'
import { REGIONS } from '@domain/clubs/regions'
import { matchesSearch, normalizeSearchText } from '@domain/format/searchText'
import { FEATURES, type Features } from '@/lib/features'
import { REGION_ALIASES, SEARCH_SYNONYMS, navEntry, searchPages, type NavId } from '@/lib/nav'

/** The shortest and longest search the server reads, in letters and numbers once normalised. */
export const SEARCH_MIN = 2
export const SEARCH_MAX = 64

/** Every group the search shows, in the order it shows them. */
export const GROUP_ORDER = ['tournaments', 'clubs', 'pages', 'news', 'results', 'champions', 'tools'] as const
export type GroupType = (typeof GROUP_ORDER)[number]

/** The heading of each group, when the server has not named it. */
export const GROUP_LABELS: Readonly<Record<GroupType, string>> = {
  tournaments: 'Tournaments',
  clubs: 'Clubs and regions',
  pages: 'Pages',
  news: 'News',
  results: 'Results',
  champions: 'State champions',
  tools: 'Your tools',
}

/** A row's tag: a server tag, or none. */
export type ResultItem = SearchItem

export interface ResultGroup {
  readonly type: GroupType
  readonly label: string
  readonly items: readonly ResultItem[]
}

/** The query as the server reads it: normalised and within its bounds, or null when it is too short or too long to ask. */
export function askable(text: string): string | null {
  const q = normalizeSearchText(text)
  // Counted in characters, as the server counts them, so a letter outside the basic plane is one.
  const size = Array.from(q).length
  return size >= SEARCH_MIN && size <= SEARCH_MAX ? q : null
}

/** The text is too long to ask about: more than the server reads once normalised. */
export function tooLong(text: string): boolean {
  return Array.from(normalizeSearchText(text)).length > SEARCH_MAX
}

/** An eight-digit US Chess ID. */
export function isIdLike(text: string): boolean {
  return /^\d{8}$/.test(text.trim())
}

/**
 * Two to four words of letters, each at least two long, that no group of the
 * site would match as a place or page: the shape of a person's name. The
 * rule only decides whether to offer the link to US Chess; the site matches
 * no name itself.
 */
export function isNameLike(text: string): boolean {
  const words = text.trim().split(/\s+/)
  if (words.length < 2 || words.length > 4) return false
  return words.every((word) => /^[\p{L}][\p{L}'.-]+$/u.test(word))
}

/** Where US Chess looks a player up; the one place a typed name or ID leaves the site, and only when followed. */
export function usChessLookup(text: string): { href: string; label: string } {
  const typed = text.trim().replace(/\s+/g, ' ')
  const href = isIdLike(typed)
    ? `https://www.uschess.org/msa/MbrDtlMain.php?${encodeURIComponent(typed)}`
    : `https://www.uschess.org/datapage/player-search.php?name=${encodeURIComponent(typed)}`
  return { href, label: 'Look up a rating on US Chess ↗' }
}

/** One person's tools: what My LCA holds for them, by the rail's names. */
export interface ToolRow {
  readonly id: string
  readonly title: string
  readonly href: string
}

const REGION_ROWS = REGIONS.map((region) => ({ region, words: normalizeSearchText(region) }))

/** The pages the device matches: every live page's label, and the words parents use for one. */
function pageRows(q: string, features: Features): ResultItem[] {
  const found = new Map<NavId, ResultItem>()
  const live = new Set(searchPages(features))
  for (const id of live) {
    const entry = navEntry(id, features)
    if (entry.href === null) continue
    if (matchesSearch(normalizeSearchText(entry.label), q)) found.set(id, { id: `page:${id}`, title: entry.label, href: entry.href })
  }
  for (const [word, id] of Object.entries(SEARCH_SYNONYMS)) {
    const target = id as NavId
    if (found.has(target) || !live.has(target)) continue
    if (matchesSearch(normalizeSearchText(word), q)) {
      const entry = navEntry(target, features)
      if (entry.href !== null) found.set(target, { id: `page:${target}`, title: entry.label, href: entry.href })
    }
  }
  return [...found.values()]
}

/** The club regions the query names, by their words or by a nickname; each goes to the Clubs page. */
function regionRows(q: string): ResultItem[] {
  const rows: ResultItem[] = []
  const clubs = '/clubs'
  for (const { region, words } of REGION_ROWS) {
    const alias = Object.entries(REGION_ALIASES).some(([nick, target]) => target === region && matchesSearch(normalizeSearchText(nick), q))
    if (matchesSearch(words, q) || alias) rows.push({ id: `region:${region}`, title: region, meta: 'Club region', href: clubs })
  }
  return rows
}

/** The groups the device adds for a query, and the rows it merges into the server's clubs group. */
export interface Local {
  readonly pages: readonly ResultItem[]
  readonly regions: readonly ResultItem[]
  readonly tools: readonly ResultItem[]
}

export function localMatches(text: string, tools: readonly ToolRow[] = [], features: Features = FEATURES): Local {
  const q = normalizeSearchText(text)
  if (q === '') return { pages: [], regions: [], tools: [] }
  return {
    pages: pageRows(q, features).slice(0, 5),
    regions: regionRows(q),
    tools: tools.filter((tool) => matchesSearch(normalizeSearchText(tool.title), q)).map((tool) => ({ id: `tool:${tool.id}`, title: tool.title, href: tool.href })),
  }
}

/**
 * The groups for a query in the order of GROUP_ORDER: the server's groups
 * under its own headings, the regions in front of the clubs (five rows at
 * most), then the pages and the tools. A group with no row is left out.
 */
export function buildGroups(server: readonly SearchGroup[], local: Local): ResultGroup[] {
  const byType = new Map<GroupType, ResultGroup>()
  for (const group of server) byType.set(group.type, { type: group.type, label: group.label, items: group.items })
  if (local.regions.length > 0) {
    const clubs = byType.get('clubs')
    byType.set('clubs', {
      type: 'clubs',
      label: clubs?.label ?? GROUP_LABELS.clubs,
      items: [...local.regions, ...(clubs?.items ?? [])].slice(0, 5),
    })
  }
  if (local.pages.length > 0) byType.set('pages', { type: 'pages', label: GROUP_LABELS.pages, items: local.pages })
  if (local.tools.length > 0) byType.set('tools', { type: 'tools', label: GROUP_LABELS.tools, items: local.tools })
  return GROUP_ORDER.flatMap((type) => {
    const group = byType.get(type)
    return group ? [group] : []
  })
}

/** One row of the flat list the keyboard walks. */
export interface FlatRow extends ResultItem {
  readonly group: GroupType | 'lookup'
  /** The US Chess lookup row, which is not a result. */
  readonly lookup?: boolean
}

/** Every row of the groups in order, then the US Chess row when the text is a name or an ID. */
export function flatten(groups: readonly ResultGroup[], text: string): FlatRow[] {
  const rows: FlatRow[] = groups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.type })))
  if (isIdLike(text) || isNameLike(text)) {
    const { href, label } = usChessLookup(text)
    rows.push({ id: 'lookup:uschess', title: label, href, external: true, group: 'lookup', lookup: true })
  }
  return rows
}

/** The words a screen reader hears when the answer changes. */
export function resultsSentence(count: number): string {
  return count === 0 ? 'No results' : count === 1 ? '1 result' : `${count} results`
}

/** Whether a row's address leaves the site. */
export function leavesSite(row: { href: string; external?: boolean }): boolean {
  return row.external === true || /^https?:\/\//.test(row.href)
}

/** The address of /search for a query and a group chip. */
export function searchAddress(text: string, type?: GroupType | null): string {
  const params = new URLSearchParams()
  if (text.trim() !== '') params.set('q', text.trim())
  if (type) params.set('type', type)
  const query = params.toString()
  return query === '' ? '/search' : `/search?${query}`
}

/** The id of the option at an index of a listbox. */
export const optionId = (listId: string, index: number) => `${listId}-opt-${index}`
