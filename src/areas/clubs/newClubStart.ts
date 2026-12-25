// src/areas/clubs/newClubStart.ts
//
// What Add the club, on a suggested club in My region, hands to Admin's Clubs page, so the New club form there opens
// with what the person already typed: the club's name, the city and the region. The link carries it with the visit,
// not in the address, and the Clubs page reads it once.
import { isRegion } from '@/lib/regions'

/** What the New club form starts with when an admin presses Add the club on a row. */
export interface NewClubStart {
  name: string
  city: string
  region: string
}

/**
 * A row as the New club form's first values: the club's name, the place as the city unless the person typed a ZIP
 * code (a city is asked for then), and the region the place was found in, or none.
 */
export function newClubStart(row: { clubName: string; place: string; region: string | null }): NewClubStart {
  const place = row.place.trim()
  return {
    name: row.clubName.trim(),
    city: /^\d{5}(-\d{4})?$/.test(place) ? '' : place,
    region: isRegion(row.region) ? row.region : '',
  }
}

/** The first values a link handed to the Clubs page, or null when it handed none that can be read. */
export function readNewClubStart(state: unknown): NewClubStart | null {
  const start = (state as { newClub?: unknown } | null)?.newClub
  if (!start || typeof start !== 'object') return null
  const { name, city, region } = start as Record<string, unknown>
  if (typeof name !== 'string' || typeof city !== 'string' || typeof region !== 'string') return null
  return { name, city, region: isRegion(region) ? region : '' }
}
