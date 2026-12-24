// src/components/map/mapPlaces.ts
//
// The Tournaments map as plain data (decision 116), so the map, the list
// beside it and the tests read the same data. No clock and no random source: the
// same events always give the same pins.
//   - Each event is placed at its town, found in the committed table of towns
//     (mapTowns.ts) by town and state, whatever the case, spacing, periods or
//     "Saint" and "St." of how it was typed. A location may carry more than
//     the town ("Fixture Hall, Baton Rouge, LA 70808"): its parts are tried
//     from the last, and a state written in it wins over the event's state
//     field, which the feed sets to Louisiana for every LCA event. An event
//     whose town is not in the table is not placed; the page lists it under
//     "Not shown on the map", never drops it.
//   - One pin per town, holding the town's events in date order. A pin is
//     LCA hosted when any of its events is.
//   - Pins whose marks would touch at the map's zoom are drawn as one cluster
//     at the town with the most events (clusterPins), so no pin covers
//     another; zooming in splits it.
//   - The view: fitting a box of the map into the frame, keeping the frame
//     inside the map, and the zoom's limits.
//   - City names: the big towns' names are written on the map, more of them
//     as the map zooms in, each only where it touches no pin and no other name.
import { runByLca } from '@domain/events/lcaListing'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { STATE_LABELS } from './gulfMapData'
import { MAP_SIZE, project } from './gulfProjection'
import { TOWNS } from './mapTowns'

// ── Towns ─────────────────────────────────────────────────────────────────────

const STATE_NAMES: Record<string, string> = {
  louisiana: 'LA', mississippi: 'MS', alabama: 'AL', texas: 'TX', florida: 'FL', arkansas: 'AR',
  tennessee: 'TN', georgia: 'GA', oklahoma: 'OK',
}
const STATE_CODES = new Set(Object.values(STATE_NAMES))

/**
 * A town's name in one spelling for matching: lower case, no accents,
 * periods or apostrophes, hyphens as spaces, single spaces, and "Saint" and
 * "Sainte" as "st" and "ste", "Fort" as "ft", "Mount" as "mt".
 */
export function townKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[.'’`]/g, '')
    .replace(/[-\u2013\u2014_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => ({ saint: 'st', sainte: 'ste', fort: 'ft', mount: 'mt' })[w] ?? w)
    .join(' ')
}

/** One town in the table, placed on the map. */
export interface Town {
  /** "LA|Baton Rouge": the state and the town's name as the table spells it. */
  key: string
  name: string
  state: string
  lat: number
  lng: number
  /** Map units (gulfProjection.ts). */
  x: number
  y: number
}

const TOWN_INDEX = new Map<string, Town>()
for (const [state, rows] of Object.entries(TOWNS)) {
  for (const [name, lat, lng] of rows) {
    const [x, y] = project(lng, lat)
    const k = `${state}|${townKey(name)}`
    if (!TOWN_INDEX.has(k)) TOWN_INDEX.set(k, { key: `${state}|${name}`, name, state, lat, lng, x, y })
  }
}

/** The town the table holds by that name in that state, or null. */
export function findTown(name: string, state: string): Town | null {
  return TOWN_INDEX.get(`${state.toUpperCase()}|${townKey(name)}`) ?? null
}

/** A state written as its code or its name ("LA", "La.", "Louisiana"), or null. */
function stateOfText(text: string): string | null {
  const t = text.trim().replace(/\./g, '')
  if (/^[A-Za-z]{2}$/.test(t) && STATE_CODES.has(t.toUpperCase())) return t.toUpperCase()
  return STATE_NAMES[t.toLowerCase()] ?? null
}

/**
 * Where an event is, read from its town field (which for an LCA event is the
 * location as the director typed it) and its state: the town in the table, or
 * null when none matches.
 */
export function locateTournament(t: Pick<UnifiedTournament, 'city' | 'state'>): Town | null {
  const raw = (t.city ?? '').trim()
  if (!raw) return null
  const parts = raw.split(',').map((p) => p.replace(/\b\d{5}(?:-\d{4})?\b/g, '').trim()).filter(Boolean)
  // A state written as a part of its own at the end ("Baton Rouge, LA") wins over the event's state field.
  let written: string | null = null
  if (parts.length > 1 && stateOfText(parts[parts.length - 1])) written = stateOfText(parts.pop()!)
  const state = written ?? (t.state ? t.state.toUpperCase() : null)
  const lookup = (text: string, st: string | null): Town | null => {
    if (st) return findTown(text, st)
    // No state anywhere: Louisiana first, then a town only one state has.
    const la = findTown(text, 'LA')
    if (la) return la
    const found = [...STATE_CODES].map((s) => findTown(text, s)).filter((x): x is Town => x !== null)
    return found.length === 1 ? found[0] : null
  }
  for (const part of [...parts].reverse()) {
    const whole = lookup(part, state)
    if (whole) return whole
    // A state as the part's last word, in any case ("Baton Rouge LA", "Lake Charles La", "Bogalusa Louisiana").
    const m = /^(.*\S)\s+([A-Za-z.]+)$/.exec(part)
    const tail = m ? stateOfText(m[2]) : null
    if (m && tail) {
      const town = lookup(m[1], tail)
      if (town) return town
    }
  }
  return null
}

// ── Pins ──────────────────────────────────────────────────────────────────────

/** A town with events: one pin. */
export interface TownPin<E = UnifiedTournament> {
  key: string
  town: Town
  /** The town's events, by date and then name (the Clubs map uses the same pin for one club, whose "events" are the club itself). */
  events: E[]
  /** Any of its events is hosted by the LCA. */
  lca: boolean
}

const byDate = (a: UnifiedTournament, b: UnifiedTournament) =>
  (a.start_date ?? '').localeCompare(b.start_date ?? '') || a.name.localeCompare(b.name)

/** The events as one pin per town, by town name, and the events no town in the table matches, by date. */
export function pinsFor(tournaments: UnifiedTournament[]): { pins: TownPin[]; unplaced: UnifiedTournament[] } {
  const byTown = new Map<string, TownPin>()
  const unplaced: UnifiedTournament[] = []
  for (const t of tournaments) {
    const town = locateTournament(t)
    if (!town) {
      unplaced.push(t)
      continue
    }
    const pin = byTown.get(town.key) ?? { key: town.key, town, events: [], lca: false }
    pin.events.push(t)
    pin.lca ||= runByLca(t)
    byTown.set(town.key, pin)
  }
  const pins = [...byTown.values()].sort((a, b) => a.town.name.localeCompare(b.town.name) || a.town.state.localeCompare(b.town.state))
  for (const pin of pins) pin.events.sort(byDate)
  return { pins, unplaced: unplaced.sort(byDate) }
}

/** Where the map is drawn in its frame: screen = k * map + t. */
export interface MapView {
  k: number
  tx: number
  ty: number
}

export const toScreen = (view: MapView, x: number, y: number): [number, number] => [view.k * x + view.tx, view.k * y + view.ty]

/** Pins drawn as one mark: one town, or a cluster of towns too close to tell apart at this zoom. */
export interface PinMark<E = UnifiedTournament> {
  /** The town's key for one town, "cluster:" and its first town's key for several. */
  key: string
  /** The town with the most events, where the mark is drawn. */
  anchor: TownPin<E>
  /** Its towns, the anchor first and then by name. */
  pins: TownPin<E>[]
  count: number
  lca: boolean
  /** Screen pixels in the frame. */
  sx: number
  sy: number
}

/**
 * The marks to draw at this view: every pin, with any whose mark would sit
 * closer than `spacing` pixels to a bigger town's joined into that town's
 * mark. The bigger towns are placed first (most events, then by name), and a
 * town joins the first mark it is near, so every mark is at least `spacing`
 * from every other and the same pins always give the same marks. Marks come
 * back by town name, the order the list beside the map uses.
 */
export function clusterPins<E>(pins: TownPin<E>[], view: MapView, spacing: number): PinMark<E>[] {
  const order = [...pins].sort((a, b) => b.events.length - a.events.length || a.town.name.localeCompare(b.town.name))
  const marks: PinMark<E>[] = []
  for (const pin of order) {
    const [sx, sy] = toScreen(view, pin.town.x, pin.town.y)
    const near = marks.find((m) => Math.hypot(m.sx - sx, m.sy - sy) < spacing)
    if (near) {
      near.pins.push(pin)
      near.count += pin.events.length
      near.lca ||= pin.lca
    } else {
      marks.push({ key: pin.key, anchor: pin, pins: [pin], count: pin.events.length, lca: pin.lca, sx, sy })
    }
  }
  for (const mark of marks) {
    if (mark.pins.length > 1) {
      mark.key = `cluster:${mark.anchor.key}`
      const [first, ...rest] = mark.pins
      mark.pins = [first, ...rest.sort((a, b) => a.town.name.localeCompare(b.town.name))]
    }
  }
  return marks.sort((a, b) => a.anchor.town.name.localeCompare(b.anchor.town.name))
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "New Orleans, LA". */
export const townLabel = (pin: TownPin<unknown>) => `${pin.town.name}, ${pin.town.state}`

/** A pin's name for a screen reader: "New Orleans, LA, 7 tournaments", or with its nearby towns for a stack. */
export function markName(mark: PinMark): string {
  const count = plural(mark.count, 'tournament', 'tournaments')
  if (mark.pins.length === 1) return `${townLabel(mark.anchor)}, ${count}`
  return `${townLabel(mark.anchor)} and ${plural(mark.pins.length - 1, 'nearby town', 'nearby towns')}, ${count}`
}

// ── The view ──────────────────────────────────────────────────────────────────

export type Box = readonly [number, number, number, number]

/** The box around the points, in map units, or null for none. */
export function boxOf(points: ReadonlyArray<{ x: number; y: number }>): Box | null {
  if (points.length === 0) return null
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** The smallest box holding both, either of which may be missing. */
export function unionBox(a: Box | null, b: Box | null): Box | null {
  if (!a) return b
  if (!b) return a
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]
}

/** The zoom that fills the frame with the map (nothing outside the map shows), and the closest zoom. */
export function zoomLimits(width: number, height: number): { min: number; max: number } {
  const min = Math.max(width / MAP_SIZE.width, height / MAP_SIZE.height)
  // At the closest zoom the frame's longer side spans about 100 kilometers (250 map units), or less on a
  // small frame such as a phone's: never under 2.8 pixels a map unit, so towns about 7 kilometers apart
  // (New Orleans and its suburbs) still come apart into pins of their own there.
  return { min, max: Math.max(min * 2, Math.max(width, height) / 250, 2.8) }
}

/** The view moved, if it must be, so the frame shows only the map, at a zoom inside the limits. */
export function clampView(view: MapView, width: number, height: number): MapView {
  const { min, max } = zoomLimits(width, height)
  const k = Math.min(max, Math.max(min, view.k))
  const tx = Math.min(0, Math.max(width - k * MAP_SIZE.width, view.tx))
  const ty = Math.min(0, Math.max(height - k * MAP_SIZE.height, view.ty))
  return { k, tx, ty }
}

/**
 * The view that shows the box whole, centred, with `padding` pixels to spare
 * on every side, kept inside the zoom limits and the map. A box smaller than
 * `minSpan` map units (one town) is grown to it, so one pin is shown with its
 * surroundings rather than at the closest zoom.
 */
export function fitBox(box: Box, width: number, height: number, padding = 48, minSpan = 220): MapView {
  const cx = (box[0] + box[2]) / 2
  const cy = (box[1] + box[3]) / 2
  const w = Math.max(box[2] - box[0], minSpan)
  const h = Math.max(box[3] - box[1], minSpan * (height / Math.max(width, 1)))
  const k = Math.min((width - 2 * padding) / w, (height - 2 * padding) / h)
  const clamped = clampView({ k, tx: 0, ty: 0 }, width, height)
  return clampView({ k: clamped.k, tx: width / 2 - clamped.k * cx, ty: height / 2 - clamped.k * cy }, width, height)
}

/** The view zoomed by `factor` about the screen point (px, py), kept inside the limits and the map. */
export function zoomAbout(view: MapView, factor: number, px: number, py: number, width: number, height: number): MapView {
  const { min, max } = zoomLimits(width, height)
  const k = Math.min(max, Math.max(min, view.k * factor))
  const mx = (px - view.tx) / view.k
  const my = (py - view.ty) / view.k
  return clampView({ k, tx: px - k * mx, ty: py - k * my }, width, height)
}

// ── Zooming in on a pin ───────────────────────────────────────────────────────

/**
 * The zoom a town's pin brings the map to: the frame's longer side spans about
 * 160 kilometers (400 map units), inside the zoom limits.
 */
export function townZoom(width: number, height: number): number {
  const { min, max } = zoomLimits(width, height)
  return Math.min(max, Math.max(min, Math.max(width, height) / 400))
}

/**
 * The view a town's pin moves to before its list opens: the town at the town
 * zoom, centered across and a little above the middle so the list has room
 * below it. A view already closer than that keeps its zoom; it never zooms out.
 */
export function zoomToTown(view: MapView, town: { x: number; y: number }, width: number, height: number): MapView {
  const k = Math.max(view.k, townZoom(width, height))
  return clampView({ k, tx: width / 2 - k * town.x, ty: height * 0.4 - k * town.y }, width, height)
}

/**
 * The view a stack's pin (nearby towns joined into one mark) moves to: its
 * towns framed with `padding` pixels to spare, never further out than the view
 * already is, and whether its towns come apart there into more than one mark.
 * They do not only when they sit too close to tell apart even at the closest
 * zoom; the page then opens their joined list instead.
 */
export function zoomToStack<E>(
  mark: PinMark<E>, pins: TownPin<E>[], view: MapView, width: number, height: number, spacing: number, padding = 64,
): { view: MapView; splits: boolean } {
  const box = boxOf(mark.pins.map((p) => p.town))!
  const k = Math.max(view.k, fitBox(box, width, height, padding, 0).k)
  const cx = (box[0] + box[2]) / 2
  const cy = (box[1] + box[3]) / 2
  const target = clampView({ k, tx: width / 2 - k * cx, ty: height / 2 - k * cy }, width, height)
  const keys = new Set(mark.pins.map((p) => p.key))
  const after = clusterPins(pins, target, spacing).filter((m) => m.pins.some((p) => keys.has(p.key)))
  return { view: target, splits: after.length > 1 }
}

// ── City names ────────────────────────────────────────────────────────────────

/**
 * The towns whose names the map writes, by rank: rank 1 at every zoom, rank 2
 * once a state fills the frame, rank 3 closer in. Each must be in the table.
 */
export const TOWN_LABELS: ReadonlyArray<readonly [string, string, 1 | 2 | 3]> = [
  ['New Orleans', 'LA', 1], ['Baton Rouge', 'LA', 1], ['Shreveport', 'LA', 1], ['Lafayette', 'LA', 1],
  ['Lake Charles', 'LA', 1], ['Monroe', 'LA', 1], ['Alexandria', 'LA', 1],
  ['Houston', 'TX', 1], ['Dallas', 'TX', 1], ['San Antonio', 'TX', 1], ['Austin', 'TX', 1], ['Jackson', 'MS', 1],
  ['Mobile', 'AL', 1], ['Birmingham', 'AL', 1], ['Montgomery', 'AL', 1], ['Little Rock', 'AR', 1], ['Memphis', 'TN', 1],
  ['Pensacola', 'FL', 1], ['Tallahassee', 'FL', 1], ['Atlanta', 'GA', 1], ['Nashville', 'TN', 1], ['Oklahoma City', 'OK', 1],
  ['Tulsa', 'OK', 1],
  ['Houma', 'LA', 2], ['Hammond', 'LA', 2], ['Slidell', 'LA', 2], ['Natchitoches', 'LA', 2], ['Ruston', 'LA', 2],
  ['New Iberia', 'LA', 2], ['Thibodaux', 'LA', 2], ['Beaumont', 'TX', 2], ['Tyler', 'TX', 2], ['Corpus Christi', 'TX', 2],
  ['Waco', 'TX', 2], ['Hattiesburg', 'MS', 2], ['Gulfport', 'MS', 2], ['Natchez', 'MS', 2], ['Vicksburg', 'MS', 2],
  ['Meridian', 'MS', 2], ['Tupelo', 'MS', 2], ['Texarkana', 'AR', 2], ['El Dorado', 'AR', 2], ['Pine Bluff', 'AR', 2],
  ['Hot Springs', 'AR', 2], ['Tuscaloosa', 'AL', 2], ['Dothan', 'AL', 2], ['Huntsville', 'AL', 2], ['Panama City', 'FL', 2],
  ['Fort Worth', 'TX', 2], ['Columbus', 'GA', 2], ['Chattanooga', 'TN', 2], ['Brownsville', 'TX', 2], ['McAllen', 'TX', 2],
  ['Wichita Falls', 'TX', 2], ['Fayetteville', 'AR', 2], ['Jonesboro', 'AR', 2], ['Springfield', 'MO', 2], ['Fort Smith', 'AR', 2],
  ['Opelousas', 'LA', 3], ['Covington', 'LA', 3], ['Mandeville', 'LA', 3], ['Metairie', 'LA', 3], ['Kenner', 'LA', 3],
  ['Morgan City', 'LA', 3], ['Abbeville', 'LA', 3], ['Crowley', 'LA', 3], ['Jennings', 'LA', 3], ['Sulphur', 'LA', 3],
  ['DeRidder', 'LA', 3], ['Leesville', 'LA', 3], ['Minden', 'LA', 3], ['Bossier City', 'LA', 3], ['West Monroe', 'LA', 3],
  ['Bastrop', 'LA', 3], ['Pineville', 'LA', 3], ['Marksville', 'LA', 3], ['Bogalusa', 'LA', 3], ['Gonzales', 'LA', 3],
  ['Denham Springs', 'LA', 3], ['Plaquemine', 'LA', 3], ['Eunice', 'LA', 3], ['Ville Platte', 'LA', 3], ['Many', 'LA', 3],
  ['Jena', 'LA', 3], ['Winnfield', 'LA', 3], ['Tallulah', 'LA', 3], ['Franklin', 'LA', 3], ['Breaux Bridge', 'LA', 3],
  ['LaPlace', 'LA', 3], ['Port Arthur', 'TX', 3], ['Lufkin', 'TX', 3], ['Nacogdoches', 'TX', 3], ['Longview', 'TX', 3],
  ['McComb', 'MS', 3], ['Brookhaven', 'MS', 3], ['Picayune', 'MS', 3], ['Laurel', 'MS', 3], ['Biloxi', 'MS', 3],
  ['Pascagoula', 'MS', 3], ['Fairhope', 'AL', 3], ['Destin', 'FL', 3], ['Fort Walton Beach', 'FL', 3],
]

/** A name to write: the town's place on the map and its rank. */
export interface TownLabel {
  town: Town
  rank: 1 | 2 | 3
}

export const LABEL_TOWNS: TownLabel[] = TOWN_LABELS.flatMap(([name, state, rank]) => {
  const town = findTown(name, state)
  return town ? [{ town, rank }] : []
})

/**
 * The lowest rank of name written at this zoom. A state fills the frame at
 * about 0.4 pixels a map unit on a desktop.
 */
export function labelRankAt(k: number): 1 | 2 | 3 {
  if (k >= 0.95) return 3
  if (k >= 0.42) return 2
  return 1
}

/** A box on the screen, [left, top, right, bottom]. */
export type ScreenBox = [number, number, number, number]

const overlaps = (a: ScreenBox, b: ScreenBox) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

/** About how wide a name is in pixels, at the map's 11 or 12 pixel type. */
export function nameWidth(name: string, px = 11.5): number {
  return Math.ceil(name.length * px * 0.56) + 2
}

export interface PlacedName {
  key: string
  text: string
  /** The dot's place, screen pixels. */
  x: number
  y: number
  /** The name sits to the right of its dot, or to its left where the right is taken. */
  side: 'right' | 'left'
  rank: 1 | 2 | 3
}

/**
 * The town names to write, none touching a pin, another name, or the
 * frame's edge: the ranks the zoom shows, the bigger ranks first and in the
 * table's order within a rank, each to the right of its dot, or to its left
 * where the right is taken, or not at all. `taken` holds the boxes already
 * used (the pins and their names), and `skip` the towns that have a pin.
 */
export function placeTownNames(view: MapView, width: number, height: number, taken: ScreenBox[], skip: Set<string>): PlacedName[] {
  const maxRank = labelRankAt(view.k)
  const used = [...taken]
  const placed: PlacedName[] = []
  const height1 = 16
  for (const { town, rank } of LABEL_TOWNS) {
    if (rank > maxRank || skip.has(town.key)) continue
    const [x, y] = toScreen(view, town.x, town.y)
    if (x < 4 || y < 4 || x > width - 4 || y > height - 4) continue
    const w = nameWidth(town.name)
    const dot: ScreenBox = [x - 4, y - 4, x + 4, y + 4]
    const right: ScreenBox = [x + 6, y - height1 / 2, x + 8 + w, y + height1 / 2]
    const left: ScreenBox = [x - 8 - w, y - height1 / 2, x - 6, y + height1 / 2]
    const fits = (box: ScreenBox) => box[0] >= 2 && box[2] <= width - 2 && box[1] >= 2 && box[3] <= height - 2 && !used.some((u) => overlaps(u, box)) && !used.some((u) => overlaps(u, dot))
    const side = fits(right) ? 'right' : fits(left) ? 'left' : null
    if (!side) continue
    used.push(side === 'right' ? right : left, dot)
    placed.push({ key: town.key, text: town.name, x, y, side, rank })
  }
  return placed
}

// ── Every name on the map ─────────────────────────────────────────────────────

/** A pin's mark (one town, and a stack of towns), and the box it can be pressed in, in pixels. */
export const PIN_SIZE = 30
export const STACK_SIZE = 36
export const TARGET = 44
/** Marks closer than this join, so no two 44 pixel targets overlap. */
export const SPACING = 46

export interface PinName {
  key: string
  text: string
  /** Where the text is anchored, screen pixels, its middle line at y. */
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
}

export interface MapNames {
  pinNames: PinName[]
  states: Array<{ code: string; text: string; x: number; y: number }>
  towns: PlacedName[]
}

/**
 * Every name the map writes at this view, none touching another, a pin, or
 * the frame's edge:
 *   1. each pin's town ("New Orleans", or "New Orleans +2" for a stack), the
 *      biggest first, to the right of its pin, else to its left, below it or
 *      above it, else not at all (the pin's button still says it);
 *   2. the states' names, where they touch nothing;
 *   3. the big towns' names (placeTownNames), skipping towns with a pin.
 */
export function placeMapNames<E>(marks: PinMark<E>[], pins: TownPin<E>[], view: MapView, width: number, height: number): MapNames {
  const boxOfMark = (m: PinMark<E>): ScreenBox => [m.sx - TARGET / 2, m.sy - TARGET / 2, m.sx + TARGET / 2, m.sy + TARGET / 2]
  const taken: Array<{ box: ScreenBox; owner: string }> = marks.map((m) => ({ box: boxOfMark(m), owner: m.key }))
  const inside = (b: ScreenBox) => b[0] >= 2 && b[2] <= width - 2 && b[1] >= 2 && b[3] <= height - 2
  const pinNames: PinName[] = []
  const byCount = [...marks].sort((a, b) => b.count - a.count || a.anchor.town.name.localeCompare(b.anchor.town.name))
  for (const m of byCount) {
    const text = m.pins.length > 1 ? `${m.anchor.town.name} +${m.pins.length - 1}` : m.anchor.town.name
    const w = nameWidth(text, 12.5)
    const r = (m.pins.length > 1 ? STACK_SIZE : PIN_SIZE) / 2
    const candidates: Array<{ box: ScreenBox; name: PinName }> = [
      { box: [m.sx + r + 6, m.sy - 9, m.sx + r + 6 + w, m.sy + 9], name: { key: m.key, text, x: m.sx + r + 6, y: m.sy, anchor: 'start' } },
      { box: [m.sx - r - 6 - w, m.sy - 9, m.sx - r - 6, m.sy + 9], name: { key: m.key, text, x: m.sx - r - 6, y: m.sy, anchor: 'end' } },
      { box: [m.sx - w / 2, m.sy + r + 3, m.sx + w / 2, m.sy + r + 21], name: { key: m.key, text, x: m.sx, y: m.sy + r + 12, anchor: 'middle' } },
      { box: [m.sx - w / 2, m.sy - r - 21, m.sx + w / 2, m.sy - r - 3], name: { key: m.key, text, x: m.sx, y: m.sy - r - 12, anchor: 'middle' } },
    ]
    const fit = candidates.find((c) => inside(c.box) && !taken.some((u) => u.owner !== m.key && overlaps(u.box, c.box)))
    if (!fit) continue
    taken.push({ box: fit.box, owner: `name:${m.key}` })
    pinNames.push(fit.name)
  }
  const states: MapNames['states'] = []
  for (const s of STATE_LABELS) {
    const [x, y] = toScreen(view, s.x, s.y)
    const text = s.name.toUpperCase()
    const w = Math.ceil(text.length * 10.5 * 0.82)
    const box: ScreenBox = [x - w / 2, y - 8, x + w / 2, y + 8]
    if (box[0] < 4 || box[2] > width - 4 || box[1] < 4 || box[3] > height - 4) continue
    if (taken.some((u) => overlaps(u.box, box))) continue
    taken.push({ box, owner: `state:${s.code}` })
    states.push({ code: s.code, text, x, y })
  }
  const towns = placeTownNames(view, width, height, taken.map((u) => u.box), new Set(pins.map((p) => p.key)))
  return { pinNames, states, towns }
}
