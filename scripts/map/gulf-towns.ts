// scripts/map/gulf-towns.ts
//
// Writes src/areas/events/map/mapTowns.ts, the table of towns the
// Tournaments map places pins by (decision 116): every Louisiana city, town,
// village and census-designated place, and the larger cities of the Gulf
// South states around it, each with its latitude and longitude.
//
// Run by hand when the table should change. The page reads only the
// committed file; nothing looks a town up anywhere at run time, and an event
// in a town not in the table is listed under "Not shown on the map".
//
// Source: the Census Bureau's 2023 Gazetteer of places (public domain US
// government data), downloaded by hand from
//   https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2023_Gazetteer/2023_Gaz_place_national.zip
// and unzipped. Each place's point is the Census Bureau's internal point,
// except where POINTS below names a better one (a city whose internal point
// is far from its center, such as New Orleans, whose parish runs out to the
// marshes in the east).
//
// Usage:
//   node --no-warnings --experimental-strip-types scripts/map/gulf-towns.ts <path to 2023_Gaz_place_national.txt>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAP_SIZE, project } from '../../src/areas/events/map/gulfProjection.ts'

const ROOT = join(import.meta.dirname, '..', '..')
const OUT = join(ROOT, 'src/areas/events/map/mapTowns.ts')

/** The larger cities of the states around Louisiana that the map's box holds, by state. Every name must be in the gazetteer. */
const NEIGHBORS: Record<string, string[]> = {
  TX: [
    'Houston', 'Dallas', 'San Antonio', 'Austin', 'Fort Worth', 'Arlington', 'Plano', 'Irving', 'Garland', 'Frisco',
    'McKinney', 'Denton', 'Lewisville', 'Carrollton', 'Richardson', 'Mesquite', 'Grand Prairie', 'Allen', 'Flower Mound',
    'Euless', 'Grapevine', 'Mansfield', 'Rockwall', 'Rowlett', 'Sherman', 'Paris', 'Corpus Christi', 'Victoria',
    'Beaumont', 'Port Arthur', 'Orange', 'Vidor', 'Nederland', 'Jasper', 'Tyler', 'Longview', 'Marshall', 'Kilgore',
    'Texarkana', 'Lufkin', 'Nacogdoches', 'Center', 'Huntsville', 'Livingston', 'Conroe', 'The Woodlands', 'Spring',
    'Humble', 'Atascocita', 'Tomball', 'Katy', 'Sugar Land', 'Missouri City', 'Pearland', 'Friendswood', 'Pasadena',
    'Baytown', 'League City', 'Webster', 'Texas City', 'Galveston', 'Lake Jackson', 'Bay City', 'College Station',
    'Bryan', 'Brenham', 'Waco', 'Temple', 'Killeen', 'Round Rock', 'Georgetown', 'Cedar Park', 'Pflugerville',
    'San Marcos', 'New Braunfels', 'Seguin', 'Corsicana', 'Palestine', 'Athens', 'Jacksonville', 'Henderson',
    'Wichita Falls', 'Brownsville', 'Harlingen', 'McAllen', 'Edinburg', 'Kingsville',
  ],
  MS: [
    'Jackson', 'Gulfport', 'Biloxi', 'Hattiesburg', 'Southaven', 'Olive Branch', 'Horn Lake', 'Hernando', 'Tupelo',
    'Meridian', 'Starkville', 'Oxford', 'Columbus', 'Vicksburg', 'Natchez', 'Pascagoula', 'Moss Point', 'Ocean Springs',
    'Gautier', "D'Iberville", 'Long Beach', 'Pass Christian', 'Bay St. Louis', 'Waveland', 'Diamondhead', 'Picayune',
    'Poplarville', 'McComb', 'Brookhaven', 'Laurel', 'Petal', 'Ellisville', 'Madison', 'Ridgeland', 'Clinton', 'Pearl',
    'Brandon', 'Flowood', 'Byram', 'Canton', 'Yazoo City', 'Greenville', 'Greenwood', 'Clarksdale', 'Cleveland',
    'Grenada', 'Columbia', 'Wiggins', 'Corinth', 'Kosciusko', 'Philadelphia', 'Lucedale', 'Waynesboro', 'Senatobia',
  ],
  AL: [
    'Mobile', 'Montgomery', 'Birmingham', 'Huntsville', 'Tuscaloosa', 'Northport', 'Hoover', 'Vestavia Hills',
    'Homewood', 'Mountain Brook', 'Trussville', 'Pelham', 'Alabaster', 'Helena', 'Dothan', 'Auburn', 'Opelika',
    'Decatur', 'Madison', 'Athens', 'Florence', 'Muscle Shoals', 'Gadsden', 'Anniston', 'Oxford', 'Talladega',
    'Prattville', 'Millbrook', 'Phenix City', 'Enterprise', 'Ozark', 'Troy', 'Eufaula', 'Andalusia', 'Selma',
    'Demopolis', 'Jasper', 'Cullman', 'Daphne', 'Fairhope', 'Spanish Fort', 'Foley', 'Robertsdale', 'Gulf Shores',
    'Orange Beach', 'Bay Minette', 'Saraland', 'Prichard', 'Atmore', 'Brewton',
  ],
  FL: [
    'Pensacola', 'Ferry Pass', 'Gulf Breeze', 'Pace', 'Milton', 'Navarre', 'Crestview', 'Niceville', 'Valparaiso',
    'Fort Walton Beach', 'Mary Esther', 'Destin', 'Miramar Beach', 'DeFuniak Springs', 'Panama City',
    'Panama City Beach', 'Lynn Haven', 'Callaway', 'Port St. Joe', 'Apalachicola', 'Marianna', 'Chipley', 'Bonifay',
    'Quincy', 'Tallahassee',
  ],
  AR: [
    'Little Rock', 'North Little Rock', 'Sherwood', 'Jacksonville', 'Maumelle', 'Cabot', 'Conway', 'Benton', 'Bryant',
    'Hot Springs', 'Malvern', 'Arkadelphia', 'Pine Bluff', 'Stuttgart', 'Searcy', 'Russellville', 'Morrilton',
    'Fort Smith', 'El Dorado', 'Magnolia', 'Camden', 'Texarkana', 'Hope', 'Monticello', 'Crossett', 'Warren',
    'West Memphis', 'Forrest City', 'Helena-West Helena', 'De Queen', 'Fayetteville', 'Springdale', 'Rogers',
    'Bentonville', 'Jonesboro',
  ],
  TN: [
    'Memphis', 'Germantown', 'Collierville', 'Bartlett', 'Millington', 'Jackson', 'Nashville-Davidson',
    'Murfreesboro', 'Franklin', 'Clarksville', 'Chattanooga', 'Cleveland', 'Tullahoma', 'Lawrenceburg', 'Pulaski',
  ],
  GA: [
    'Atlanta', 'Marietta', 'Columbus', 'Albany', 'LaGrange', 'Carrollton', 'Newnan', 'Peachtree City', 'Rome', 'Dalton',
    'Americus', 'Thomasville', 'Bainbridge', 'Macon-Bibb County', 'Warner Robins',
  ],
  OK: ['Oklahoma City', 'Tulsa', 'Norman', 'Lawton', 'Durant', 'Ardmore', 'Ada', 'McAlester', 'Hugo', 'Idabel'],
  MO: ['Springfield', 'Joplin', 'Cape Girardeau'],
  KY: ['Bowling Green', 'Paducah'],
}

/** Points that read better than the Census internal point, [latitude, longitude]. */
const POINTS: Record<string, [number, number]> = {
  // Orleans Parish's internal point is out in New Orleans East; this is the
  // Central Business District, beside the French Quarter.
  'LA|New Orleans': [29.9511, -90.0715],
}

/** Names the gazetteer gives a place that people do not use for it. */
const RENAMES: Record<string, string> = {
  'TN|Nashville-Davidson': 'Nashville',
  'GA|Macon-Bibb County': 'Macon',
}

/** The words the gazetteer puts after a place's name to say what kind of place it is. */
const KIND = / (city|town|village|CDP|municipality|borough|city and borough|(?:consolidated|unified|metropolitan|metro) government(?: \(balance\))?|\(balance\))$/

const path = process.argv[2]
if (!path) {
  console.error('Usage: gulf-towns.ts <path to 2023_Gaz_place_national.txt>')
  process.exit(1)
}

interface Place { name: string; lat: number; lng: number; incorporated: boolean }
const byState = new Map<string, Map<string, Place>>()
const lines = readFileSync(path, 'utf8').split(/\r?\n/)
const header = lines[0].split('\t').map((h) => h.trim())
const col = (name: string) => header.indexOf(name)
const [cState, cName, cLat, cLng, cFunc] = [col('USPS'), col('NAME'), col('INTPTLAT'), col('INTPTLONG'), col('FUNCSTAT')]
for (const line of lines.slice(1)) {
  if (!line.trim()) continue
  const f = line.split('\t').map((v) => v.trim())
  const state = f[cState]
  if (state !== 'LA' && !(state in NEIGHBORS)) continue
  let name = f[cName]
  while (KIND.test(name)) name = name.replace(KIND, '')
  const place: Place = { name, lat: Number(f[cLat]), lng: Number(f[cLng]), incorporated: f[cFunc] === 'A' }
  const places = byState.get(state) ?? new Map<string, Place>()
  const held = places.get(name)
  // Where a city and a census-designated place share a name, the city wins.
  if (!held || (place.incorporated && !held.incorporated)) places.set(name, place)
  byState.set(state, places)
}

const fixed = (n: number) => Number(n.toFixed(4))
/** A town past the map's edge can have no pin; it is left out of the table and named here. */
const outside: string[] = []
const onMap = (state: string, name: string, lat: number, lng: number) => {
  const [x, y] = project(lng, lat)
  const inside = x >= 0 && x <= MAP_SIZE.width && y >= 0 && y <= MAP_SIZE.height
  if (!inside) outside.push(`${state} ${name}`)
  return inside
}
const table: Record<string, Array<[string, number, number]>> = {}
const missing: string[] = []
const pick = (state: string, names: string[]) => {
  const places = byState.get(state)!
  table[state] = names.flatMap((name) => {
    const place = places.get(name)
    if (!place) {
      missing.push(`${state} ${name}`)
      return []
    }
    const [lat, lng] = POINTS[`${state}|${name}`] ?? [place.lat, place.lng]
    if (!onMap(state, name, lat, lng)) return []
    return [[RENAMES[`${state}|${name}`] ?? place.name, fixed(lat), fixed(lng)] as [string, number, number]]
  })
}
pick('LA', [...byState.get('LA')!.keys()].sort((a, b) => a.localeCompare(b)))
for (const [state, names] of Object.entries(NEIGHBORS)) pick(state, names)
if (missing.length > 0) {
  console.error(`Not in the gazetteer: ${missing.join(', ')}`)
  process.exit(1)
}

const count = Object.values(table).reduce((n, rows) => n + rows.length, 0)
const rows = (state: string) => table[state].map(([n, lat, lng]) => `    [${JSON.stringify(n)}, ${lat}, ${lng}],`).join('\n')
const file = `// src/areas/events/map/mapTowns.ts
//
// Written by scripts/map/gulf-towns.ts; do not edit by hand. The towns the
// Tournaments map can place a pin at (decision 116), ${count} in all: every
// Louisiana city, town, village and census-designated place, and the larger
// cities of the states around it in the map's box, each as [name, latitude,
// longitude]. From the Census Bureau's 2023 Gazetteer of places (public
// domain); see the script for the few points moved to a city's center.

export const TOWNS: Readonly<Record<string, ReadonlyArray<readonly [string, number, number]>>> = {
${Object.keys(table).map((state) => `  ${state}: [\n${rows(state)}\n  ],`).join('\n')}
}
`
writeFileSync(OUT, file)
if (outside.length > 0) console.log(`Past the map's edge, left out: ${outside.join(', ')}`)
console.log(`Wrote ${OUT}: ${count} towns (${Object.entries(table).map(([s, r]) => `${s} ${r.length}`).join(', ')}).`)
