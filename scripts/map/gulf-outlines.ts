// scripts/map/gulf-outlines.ts
//
// Writes src/areas/events/map/gulfMapData.ts, the outlines the Tournaments
// map draws (decision 116): the land of Louisiana and its neighbors, the
// state lines, the coast with its bays and lakes, and Louisiana's parish
// lines, as SVG path text in the map's own units, plus the box that frames
// each state and where each state's name is written.
//
// Run by hand when the outlines should change. The page never runs it and
// never loads the packages below: it reads only the committed file this
// writes, so no map tiles, map service or map library is fetched at run time.
//
// Source: the Census Bureau's cartographic boundary file of counties, 2017
// edition, at 1:500,000 (public domain US government data), downloaded by
// hand from
//   https://www2.census.gov/geo/tiger/GENZ2017/shp/cb_2017_us_county_500k.zip
// and unzipped. Its counties are clipped to the coast, so the bays and
// sounds are water, but they hold their lakes, so the lakes are drawn over
// them in the water's colour:
//   - Lake Pontchartrain and Lake Maurepas from the Census Bureau's TIGER
//     water areas, 2017 (public domain), for the seven parishes around them
//     (22051, 22063, 22071, 22089, 22095, 22103, 22105), downloaded by hand
//     from https://www2.census.gov/geo/tiger/TIGER2017/AREAWATER/ as
//     tl_2017_<parish>_areawater.zip and unzipped into one folder. Natural
//     Earth counts Pontchartrain as part of the sea, so it has no shape for it.
//   - Mexico's corner of the box, south of the Rio Grande, from Natural
//     Earth's 1:10,000,000 countries (public domain), downloaded by hand from
//       https://naciscdn.org/naturalearth/10m/cultural/ne_10m_admin_0_countries.zip
//     and unzipped beside the lakes.
//   - every other lake from Natural Earth's 1:10,000,000 lakes and its North
//     American supplement (public domain), downloaded by hand from
//       https://naciscdn.org/naturalearth/10m/physical/ne_10m_lakes.zip
//       https://naciscdn.org/naturalearth/10m/physical/ne_10m_lakes_north_america.zip
//     and unzipped side by side: Toledo Bend, Calcasieu, Grand and White
//     Lakes, Lake Salvador and the big reservoirs nearby.
//
// Packages, used here only, each under a permissive license:
//   - shapefile 0.6.6 (BSD-3-Clause): reads the Census and Natural Earth files.
//   - topojson-server 3.0.1, topojson-simplify 3.0.3 and topojson-client
//     3.1.0 (ISC): join the counties so neighbors share one border, simplify
//     the borders together (so no gap opens between two shapes), drop
//     islands too small to see, and give back the land, each state, and the
//     lines between them.
//   - d3-geo 3.1.1 (ISC): clips the shapes to the map's box and writes them
//     as path text.
// The projection is the page's own (src/areas/events/map/gulfProjection.ts),
// so a pin placed by the page sits where these outlines put its town.
//
// Usage:
//   node --no-warnings --experimental-strip-types scripts/map/gulf-outlines.ts <counties> <lakes> <water>
// where <counties> holds cb_2017_us_county_500k.shp and .dbf, <lakes> holds
// the three unzipped Natural Earth folders and <water> the TIGER water areas.
/* eslint-disable @typescript-eslint/no-explicit-any -- the libraries' own types are not installed; their shapes are GeoJSON. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { geoArea, geoClipRectangle, geoPath, geoTransform } from 'd3-geo'
import { read } from 'shapefile'
import { merge, mesh } from 'topojson-client'
import { topology } from 'topojson-server'
import { filter, filterAttachedWeight, presimplify, simplify, sphericalRingArea, sphericalTriangleArea } from 'topojson-simplify'
import { MAP_SIZE, project } from '../../src/areas/events/map/gulfProjection.ts'

const ROOT = join(import.meta.dirname, '..', '..')
const OUT = join(ROOT, 'src/areas/events/map/gulfMapData.ts')

/** The states the map's box touches, by their Census code. */
const STATES: Record<string, string> = {
  '01': 'AL', '05': 'AR', '12': 'FL', '13': 'GA', '17': 'IL', '20': 'KS', '21': 'KY', '22': 'LA', '28': 'MS', '29': 'MO',
  '37': 'NC', '40': 'OK', '45': 'SC', '47': 'TN', '48': 'TX', '51': 'VA',
}

/**
 * How much detail is kept, in square kilometers. A bend is smoothed away when
 * the triangle it makes with its neighbors is smaller than SMOOTH_KM2, and an
 * island on its own is dropped when it is smaller than ISLAND_KM2. Together
 * they keep the shipped paths small while the coast, the lakes and the
 * parishes keep their recognizable shapes at the closest zoom.
 */
const SMOOTH_KM2 = 0.35
const ISLAND_KM2 = 9
/** A lake is drawn when it is at least this big: Lac des Allemands is about 65. */
const LAKE_KM2 = 40

/** The box the map shows, in degrees (gulfProjection.ts): west, south, east, north. */
const BOX = [-99.6, 25.8, -83.0, 37.3] as const

/** Square kilometers to the steradians the spherical weights use. */
const EARTH_KM = 6371.0088
const sr = (km2: number) => km2 / (EARTH_KM * EARTH_KM)

/** Where each state's name is written, in degrees: inside the part the box shows, clear of the big towns. */
const STATE_LABELS: Record<string, { name: string; at: [number, number] }> = {
  LA: { name: 'Louisiana', at: [-92.55, 30.68] },
  TX: { name: 'Texas', at: [-96.3, 31.35] },
  AR: { name: 'Arkansas', at: [-92.45, 34.42] },
  MS: { name: 'Mississippi', at: [-89.65, 32.85] },
  AL: { name: 'Alabama', at: [-86.75, 32.0] },
  FL: { name: 'Florida', at: [-85.55, 30.62] },
  TN: { name: 'Tennessee', at: [-87.2, 35.75] },
  GA: { name: 'Georgia', at: [-84.55, 32.65] },
  OK: { name: 'Oklahoma', at: [-96.6, 35.25] },
  MO: { name: 'Missouri', at: [-91.6, 36.95] },
  KY: { name: 'Kentucky', at: [-86.4, 37.05] },
  MX: { name: 'Mexico', at: [-99.1, 26.3] },
}

/** The states the page's State filter can frame. */
const FRAMED = ['LA', 'MS', 'AL', 'TX', 'FL', 'AR']

/** The parishes around Lake Pontchartrain and Lake Maurepas, and those lakes' names in the TIGER files. */
const LAKE_PARISHES = ['22051', '22063', '22071', '22089', '22095', '22103', '22105']
const TIGER_LAKES = new Set(['Lk Pontchartrain', 'Lk Maurepas'])
/** Natural Earth's own Maurepas sits in this box; the TIGER one is drawn instead. */
const TIGER_BOX = [-90.75, 29.95, -89.6, 30.45] as const

const [folder, lakesFolder, waterFolder] = process.argv.slice(2)
if (!folder || !lakesFolder || !waterFolder) {
  console.error('Usage: gulf-outlines.ts <folder holding cb_2017_us_county_500k.shp and .dbf> <folder holding the Natural Earth lakes folders> <folder holding the TIGER water areas>')
  process.exit(1)
}

const counties = (await read(join(folder, 'cb_2017_us_county_500k.shp'), join(folder, 'cb_2017_us_county_500k.dbf'))) as any
counties.features = counties.features.filter((f: any) => f.properties.STATEFP in STATES)

let topo: any = topology({ counties }, 0)
topo = presimplify(topo, sphericalTriangleArea)
topo = simplify(topo, sr(SMOOTH_KM2))
topo = filter(topo, filterAttachedWeight(topo, sr(ISLAND_KM2), sphericalRingArea))

const geoms: any[] = topo.objects.counties.geometries

// The lakes: Pontchartrain and Maurepas from TIGER, in pieces split at the
// parish lines, and every Natural Earth lake with a point in the box and big
// enough to see. Merged below, so the pieces become one lake each.
const within = (box: readonly number[]) => ([x, y]: number[]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]
const pointsOf = (f: any): number[][] => (f.geometry.type === 'Polygon' ? f.geometry.coordinates.flat() : f.geometry.coordinates.flat(2))
const lakeFeatures: any[] = []
for (const parish of LAKE_PARISHES) {
  const base = join(waterFolder, `tl_2017_${parish}_areawater`)
  const fc = (await read(`${base}.shp`, `${base}.dbf`)) as any
  lakeFeatures.push(...fc.features.filter((f: any) => TIGER_LAKES.has(f.properties.FULLNAME)))
}
for (const name of ['ne_10m_lakes', 'ne_10m_lakes_north_america']) {
  const fc = (await read(join(lakesFolder, name, `${name}.shp`), join(lakesFolder, name, `${name}.dbf`))) as any
  for (const f of fc.features) {
    const points = pointsOf(f)
    if (!points.some(within(BOX)) || geoArea(f) * EARTH_KM * EARTH_KM < LAKE_KM2) continue
    const [sx, sy] = points.reduce((s, [x, y]) => [s[0] + x, s[1] + y], [0, 0])
    if (within(TIGER_BOX)([sx / points.length, sy / points.length])) continue
    lakeFeatures.push(f)
  }
}
// Mexico, drawn as land of its own under the states.
const countries = (await read(join(lakesFolder, 'ne_10m_admin_0_countries', 'ne_10m_admin_0_countries.shp'), join(lakesFolder, 'ne_10m_admin_0_countries', 'ne_10m_admin_0_countries.dbf'))) as any
const mexico = countries.features.find((f: any) => f.properties.ADM0_A3 === 'MEX')
let abroadTopo: any = topology({ abroad: { type: 'FeatureCollection', features: [mexico] } }, 0)
abroadTopo = simplify(presimplify(abroadTopo, sphericalTriangleArea), sr(SMOOTH_KM2))
const abroad = merge(abroadTopo, abroadTopo.objects.abroad.geometries)

let lakeTopo: any = topology({ lakes: { type: 'FeatureCollection', features: lakeFeatures } }, 0)
lakeTopo = simplify(presimplify(lakeTopo, sphericalTriangleArea), sr(SMOOTH_KM2))
const lakes = merge(lakeTopo, lakeTopo.objects.lakes.geometries)
const stateOf = (g: any) => STATES[g.properties.STATEFP]

/** Longitude and latitude to map units through the page's projection, then clipped to the box. */
const toMap = geoTransform({
  point(this: { stream: { point(x: number, y: number): void } }, lng: number, lat: number) {
    const [x, y] = project(lng, lat)
    this.stream.point(x, y)
  },
})
const clip = geoClipRectangle(0, 0, MAP_SIZE.width, MAP_SIZE.height)
const clipped = { stream: (out: any) => toMap.stream(clip(out)) }

/**
 * Path text in whole map units (about 400 meters each), each ring or line a
 * start point and then relative steps, with steps that round to nothing
 * dropped.
 */
function pathText(object: any): string {
  let out = ''
  let last: [number, number] | null = null
  let pending: string[] = []
  const num = (n: number, first: boolean) => (first || n < 0 ? `${n}` : ` ${n}`)
  const flush = (close: boolean) => {
    if (pending.length > 1) out += pending.join('') + (close ? 'z' : '')
    pending = []
  }
  const context = {
    moveTo(x: number, y: number) {
      flush(false)
      last = [Math.round(x), Math.round(y)]
      pending = [`M${last[0]}${num(last[1], false)}`]
    },
    lineTo(x: number, y: number) {
      const p: [number, number] = [Math.round(x), Math.round(y)]
      if (!last || (p[0] === last[0] && p[1] === last[1])) return
      const first = pending.length === 1
      pending.push(`${first ? 'l' : ''}${num(p[0] - last[0], first)}${num(p[1] - last[1], false)}`)
      last = p
    },
    closePath() {
      flush(true)
    },
    arc() {},
    rect() {},
  }
  geoPath(clipped as any, context as any)(object)
  flush(false)
  return out
}

/** The box a shape takes inside the map, in whole map units. */
function boxOf(object: any): [number, number, number, number] {
  const [[x0, y0], [x1, y1]] = geoPath(clipped as any).bounds(object)
  return [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)]
}

const land = merge(topo, geoms)
const louisiana = merge(topo, geoms.filter((g) => stateOf(g) === 'LA'))
// Lines between two states; the coast is where a county meets no other county.
const stateLines = mesh(topo, topo.objects.counties, (a: any, b: any) => stateOf(a) !== stateOf(b))
const coast = mesh(topo, topo.objects.counties, (a: any, b: any) => a === b)
// Louisiana's parish lines: two of its parishes meeting.
const parishes = mesh(topo, topo.objects.counties, (a: any, b: any) => a !== b && stateOf(a) === 'LA' && stateOf(b) === 'LA')

const paths = {
  abroad: pathText(abroad),
  land: pathText(land),
  louisiana: pathText(louisiana),
  lakes: pathText(lakes),
  stateLines: pathText(stateLines),
  coast: pathText(coast),
  parishes: pathText(parishes),
}

const frames: Record<string, [number, number, number, number]> = {}
for (const code of FRAMED) frames[code] = boxOf(merge(topo, geoms.filter((g) => stateOf(g) === code)))

const labels = Object.entries(STATE_LABELS).map(([code, { name, at }]) => {
  const [x, y] = project(at[0], at[1])
  return { code, name, x: Math.round(x), y: Math.round(y) }
})

const chars = Object.values(paths).reduce((n, p) => n + p.length, 0)
const file = `// src/areas/events/map/gulfMapData.ts
//
// Written by scripts/map/gulf-outlines.ts; do not edit by hand. The outlines
// of the Tournaments map (decision 116) as SVG path text in map units (see
// gulfProjection.ts), from the Census Bureau's cartographic boundary file of
// counties, 2017 edition, 1:500,000, and Natural Earth's lakes, 1:10,000,000
// (both public domain), simplified: ${chars} characters of paths.

/** The map's shapes: all land in the box, Louisiana alone, and the lines drawn over them. */
export const GULF_PATHS = {
  /** Mexico's corner of the box, drawn as land under the states. */
  abroad: '${paths.abroad}',
  /** Every state in the box, as one shape; its holes are lakes and bays. */
  land: '${paths.land}',
  /** Louisiana, drawn over the land in its own colour. */
  louisiana: '${paths.louisiana}',
  /** The big lakes, drawn over the land in the water's colour. */
  lakes: '${paths.lakes}',
  /** The lines between two states. */
  stateLines: '${paths.stateLines}',
  /** Where the land meets the water. */
  coast: '${paths.coast}',
  /** The lines between two of Louisiana's parishes. */
  parishes: '${paths.parishes}',
} as const

/** The box each state the State filter offers takes on the map, [x0, y0, x1, y1] in map units, clipped to the map. */
export const STATE_FRAMES: Readonly<Record<string, readonly [number, number, number, number]>> = ${JSON.stringify(frames)}

/** Where each state's name is written, in map units. */
export const STATE_LABELS: ReadonlyArray<{ code: string; name: string; x: number; y: number }> = ${JSON.stringify(labels)}
`
writeFileSync(OUT, file)
console.log(`Wrote ${OUT}: ${chars} characters of paths (${Object.entries(paths).map(([k, p]) => `${k} ${p.length}`).join(', ')}).`)
