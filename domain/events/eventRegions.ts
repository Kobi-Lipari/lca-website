// domain/events/eventRegions.ts
//
// Which of the five regions an event's town is in, for the Tournaments page's
// Region filter and the homepage's North Louisiana chip. The tournament feed
// carries a town and a state, not a region, so the region comes from the
// town: the towns the Clubs page names for each region (decision 14), with the
// larger towns around them. A town not listed has no region, and an event in
// it shows under no Region filter but stays in every other list.
import { REGIONS, type Region } from '../clubs/regions'

const [NEW_ORLEANS, BATON_ROUGE, LAFAYETTE, LAKE_CHARLES, NORTH] = REGIONS

const TOWNS_OF: Readonly<Record<Region, readonly string[]>> = {
  [NEW_ORLEANS]: ['New Orleans', 'Kenner', 'Metairie', 'Gretna', 'Harvey', 'Marrero', 'Slidell', 'Mandeville', 'Covington', 'Hammond', 'Houma', 'Thibodaux', 'Chalmette', 'Belle Chasse', 'River Ridge', 'Harahan', 'Westwego', 'Luling', 'LaPlace', 'Laplace', 'Picayune', 'Madisonville', 'Abita Springs'],
  [BATON_ROUGE]: ['Baton Rouge', 'Gonzales', 'Prairieville', 'Denham Springs', 'Zachary', 'Central', 'Baker', 'Port Allen', 'Plaquemine', 'Donaldsonville', 'Walker', 'Livingston', 'St. Francisville', 'Saint Francisville'],
  [LAFAYETTE]: ['Lafayette', 'Scott', 'Youngsville', 'Broussard', 'Carencro', 'New Iberia', 'Morgan City', 'Opelousas', 'Eunice', 'Crowley', 'Abbeville', 'St. Martinville', 'Saint Martinville', 'Breaux Bridge', 'Alexandria', 'Pineville'],
  [LAKE_CHARLES]: ['Lake Charles', 'Sulphur', 'Westlake', 'DeRidder', 'Jennings', 'Vinton', 'Moss Bluff', 'Iowa', 'Oakdale'],
  [NORTH]: ['Shreveport', 'Bossier City', 'Monroe', 'West Monroe', 'Ruston', 'Minden', 'Bastrop', 'Farmerville', 'Many', 'Mansfield', 'Haughton', 'Benton', 'Homer', 'Tallulah', 'Winnfield', 'Jonesboro', 'Arcadia', 'Natchitoches'],
}

const key = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ')

const REGION_OF_TOWN: ReadonlyMap<string, Region> = new Map(
  (Object.entries(TOWNS_OF) as Array<[Region, readonly string[]]>).flatMap(([region, towns]) => towns.map((t) => [key(t), region] as const)),
)

/** The region a Louisiana town is in, or null when the town is not one the table lists. */
export function regionOfTown(town: string | null | undefined): Region | null {
  return REGION_OF_TOWN.get(key(town ?? '')) ?? null
}

/** A region's address word: "north-louisiana", "baton-rouge-east-central". */
export function regionSlug(region: Region): string {
  return region.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')
}

/** The region an address word names, or null for any other word. */
export function regionFromSlug(slug: string | null | undefined): Region | null {
  const s = (slug ?? '').trim().toLowerCase()
  return REGIONS.find((r) => regionSlug(r) === s) ?? null
}

/** Whether two town names are the same town, ignoring case and extra spaces. */
export function sameTown(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = key(a ?? '')
  return x !== '' && x === key(b ?? '')
}
