// src/components/home/topChips.ts
//
// The chips under the homepage's search box (build spec 5.2 and 6): their
// words and the Tournaments filters each opens. The address is the Tournaments
// entry of the nav table with the filters written by tournamentFilters.ts, so
// no path is written here and the chips move with the page.
import { DEFAULT_QUERY, tournamentQueryString, type TournamentQuery } from '@/areas/events/tournamentFilters'
import { FEATURES } from '@/lib/features'
import { navEntry } from '@/lib/nav'

/** The chips under the search box: the words and the filters of the Tournaments page they open. */
export const TOP_CHIPS: ReadonlyArray<{ label: string; filters: Partial<TournamentQuery> }> = [
  { label: 'This weekend', filters: { when: 'weekend' } },
  { label: 'Scholastic', filters: { type: 'scholastic' } },
  { label: 'Rated', filters: { rated: true } },
  { label: 'New Orleans', filters: { city: 'New Orleans' } },
  { label: 'Baton Rouge', filters: { city: 'Baton Rouge' } },
  { label: 'Lafayette', filters: { city: 'Lafayette' } },
  { label: 'North Louisiana', filters: { region: 'North Louisiana' } },
]

/** A chip's address: Tournaments from the nav table, with the chip's filters in its query. */
export function chipAddress(filters: Partial<TournamentQuery>): string {
  return `${navEntry('tournaments').href ?? ''}${tournamentQueryString({ ...DEFAULT_QUERY, ...filters })}`
}

/**
 * The chips to draw. Rated reads the filter tournamentQuickFilters opens on the Tournaments page, so it is left out
 * until that switch is on: a chip must never open a filter the page cannot show.
 */
export function visibleChips(quick: boolean = FEATURES.tournamentQuickFilters): ReadonlyArray<{ label: string; filters: Partial<TournamentQuery> }> {
  return TOP_CHIPS.filter((chip) => quick || !chip.filters.rated)
}
