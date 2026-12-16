// domain/news/categories.ts
//
// The News page's two filters and its paging, shared by the server (which
// reads them from the address) and the page (which writes them there). Pure
// code: no database, DOM or Workers types.

/** The category of an LCA story, in the order the chips show them. */
export const NEWS_CATEGORIES = ['results', 'announcements', 'clubs', 'scholastic', 'board'] as const
export type NewsCategory = (typeof NEWS_CATEGORIES)[number]

/** The words on each category's chip and on a story's row. */
export const CATEGORY_LABELS: Record<NewsCategory, string> = {
  results: 'Results',
  announcements: 'Announcements',
  clubs: 'Clubs',
  scholastic: 'Scholastic',
  board: 'Board',
}

/** Where a post came from: written on this site, or mirrored from the LCA Facebook page. */
export const NEWS_SOURCES = ['all', 'facebook', 'lca'] as const
export type NewsSourceFilter = (typeof NEWS_SOURCES)[number]

/** The words of the From switch. */
export const SOURCE_LABELS: Record<NewsSourceFilter, string> = {
  all: 'All',
  facebook: 'Facebook',
  lca: 'LCA',
}

/** How many rows Latest adds each time "Load 10 more" is pressed. */
export const NEWS_PAGE_SIZE = 10

/** How many finished events Recent tournaments shows. */
export const RECENT_EVENT_COUNT = 3

/** The category an address names, or null for none or a word that is not one. */
export function parseCategory(value: string | null | undefined): NewsCategory | null {
  return (NEWS_CATEGORIES as readonly string[]).includes(value ?? '') ? (value as NewsCategory) : null
}

/** The source an address names: 'all' for none or a word that is not one. */
export function parseSource(value: string | null | undefined): NewsSourceFilter {
  return (NEWS_SOURCES as readonly string[]).includes(value ?? '') ? (value as NewsSourceFilter) : 'all'
}

/** A four-digit year within the site's life, or null. */
export function parseYear(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}$/.test(value)) return null
  const year = Number(value)
  return year >= 1915 && year <= 2999 ? year : null
}
