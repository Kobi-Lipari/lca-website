// src/areas/clubs/clubTowns.ts
//
// The clubs as one pin per town, for the site's own map of the Clubs
// directory (ClubStateMap.tsx, the clubsOwnMap switch), in the shape the
// Tournaments map's shared code reads (src/components/map/mapPlaces.ts), so
// both maps join, name and zoom their pins the same way. A town's pin sits
// where the committed table of towns has it; a town the table does not hold
// (one over the state line, say) sits at the middle of its clubs' own points.
// A club with no town is a pin of its own at its point.
import type { MapPin } from '@/areas/clubs/directoryPins'
import { findTown, plural, townKey, type PinMark, type Town, type TownPin } from '@/components/map/mapPlaces'
import { project } from '@/components/map/gulfProjection'

export type ClubTown = TownPin<MapPin>
export type ClubTownMark = PinMark<MapPin>

const middle = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

/** One pin per town, by town name, its clubs in the list's order. */
export function townPins(pins: readonly MapPin[]): ClubTown[] {
  const byTown = new Map<string, MapPin[]>()
  for (const pin of pins) {
    const key = pin.town ? townKey(pin.town) : `club:${pin.id}`
    byTown.set(key, [...(byTown.get(key) ?? []), pin])
  }
  const towns = [...byTown.entries()].map(([key, clubs]): ClubTown => {
    const name = clubs[0].town || clubs[0].name
    const known = clubs[0].town ? findTown(clubs[0].town, 'LA') : null
    if (known) return { key: known.key, town: known, events: clubs, lca: false }
    const lat = middle(clubs.map((c) => c.lat))
    const lng = middle(clubs.map((c) => c.lng))
    const [x, y] = project(lng, lat)
    const town: Town = { key: `club-town:${key}`, name, state: 'LA', lat, lng, x, y }
    return { key: town.key, town, events: clubs, lca: false }
  })
  return towns.sort((a, b) => a.town.name.localeCompare(b.town.name))
}

/** A pin's name for a screen reader: "Baton Rouge, 2 clubs", or with its nearby towns for a stack. */
export function clubMarkName(mark: ClubTownMark): string {
  const count = plural(mark.count, 'club', 'clubs')
  if (mark.pins.length === 1) return `${mark.anchor.town.name}, ${count}`
  return `${mark.anchor.town.name} and ${plural(mark.pins.length - 1, 'nearby town', 'nearby towns')}, ${count}`
}
