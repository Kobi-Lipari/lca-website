// src/components/search/heroSearchAddress.ts
//
// Where the homepage top section's search box sends its words.
import { DEFAULT_QUERY, tournamentQueryString } from '@/areas/events/tournamentFilters'
import { isLive, navEntry, searchOn } from '@/lib/nav'

/**
 * Where the top section's search sends the words: the site search page while
 * that page is open (siteSearch), and the Tournaments page's own search box
 * (its q filter) until then, so the box always goes somewhere that answers.
 * Both addresses come from the nav table.
 */
export function heroSearchAddress(text: string): string {
  const words = text.trim()
  const site = navEntry('search')
  if (searchOn() && isLive('search') && site.href) return words ? `${site.href}?q=${encodeURIComponent(words)}` : site.href
  const tournaments = navEntry('tournaments').href ?? ''
  return `${tournaments}${tournamentQueryString({ ...DEFAULT_QUERY, state: 'all', q: words })}`
}
