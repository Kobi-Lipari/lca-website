// src/components/home/lighterData.ts
//
// What the lighter homepage (the homeLighter switch) is made of that is not a drawing: the one row of chips, the
// number of events in the list, the text scale, and the two ways the club finder leaves for the Clubs page. Plain
// functions and constants, so each rule is tested without a browser.
import type { NavigateFunction } from 'react-router-dom'
import { FEATURES, lighterHomeOn } from '@/lib/features'
import type { TournamentQuery } from '@/areas/events/tournamentFilters'
import { navEntry } from '@/lib/nav'
import type { HeroCandidate } from '@domain/events/homeHero'
import { isCancelled } from '@domain/events/cancelled'
import { runByLca } from '@domain/events/lcaListing'
import { centralDay } from '@domain/events/weekendCard'

/** True when the page is drawn as the lighter homepage. */
export const lighterOn = (): boolean => lighterHomeOn(FEATURES)

/** The list under "Coming up" shows the next four events; "See all tournaments" holds the rest. */
export const LIGHTER_EVENT_COUNT = 4

/** The one row of chips under the search box: two open the Tournaments page filtered, and Near me finds clubs near the visitor. */
export const LIGHTER_CHIPS: ReadonlyArray<{ label: string; filters: Partial<TournamentQuery> } | { label: string; near: true }> = [
  { label: 'This weekend', filters: { when: 'weekend' } },
  { label: 'Scholastic', filters: { type: 'scholastic' } },
  { label: 'Near me', near: true },
]

/**
 * The text sizes the lighter homepage draws its own parts in, in pixels (the page's one scale): 12 for small caps labels
 * and tags, 14 for secondary words and links, 16 for body words, 20 for card headings and figures, 28 (24 on a phone) for
 * section headings, 36 for the panel's date, and the headline, which is 34, 44 or 52 by width.
 */
export const LIGHTER_SCALE = [12, 14, 16, 20, 24, 28, 36] as const

/**
 * The Start here links the lighter homepage leaves out, by door: each one is a second way to a page another link, the
 * header or a band of the page already reaches (Join LCA is in the header and the membership band, Find a club in the
 * first door and the club finder, Suggest a club on the Clubs page).
 */
export const LIGHTER_DOOR_DROPS: Readonly<Record<string, readonly string[]>> = {
  play: ['Join LCA'],
  child: ['Find a club'],
  run: ['Suggest a club'],
}

/** A section heading in the scale. */
export const LIGHTER_H2 = 'text-[24px] min-[601px]:text-[28px]'

/** Where the finder and the Near me chip go when they cannot name a place: the Clubs page as it is. */
export const clubsAddress = (): string => navEntry('clubs').href ?? '/clubs'

/** The Clubs page's address for a ZIP code (its own `near` choice), or the page itself for none. */
export const clubsNear = (zip: string | null): string => (zip ? `${clubsAddress()}?near=${zip}` : clubsAddress())

/** A point the device gives that lies farther than this from every ZIP code area is outside Louisiana, in miles. */
const FARTHEST_MILES = 25

/**
 * Reads what a person typed (a ZIP code or a Louisiana town) and goes to the Clubs page ordered from it; anything else,
 * or nothing, goes to the Clubs page as it is. The places file loads only now, never with the homepage.
 */
export async function goToClubs(typed: string, navigate: NavigateFunction): Promise<void> {
  let zip: string | null = null
  try {
    const { placeFor } = await import('@domain/clubs/nearZip')
    const answer = typed.trim() === '' ? null : placeFor(typed)
    if (answer && (answer.kind === 'zip' || answer.kind === 'town')) zip = answer.zip
  } catch { zip = null }
  navigate(clubsNear(zip))
}

/**
 * Asks the browser where the device is once, turns the answer into the nearest ZIP code here, in the browser, and goes to
 * the Clubs page ordered from it. Only the ZIP code reaches the address; the point is kept nowhere. A device that will not
 * say, a browser that cannot ask and a point outside Louisiana go to the Clubs page, which says why and asks for a town or ZIP.
 */
export function goNearMe(navigate: NavigateFunction): void {
  const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation
  const without = (why: 'no_support' | 'not_found' | 'outside') => navigate(clubsNear(null), { state: { nearMe: why } })
  if (!geolocation) { without('no_support'); return }
  geolocation.getCurrentPosition(
    (position) => {
      void (async () => {
        let zip: string | null
        try {
          const { nearestZip } = await import('@domain/clubs/nearZip')
          const near = nearestZip({ latitude: position.coords.latitude, longitude: position.coords.longitude })
          zip = near.miles > FARTHEST_MILES ? null : near.zip
        } catch { zip = null }
        if (zip) navigate(clubsNear(zip))
        else without('outside')
      })()
    },
    () => without('not_found'),
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 0 },
  )
}

/**
 * The next event LCA itself runs, for the wide strip under the hero: the earliest one in Louisiana that is not over,
 * leaving out those the Next up card already shows. Null with none.
 */
export function nextLcaEvent<T extends HeroCandidate>(events: readonly T[] | null | undefined, shown: readonly string[], now: number): T | null {
  const today = centralDay(new Date(now))
  const open = (events ?? []).filter((e) =>
    runByLca(e) && (e.state === 'LA' || e.state == null) && e.status !== 'completed' && !isCancelled(e.cancelled_at) &&
    !shown.includes(e.id) && (e.end_date ?? e.start_date).slice(0, 10) >= today)
  return open.sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id.localeCompare(b.id))[0] ?? null
}
