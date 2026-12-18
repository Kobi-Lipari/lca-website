// src/areas/clubs/clubMap.ts
/// <reference types="google.maps" />
//
// What the club maps share that is not a component: the base map's style,
// the whole-state view, where a club goes on the map, the directions link and
// the loader for the Google Maps script. LCAMap and ClubLocationPicker draw
// the maps; these live in their own module because a component file exports
// only components (react-refresh/only-export-components).
import { CLUB_MAP_PINS, type ClubMapPin } from '@/areas/clubs/clubMapData'
import { LCA } from '@/lib/brand'

declare global {
  interface Window {
    initLCAMap: () => void
    /** Present only once the Maps script has run; the guard below needs it. */
    google?: typeof google
  }
}

// Map styling takes the palette as raw hex; Google Maps has no idea what
// a Tailwind class is.
const NAVY = LCA.navy

/**
 * A quiet base map: the state outline, parishes' towns and water carry the
 * picture, and roads fade into the background. Highway shields and road
 * names are what made the old map read like a road atlas, so they're off;
 * the roads themselves stay faintly visible for finding your way once
 * zoomed in on a club.
 */
export const MAP_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#f4f2ec' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5b6272' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }, { weight: 3 }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f2efe6' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#eeeadf' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#bfd4e6' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#6b8fae' }] },
  { featureType: 'road', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }, { visibility: 'simplified' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e4dfd2' }, { weight: 0.8 }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#ebe7dc' }] },
  { featureType: 'road.local', stylers: [{ visibility: 'simplified' }, { lightness: 20 }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: NAVY }] },
  { featureType: 'administrative.province', elementType: 'geometry.stroke', stylers: [{ color: NAVY }, { weight: 1.6 }] },
  { featureType: 'administrative.province', elementType: 'labels.text.fill', stylers: [{ color: NAVY }] },
  { featureType: 'administrative.country', elementType: 'geometry.stroke', stylers: [{ color: '#8a90a0' }] },
]

/**
 * The same quiet map in the dark look: the colours of the site's own dark map (--map-* in src/index.css), deep navy
 * water under slate land, the state's edge and its names in the gold the site uses on dark. Land and water stay dark
 * enough that a white pin, circle or ring reaches 3:1 against every ground here, and the words reach 4.5:1 on the
 * ground they sit on (test/unit/club-map-dark.test.ts).
 */
export const MAP_STYLES_DARK: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#1f2c4a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#d3dbea' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1f2c4a' }, { weight: 3 }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#1f2c4a' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#243355' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0c1426' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#9fb2d4' }] },
  { featureType: 'water', elementType: 'labels.text.stroke', stylers: [{ color: '#0c1426' }, { weight: 3 }] },
  { featureType: 'road', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2b3c63' }, { visibility: 'simplified' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a4d78' }, { weight: 0.8 }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#33456c' }] },
  { featureType: 'road.local', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#eef1f7' }] },
  { featureType: 'administrative.province', elementType: 'geometry.stroke', stylers: [{ color: '#d8bf6a' }, { weight: 1.6 }] },
  { featureType: 'administrative.province', elementType: 'labels.text.fill', stylers: [{ color: '#d8bf6a' }] },
  { featureType: 'administrative.country', elementType: 'geometry.stroke', stylers: [{ color: '#8d9bbb' }] },
]

/** The style the map draws in: the dark one while the site is in dark mode. */
export const mapStyles = (dark: boolean): google.maps.MapTypeStyle[] => (dark ? MAP_STYLES_DARK : MAP_STYLES)

export const LOUISIANA_CENTER = { lat: 31.0, lng: -91.8 }
/**
 * The area the whole-state view frames. Tuned by eye on the Clubs page:
 * the state's outline is -94.05 to -88.85 by 28.95 to 33.02, but centred on
 * that the view sat too far east, so this is shifted about 0.35 degrees west
 * and drawn about 5% tighter.
 */
export const LOUISIANA_BOUNDS = { south: 29.05, west: -94.28, north: 32.92, east: -89.33 }

/**
 * Fits the whole-state view, keeping the town names readable.
 *
 * Google draws the base map from whole zoom levels and scales it for the
 * levels in between, rounding to the nearest one. Just under a half step
 * (7.49) it scales the zoom 7 map up and the names come out large; just
 * over (7.51) it scales the zoom 8 map down and they come out tiny, with
 * every small town crowding in. So a fit that lands in the lower part of
 * that second range is eased back to just under the half step: a few
 * percent looser, much more readable.
 */
export function fitLouisiana(map: google.maps.Map, padding = 12) {
  const listener = google.maps.event.addListenerOnce(map, 'idle', () => {
    const z = map.getZoom()
    if (z == null) return
    const step = Math.floor(z)
    const frac = z - step
    if (frac >= 0.5 && frac < 0.75) map.setZoom(step + 0.49)
  })
  // If the view was already there, no 'idle' comes; don't leave the
  // listener waiting to re-zoom after the visitor's own next pan.
  window.setTimeout(() => listener.remove(), 2000)
  map.fitBounds(LOUISIANA_BOUNDS, padding)
}

export function directionsUrl(pin: Pick<ClubMapPin, 'lat' | 'lng'>): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${pin.lat},${pin.lng}`
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** A spot on the map, with the original club list's note when it came from there. */
export interface MapPoint {
  lat: number
  lng: number
  description?: string
}

/** One of a club's places with its point, as the new club page draws it on the map. */
export interface PlacePoint {
  name: string
  lat: number
  lng: number
}

/**
 * The places of a club page's answer that have a point, in their order, as
 * plain points for the map and the directions link. A place with no point
 * stays a row on the page with no pin and no Directions. Only the new club
 * page (WS09 step 21) reads it; today's pages never do.
 */
export function placePoints(places: ReadonlyArray<{ name: string; latitude: number | null; longitude: number | null }>): PlacePoint[] {
  return places.flatMap((place) => (
    typeof place.latitude === 'number' && typeof place.longitude === 'number'
      ? [{ name: place.name, lat: place.latitude, lng: place.longitude }]
      : []
  ))
}

/**
 * Where a club goes on the map: the location set on its admin page, or
 * failing that, its entry in the original club list (matched on name).
 * Undefined when it has neither yet.
 */
export function clubLocation(club: { name: string; latitude?: number | null; longitude?: number | null }): MapPoint | undefined {
  if (typeof club.latitude === 'number' && typeof club.longitude === 'number') {
    return { lat: club.latitude, lng: club.longitude, description: findPinByName(club.name)?.description }
  }
  return findPinByName(club.name)
}

/** The original club list's entry for a club, matched on its name. */
export function findPinByName(name: string): ClubMapPin | undefined {
  const t = normalize(name)
  if (!t) return undefined
  return (
    CLUB_MAP_PINS.find((p) => normalize(p.name) === t) ??
    CLUB_MAP_PINS.find((p) => normalize(p.name).includes(t) || t.includes(normalize(p.name)))
  )
}

export function loadMapsScript(apiKey: string, onLoad: () => void) {
  if (window.google?.maps) { onLoad(); return }
  if (document.querySelector('script[data-lca-maps]')) {
    const prev = window.initLCAMap
    window.initLCAMap = () => { prev?.(); onLoad() }
    return
  }
  window.initLCAMap = onLoad
  const script = document.createElement('script')
  script.src =
    `https://maps.googleapis.com/maps/api/js?key=${apiKey}&callback=initLCAMap&loading=async`
  script.async = true
  script.defer = true
  script.dataset.lcaMaps = '1'
  document.head.appendChild(script)
}
