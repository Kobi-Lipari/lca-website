// test/unit/tournament-map-places.test.ts
//
// The Tournaments map as plain data (decision 116,
// src/areas/events/map/mapPlaces.ts and the committed data beside it):
// - an event is placed at its town by town and state, whatever the case,
//   spacing, periods, apostrophes or "Saint" and "St." of how it was typed, a
//   location's other parts and its zip code skipped, a state written in it
//   winning over the feed's state; a town not in the table is not placed and
//   is kept in a list of its own, never dropped;
// - one pin per town, its events by date, LCA hosted when any of them is;
// - pins too close to tell apart join the bigger town's mark, every mark at
//   least the spacing from every other, and zooming in splits them;
// - fitting a box into the frame, and the frame kept inside the map;
// - a town's pin zooms in on its town, never out; a stack's pin zooms to fit
//   its towns so they come apart, and says when they cannot even at the
//   closest zoom;
// - no name on the map touches another name, a pin or the frame's edge;
// - the shipped outlines and towns: every town inside the map, Louisiana's
//   towns inside Louisiana's frame, and all of it small (under 60 KB gzipped).
// Every name is made up.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { GULF_PATHS, STATE_FRAMES } from '@/areas/events/map/gulfMapData'
import { MAP_SIZE, project } from '@/areas/events/map/gulfProjection'
import {
  SPACING, TARGET, boxOf, clampView, clusterPins, findTown, fitBox, locateTournament, markName, pinsFor, placeMapNames, townKey,
  townZoom, zoomAbout, zoomLimits, zoomToStack, zoomToTown, type MapView, type ScreenBox,
} from '@/areas/events/map/mapPlaces'
import { TOWNS } from '@/areas/events/map/mapTowns'

let id = 0
function event(city: string | null, state: string | null, over: Partial<UnifiedTournament> = {}): UnifiedTournament {
  id++
  return {
    id: `e${id}`, name: `Fixture Event ${id}`, start_date: '2026-12-12', end_date: null, organizer: null, city, state, venue: null,
    rating_system: null, eligibility: null, contact: null, link: null, is_lca: 0, source: 'clearinghouse', sections: [], ...over,
  }
}

const overlaps = (a: ScreenBox, b: ScreenBox) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

describe('finding an event\'s town', () => {
  it('spells a name one way for matching', () => {
    expect(townKey('  St. Martinville ')).toBe(townKey('Saint Martinville'))
    expect(townKey("D'Iberville")).toBe(townKey('DIberville'))
    expect(townKey('Helena-West   Helena')).toBe('helena west helena')
    expect(townKey('BATON ROUGE')).toBe('baton rouge')
  })

  it.each([
    ['Baton Rouge', 'LA', 'LA|Baton Rouge'],
    ['baton  rouge', 'LA', 'LA|Baton Rouge'],
    ['Baton Rouge, LA', 'LA', 'LA|Baton Rouge'],
    ['Fixture Community Center, Baton Rouge, LA 70808', 'LA', 'LA|Baton Rouge'],
    ['Saint Francisville', 'LA', 'LA|St. Francisville'],
    ['new orleans', 'la', 'LA|New Orleans'],
    ['Bogalusa Louisiana', 'LA', 'LA|Bogalusa'],
    ['Lake Charles La', 'LA', 'LA|Lake Charles'],
    ['Gulfport', 'MS', 'MS|Gulfport'],
    // An LCA event's state field is always Louisiana: a state written in the location wins.
    ['Gulfport, MS', 'LA', 'MS|Gulfport'],
    ["d'iberville", 'MS', "MS|D'Iberville"],
    ['Pensacola, Florida', null, 'FL|Pensacola'],
    // No state anywhere: Louisiana first, then a town only one state has.
    ['Lafayette', null, 'LA|Lafayette'],
    ['Mobile', null, 'AL|Mobile'],
  ])('finds "%s" (state %s) at %s', (city, state, key) => {
    expect(locateTournament({ city, state })?.key).toBe(key)
  })

  it('places nothing for a town the table does not hold, or no town at all', () => {
    expect(locateTournament({ city: 'Online', state: 'LA' })).toBeNull()
    expect(locateTournament({ city: 'Fixtureville', state: 'LA' })).toBeNull()
    expect(locateTournament({ city: '', state: 'LA' })).toBeNull()
    expect(locateTournament({ city: null, state: 'MS' })).toBeNull()
    // A town of another state, asked for in the wrong one.
    expect(locateTournament({ city: 'Gulfport', state: 'AL' })).toBeNull()
  })

  it('holds every Louisiana place the Census lists, and the big Gulf South cities', () => {
    expect(TOWNS.LA.length).toBeGreaterThan(450)
    for (const [name, state] of [['Houston', 'TX'], ['Jackson', 'MS'], ['Mobile', 'AL'], ['Pensacola', 'FL'], ['Little Rock', 'AR'], ['Memphis', 'TN']]) {
      expect(findTown(name, state), `${name}, ${state}`).not.toBeNull()
    }
  })
})

describe('pins', () => {
  it('makes one pin per town, by town name, its events by date, LCA hosted when any of them is', () => {
    const later = event('New Orleans', 'LA', { start_date: '2027-01-09', name: 'Fixture B' })
    const sooner = event('new orleans, LA', 'LA', { start_date: '2026-12-20', name: 'Fixture A', is_lca: 1, source: 'lca' })
    const metairie = event('Metairie', 'LA')
    const online = event('Online', 'LA', { start_date: '2027-02-01' })
    const nowhere = event(null, 'LA', { start_date: '2026-12-15' })
    const { pins, unplaced } = pinsFor([later, metairie, online, sooner, nowhere])
    expect(pins.map((p) => [p.key, p.events.map((e) => e.name), p.lca])).toEqual([
      ['LA|Metairie', [metairie.name], false],
      ['LA|New Orleans', ['Fixture A', 'Fixture B'], true],
    ])
    // Never dropped: listed by date under "Not shown on the map".
    expect(unplaced).toEqual([nowhere, online])
  })

  it('names a pin for its town and count, and a stack for its nearby towns', () => {
    const { pins } = pinsFor([event('New Orleans', 'LA'), event('New Orleans', 'LA'), event('Metairie', 'LA'), event('Kenner', 'LA')])
    const far = clusterPins(pins, { k: 3, tx: 0, ty: 0 }, SPACING)
    expect(far.map(markName)).toEqual(['Kenner, LA, 1 tournament', 'Metairie, LA, 1 tournament', 'New Orleans, LA, 2 tournaments'])
    const near = clusterPins(pins, { k: 0.2, tx: 0, ty: 0 }, SPACING)
    expect(near.map(markName)).toEqual(['New Orleans, LA and 2 nearby towns, 4 tournaments'])
  })
})

describe('clustering', () => {
  const towns = ['New Orleans', 'Metairie', 'Kenner', 'Slidell', 'Baton Rouge', 'Gonzales', 'Lafayette', 'Shreveport', 'Monroe']
  const list = towns.flatMap((name, i) => Array.from({ length: (i % 3) + 1 }, () => event(name, 'LA')))
  const { pins } = pinsFor(list)

  it('keeps every mark at least the spacing from every other, at every zoom', () => {
    for (const k of [0.12, 0.25, 0.4, 0.8, 1.6, 3.2]) {
      const marks = clusterPins(pins, { k, tx: 0, ty: 0 }, SPACING)
      for (const a of marks) for (const b of marks) if (a !== b) expect(Math.hypot(a.sx - b.sx, a.sy - b.sy), `k ${k}`).toBeGreaterThanOrEqual(SPACING)
      // Every pin is in exactly one mark, and the counts add up.
      expect(marks.flatMap((m) => m.pins.map((p) => p.key)).sort()).toEqual(pins.map((p) => p.key).sort())
      expect(marks.reduce((n, m) => n + m.count, 0)).toBe(list.length)
    }
  })

  it('joins close towns into the one with the most events, and splits them as the map zooms in', () => {
    const out = clusterPins(pins, { k: 0.25, tx: 0, ty: 0 }, SPACING)
    const metro = out.find((m) => m.pins.some((p) => p.town.name === 'Metairie'))!
    expect(metro.key.startsWith('cluster:')).toBe(true)
    expect(metro.anchor.events.length).toBe(Math.max(...metro.pins.map((p) => p.events.length)))
    const inside = clusterPins(pins, { k: 4, tx: 0, ty: 0 }, SPACING)
    expect(inside).toHaveLength(pins.length)
    expect(inside.every((m) => m.pins.length === 1 && !m.key.startsWith('cluster:'))).toBe(true)
  })

  it('gives the same marks for the same pins, in the list\'s order, wherever the map is moved', () => {
    const a = clusterPins(pins, { k: 0.5, tx: 0, ty: 0 }, SPACING)
    const b = clusterPins([...pins].reverse(), { k: 0.5, tx: -300, ty: 120 }, SPACING)
    expect(b.map((m) => [m.key, m.pins.map((p) => p.key)])).toEqual(a.map((m) => [m.key, m.pins.map((p) => p.key)]))
    expect(a.map((m) => m.anchor.town.name)).toEqual([...a.map((m) => m.anchor.town.name)].sort((x, y) => x.localeCompare(y)))
  })
})

describe('the view', () => {
  const [w, h] = [800, 520]
  const inMap = (v: MapView) => v.tx <= 1e-9 && v.ty <= 1e-9 && v.tx + v.k * MAP_SIZE.width >= w - 1e-9 && v.ty + v.k * MAP_SIZE.height >= h - 1e-9

  it('fits Louisiana inside the frame with room to spare, and never shows past the map\'s edge', () => {
    const box = STATE_FRAMES.LA
    const v = fitBox(box, w, h)
    const [x0, y0] = [v.k * box[0] + v.tx, v.k * box[1] + v.ty]
    const [x1, y1] = [v.k * box[2] + v.tx, v.k * box[3] + v.ty]
    expect(x0).toBeGreaterThanOrEqual(40)
    expect(y0).toBeGreaterThanOrEqual(40)
    expect(x1).toBeLessThanOrEqual(w - 40)
    expect(y1).toBeLessThanOrEqual(h - 40)
    expect(inMap(v)).toBe(true)
  })

  it('shows one town with its surroundings, not at the closest zoom', () => {
    const town = findTown('Monroe', 'LA')!
    const v = fitBox(boxOf([town])!, w, h)
    expect(v.k).toBeLessThan(zoomLimits(w, h).max)
    expect(v.k * town.x + v.tx).toBeCloseTo(w / 2, 0)
  })

  it('keeps every zoom inside the limits and the frame inside the map', () => {
    const { min, max } = zoomLimits(w, h)
    expect(clampView({ k: min / 4, tx: 500, ty: 500 }, w, h).k).toBe(min)
    expect(clampView({ k: max * 4, tx: 0, ty: 0 }, w, h).k).toBe(max)
    expect(inMap(clampView({ k: 1, tx: 400, ty: -99999 }, w, h))).toBe(true)
    const v = zoomAbout({ k: 0.5, tx: -400, ty: -300 }, 2, 200, 100, w, h)
    expect(inMap(v)).toBe(true)
    // The point under the pointer stays put while zooming, away from the map's edges.
    const before = [(200 + 400) / 0.5, (100 + 300) / 0.5]
    expect((200 - v.tx) / v.k).toBeCloseTo(before[0], 6)
    expect((100 - v.ty) / v.k).toBeCloseTo(before[1], 6)
  })
})

describe('zooming in on a pin', () => {
  const W = 800
  const H = 520
  const crowd = pinsFor([
    event('New Orleans', 'LA'), event('New Orleans', 'LA'), event('Metairie', 'LA'), event('Kenner', 'LA'),
    event('Arabi', 'LA'), event('Chalmette', 'LA'), event('Baton Rouge', 'LA'),
  ]).pins
  const wide = fitBox(STATE_FRAMES.LA, W, H)
  const stackOf = (view: MapView, town: string) => clusterPins(crowd, view, SPACING).find((m) => m.pins.some((p) => p.town.name === town))!

  it('zooms a town\'s pin in to the town zoom with the town centered across, and never zooms out', () => {
    const baton = crowd.find((p) => p.town.name === 'Baton Rouge')!
    const near = zoomToTown(wide, baton.town, W, H)
    expect(near.k).toBeCloseTo(townZoom(W, H))
    expect(near.k).toBeGreaterThan(wide.k)
    expect(near.k * baton.town.x + near.tx).toBeCloseTo(W / 2)
    expect(near.k * baton.town.y + near.ty).toBeCloseTo(H * 0.4)
    // Already closer than the town zoom: the zoom stays, only the town is brought to the middle.
    const closer = { ...near, k: zoomLimits(W, H).max }
    expect(zoomToTown(closer, baton.town, W, H).k).toBe(closer.k)
  })

  it('zooms a stack\'s pin to fit just its towns, where each comes apart into its own pin', () => {
    const stack = stackOf(wide, 'Metairie')
    expect(stack.pins.map((p) => p.town.name).sort()).toEqual(['Arabi', 'Chalmette', 'Kenner', 'Metairie', 'New Orleans'])
    const { view, splits } = zoomToStack(stack, crowd, wide, W, H, SPACING)
    expect(splits).toBe(true)
    expect(view.k).toBeGreaterThan(wide.k)
    // Every one of its towns is inside the frame.
    for (const p of stack.pins) {
      const sx = view.k * p.town.x + view.tx
      const sy = view.k * p.town.y + view.ty
      expect(sx).toBeGreaterThanOrEqual(0)
      expect(sx).toBeLessThanOrEqual(W)
      expect(sy).toBeGreaterThanOrEqual(0)
      expect(sy).toBeLessThanOrEqual(H)
    }
    const after = clusterPins(crowd, view, SPACING).filter((m) => m.pins.some((p) => stack.pins.includes(p)))
    expect(after.length).toBeGreaterThan(1)
  })

  it('says when a stack cannot come apart even at the closest zoom', () => {
    const closest = { ...wide, k: zoomLimits(W, H).max }
    const two = pinsFor([event('Arabi', 'LA'), event('Chalmette', 'LA')]).pins
    const stack = clusterPins(two, closest, SPACING)
    expect(stack).toHaveLength(1)
    const { view, splits } = zoomToStack(stack[0], two, closest, W, H, SPACING)
    expect(splits).toBe(false)
    expect(view.k).toBe(closest.k)
  })
})

describe('the names on the map', () => {
  const list = ['New Orleans', 'Metairie', 'Kenner', 'Baton Rouge', 'Gonzales', 'Lafayette', 'Lake Charles', 'Houma', 'Thibodaux', 'Shreveport', 'Monroe', 'Alexandria']
    .flatMap((name, i) => Array.from({ length: (i % 2) + 1 }, () => event(name, 'LA')))
  const { pins } = pinsFor(list)

  it.each([[800, 520], [375, 420], [1100, 580]])('touch no other name, no pin and no edge at %ix%i', (w, h) => {
    for (const fit of [fitBox(STATE_FRAMES.LA, w, h), zoomAbout(fitBox(STATE_FRAMES.LA, w, h), 2.5, w / 2, h / 2, w, h)]) {
      const marks = clusterPins(pins, fit, SPACING)
      const names = placeMapNames(marks, pins, fit, w, h)
      const pinBoxes = marks.map((m): ScreenBox => [m.sx - TARGET / 2, m.sy - TARGET / 2, m.sx + TARGET / 2, m.sy + TARGET / 2])
      const boxes: ScreenBox[] = [
        ...names.pinNames.map((n): ScreenBox => {
          const width = n.text.length * 12.5 * 0.56 + 2
          const left = n.anchor === 'start' ? n.x : n.anchor === 'end' ? n.x - width : n.x - width / 2
          return [left + 1, n.y - 8, left + width - 1, n.y + 8]
        }),
        ...names.towns.map((n): ScreenBox => n.side === 'right' ? [n.x + 7, n.y - 7, n.x + 8 + n.text.length * 6, n.y + 7] : [n.x - 8 - n.text.length * 6, n.y - 7, n.x - 7, n.y + 7]),
      ]
      for (const [i, a] of boxes.entries()) {
        expect(a[0], 'inside the frame').toBeGreaterThanOrEqual(0)
        expect(a[2], 'inside the frame').toBeLessThanOrEqual(w)
        for (const [j, b] of boxes.entries()) if (i !== j) expect(overlaps(a, b), `names ${i} and ${j}`).toBe(false)
      }
      // A pin's own name may sit beside it; no other pin is under any name.
      names.pinNames.forEach((n, i) => {
        for (const [j, p] of pinBoxes.entries()) if (marks[j].key !== n.key) expect(overlaps(boxes[i], p), `${n.text} over a pin`).toBe(false)
      })
      names.towns.forEach((n, i) => {
        for (const p of pinBoxes) expect(overlaps(boxes[names.pinNames.length + i], p), `${n.text} over a pin`).toBe(false)
      })
      // A town with a pin is named once, by its pin.
      const pinned = new Set(pins.map((p) => p.town.name))
      expect(names.towns.filter((n) => pinned.has(n.text))).toEqual([])
    }
  })

  it('writes a pin\'s name below it when both its sides are taken', () => {
    const two = pinsFor([event('Baton Rouge', 'LA'), event('Lafayette', 'LA')]).pins
    const view: MapView = { k: 1, tx: 0, ty: 0 }
    const [br, laf] = clusterPins(two, view, SPACING)
    // A frame so narrow that neither side of either pin is free: each name goes below or above its pin.
    const narrow = placeMapNames([{ ...br, sx: 60, sy: 100 }, { ...laf, sx: 60, sy: 220 }], two, view, 120, 320)
    expect(narrow.pinNames.map((n) => n.anchor)).toEqual(['middle', 'middle'])
  })
})

describe('the shipped map data', () => {
  it('places every town in the table inside the map', () => {
    for (const [state, rows] of Object.entries(TOWNS)) {
      for (const [name, lat, lng] of rows) {
        const [x, y] = project(lng, lat)
        expect(x >= 0 && x <= MAP_SIZE.width && y >= 0 && y <= MAP_SIZE.height, `${name}, ${state}`).toBe(true)
      }
    }
  })

  it('puts Louisiana\'s towns inside Louisiana\'s frame', () => {
    const [x0, y0, x1, y1] = STATE_FRAMES.LA
    for (const [name, lat, lng] of TOWNS.LA) {
      const [x, y] = project(lng, lat)
      expect(x >= x0 && x <= x1 && y >= y0 && y <= y1, name).toBe(true)
    }
  })

  it('draws every shape as path text and frames each state the State filter offers', () => {
    for (const [name, d] of Object.entries(GULF_PATHS)) expect(d, name).toMatch(/^M-?\d+ -?\d+l/)
    expect(Object.keys(STATE_FRAMES).sort()).toEqual(['AL', 'AR', 'FL', 'LA', 'MS', 'TX'])
  })

  it('ships small: the outlines and the towns together are under 60 KB gzipped', () => {
    const bytes = ['gulfMapData.ts', 'mapTowns.ts', 'gulfProjection.ts', 'mapPlaces.ts']
      .map((f) => gzipSync(readFileSync(join(__dirname, '../../src/areas/events/map', f))).length)
      .reduce((a, b) => a + b, 0)
    expect(bytes).toBeLessThan(60 * 1024)
  })
})
