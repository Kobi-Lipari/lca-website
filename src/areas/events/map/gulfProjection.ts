// src/areas/events/map/gulfProjection.ts
//
// The one projection of the Tournaments map (decision 116): a Lambert
// conformal conic, the projection Louisiana's own state plane uses, with its
// standard parallels at 29.5 and 33.5 degrees north and its central meridian
// at 91 degrees west, so Louisiana and its neighbors keep their true shapes.
//
// scripts/map/gulf-outlines.ts draws the committed outlines (gulfMapData.ts)
// through this same function, and the page places each city's pin through
// it, so a pin always sits where its town is on the drawn map. No outside
// service and no map library is used at run time: the formula is below.
//
// Map units: x grows east and y grows south, from the top left corner of the
// map's extent (MAP_EXTENT), the box the outlines were clipped to.

const RAD = Math.PI / 180

/** The cone's two standard parallels and its central meridian, in degrees. */
export const CONE = { parallel1: 29.5, parallel2: 33.5, meridian: -91 } as const

const phi1 = CONE.parallel1 * RAD
const phi2 = CONE.parallel2 * RAD
const tanHalf = (phi: number) => Math.tan(Math.PI / 4 + phi / 2)
const N = Math.log(Math.cos(phi1) / Math.cos(phi2)) / Math.log(tanHalf(phi2) / tanHalf(phi1))
const F = (Math.cos(phi1) * Math.pow(tanHalf(phi1), N)) / N

/**
 * The cone's own coordinates for a point, in radians, with y growing north:
 * the raw projection, before it is scaled to map units. The prep script hands
 * this to d3-geo, which takes longitude and latitude in radians.
 */
export function coneRaw(lambda: number, phi: number): [number, number] {
  const r = F / Math.pow(tanHalf(phi), N)
  const theta = N * (lambda - CONE.meridian * RAD)
  return [r * Math.sin(theta), F - r * Math.cos(theta)]
}

/**
 * Map units per unit of the cone, and the cone point at the extent's top left
 * corner. Chosen for scripts/map/gulf-outlines.ts so the extent below is MAP_SIZE
 * wide; written here so the page needs no prep step to place a pin.
 */
export const SCALE = 16000
export const ORIGIN = { x: -0.1198, y: 0.6784 } as const

/**
 * The map's extent in map units: the outlines are clipped to this box. It is
 * the largest upright box inside 99.6 to 83 degrees west and 25.8 to 37.3
 * degrees north, so it holds Texas from San Antonio and Dallas east, Arkansas,
 * Mississippi, Alabama and the Florida panhandle past Tallahassee, with the
 * Gulf below. It is about as tall as it is wide, so even a wide frame can
 * show all of it. One map unit is about 400 meters.
 */
export const MAP_SIZE = { width: 3700, height: 3125 } as const

/** Longitude and latitude, in degrees, to map units (x east, y south). */
export function project(lng: number, lat: number): [number, number] {
  const [cx, cy] = coneRaw(lng * RAD, lat * RAD)
  return [(cx - ORIGIN.x) * SCALE, (ORIGIN.y - cy) * SCALE]
}
