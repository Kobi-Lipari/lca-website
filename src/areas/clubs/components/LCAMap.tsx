// src/areas/clubs/components/LCAMap.tsx
/// <reference types="google.maps" />
// TypeScript 6 dropped the automatic inclusion of every @types package, so
// this reference is what makes @types/google.maps load at all; without it
// the dependency sits in package.json doing nothing and every handle below
// falls back to `any`.
//
// Two uses:
//   mode="all"    the Clubs page. The page owns which club is selected and
//                 hovered; the map follows it (pans, zooms, opens the club's
//                 card) and reports marker clicks back with onSelect.
//   mode="single" one club's page: a small fixed map with directions.
//                 The new club page (WS09 step 21) also passes the club's
//                 places, up to two, each drawn as a plain pin with no
//                 number, and asks for no directions link on the map, since
//                 each place's row carries its own; and, where the site has
//                 no maps key, for nothing in the map's place. Today's club
//                 page passes none of these and draws as it always has.
//
//   mode="directory" the Clubs directory (WS09 step 33), and only it: its
//                 pins as buttons in the list's order, drawn by
//                 DirectoryMap.tsx, a chunk of its own that today's pages
//                 never fetch. Today's two uses above draw as they always have.
//
// The map's style, the whole-state view, finding a club's spot, the
// directions link and the script loader are in src/areas/clubs/clubMap.ts,
// shared with ClubLocationPicker.
import { townState } from '@domain/clubs/pageMeta'
import { Suspense, lazy, useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  LOUISIANA_CENTER,
  clubLocation,
  directionsUrl,
  findPinByName,
  fitLouisiana,
  loadMapsScript,
  mapStyles,
  type MapPoint,
  type PlacePoint,
} from '@/areas/clubs/clubMap'
import type { DirectoryMapProps } from '@/areas/clubs/directoryPins'
import { useColorScheme } from '@/hooks/useColorScheme'
import { LCA } from '@/lib/brand'
import { escapeHtml } from '@domain/format/html'

/** The directory's map, fetched only when the directory draws it. */
const DirectoryMap = lazy(() => import('@/areas/clubs/components/DirectoryMap'))

// Map styling takes the palette as raw hex; Google Maps has no idea what
// a Tailwind class is.
/** Gold is 2.28:1 on the white info window, so map links use a darker one.
 *  4.86:1, since the info window is Google's markup, outside the Tailwind theme. */
const GOLD_ON_LIGHT = '#8a6d1f'
const NAVY = LCA.navy
const GOLD = LCA.gold

/** How close to come in when a club is picked: town level, not street level. */
const FOCUS_ZOOM = 11

/** Brand pin: a teardrop with a dot in the club's color. */
function markerSvg(pinColor: string, dotColor: string, size: number): string {
  const h = Math.round(size * 1.33)
  return (
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${h}" viewBox="0 0 24 32">` +
      `<path d="M12 1C7.3 1 3.5 4.8 3.5 9.5c0 6.6 8.5 21.5 8.5 21.5s8.5-14.9 8.5-21.5C20.5 4.8 16.7 1 12 1z" fill="${pinColor}" stroke="#ffffff" stroke-width="1.5"/>` +
      `<circle cx="12" cy="9.5" r="3.6" fill="${dotColor}" stroke="#ffffff" stroke-width="0.8"/>` +
      '</svg>'
    )
  )
}

/** A blue "you are here" dot. */
const USER_DOT =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22">' +
    '<circle cx="11" cy="11" r="10" fill="#2563eb" fill-opacity="0.18"/>' +
    '<circle cx="11" cy="11" r="5.5" fill="#2563eb" stroke="#ffffff" stroke-width="2"/>' +
    '</svg>',
  )

const safeColor = (c: string | null | undefined, fallback: string) =>
  c && /^#[0-9a-f]{6}$/i.test(c) ? c : fallback

/** What the Clubs page tells the map about each club it's showing. */
export interface MapClub {
  id: string
  name: string
  city?: string | null
  color?: string | null
  meeting_schedule?: string | null
  latitude?: number | null
  longitude?: number | null
}

interface AllClubsProps {
  mode: 'all'
  height?: number | string
  clubs: MapClub[]
  selectedId?: string | null
  hoveredId?: string | null
  onSelect?: (id: string | null) => void
  /** The visitor's position, once they've asked for clubs near them. */
  userLocation?: { lat: number; lng: number } | null
  /**
   * 'state' frames all of Louisiana (the unfiltered view); 'clubs' fits the
   * shown clubs, so a region filter zooms in on that region.
   */
  frame?: 'state' | 'clubs'
}

interface SingleClubProps {
  mode: 'single'
  clubName: string
  /** The club's saved map location; falls back to the original club list. */
  location?: { lat: number; lng: number } | null
  height?: number
  /**
   * The club's places with a point, at most two, each drawn as a plain pin
   * named by its place; with any here, `location` and the original club
   * list are not read. Only the new club page passes them.
   */
  places?: ReadonlyArray<PlacePoint>
  /** False draws no directions link on the map. Only the new club page passes it. */
  directions?: boolean
  /** With no maps key, draw nothing in the map's place rather than the setup hint. Only the new club page passes it. */
  quietWithoutKey?: boolean
}

type Props = AllClubsProps | SingleClubProps | DirectoryMapProps

type PinState = 'normal' | 'hover' | 'selected'

function pinIcon(club: MapClub, state: PinState): google.maps.Icon {
  const g = google.maps
  const size = state === 'selected' ? 44 : state === 'hover' ? 38 : 32
  const h = Math.round(size * 1.33)
  const dot = safeColor(club.color, GOLD)
  return {
    url: state === 'selected' ? markerSvg(GOLD, NAVY, size) : markerSvg(NAVY, dot, size),
    scaledSize: new g.Size(size, h),
    anchor: new g.Point(size / 2, h),
  }
}

function infoContent(club: MapClub, pin: MapPoint): string {
  const meta = [club.city ? `${escapeHtml(club.city)}, ${townState(club.city).code}` : '', club.meeting_schedule ? escapeHtml(club.meeting_schedule) : '']
    .filter(Boolean)
    .join(' · ')
  return (
    `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:250px;padding:2px 2px 0">` +
    `<p style="font-weight:700;font-size:14px;color:${NAVY};margin:0 0 4px">${escapeHtml(club.name)}</p>` +
    (meta ? `<p style="font-size:12px;color:#555;margin:0 0 6px;line-height:1.45">${meta}</p>` : '') +
    (pin.description ? `<p style="font-size:12px;color:#555;margin:0;line-height:1.5">${escapeHtml(pin.description)}</p>` : '') +
    `<div style="display:flex;gap:14px;margin-top:10px">` +
    `<a href="/clubs/${encodeURIComponent(club.id)}" style="font-size:12px;font-weight:600;color:${NAVY};text-decoration:underline;">View club page →</a>` +
    `<a href="${directionsUrl(pin)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:600;color:${GOLD_ON_LIGHT};text-decoration:underline;">Directions ↗</a>` +
    `</div></div>`
  )
}

export function LCAMap(props: Props) {
  if (props.mode === 'directory') {
    return (
      <Suspense fallback={<div style={{ height: props.height ?? 480 }} />}>
        <DirectoryMap {...props} />
      </Suspense>
    )
  }
  return <ClubsMap {...props} />
}

/** Today's two uses, as they always were. */
function ClubsMap(props: AllClubsProps | SingleClubProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapObj = useRef<google.maps.Map | null>(null)
  const infoRef = useRef<google.maps.InfoWindow | null>(null)
  /** Club id → its marker, for the clubs currently shown. */
  const markersRef = useRef(new Map<string, { marker: google.maps.Marker; club: MapClub; pin: MapPoint }>())
  const singleMarkerRef = useRef<google.maps.Marker | null>(null)
  const userMarkerRef = useRef<google.maps.Marker | null>(null)
  const [loaded, setLoaded] = useState(false)
  // The map is drawn in the provider's dark style while the site is dark, and drawn again when Appearance changes.
  const { dark } = useColorScheme()

  const isAll = props.mode === 'all'
  const height = props.height ?? (isAll ? 480 : 240)
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
  // The places the new club page passes, when it passes any.
  const places = props.mode === 'single' && props.places && props.places.length > 0 ? props.places : null
  const singlePin: MapPoint | undefined = props.mode === 'single'
    ? (places ? places[0] : (props.location ?? findPinByName(props.clubName)))
    : undefined
  const frame = isAll ? (props.frame ?? 'clubs') : 'clubs'
  const clubs = isAll ? props.clubs : []
  const selectedId = isAll ? (props.selectedId ?? null) : null
  const hoveredId = isAll ? (props.hoveredId ?? null) : null
  const userLocation = isAll ? (props.userLocation ?? null) : null

  // The latest onSelect without making every effect depend on it. The
  // marker listeners read it when clicked; it is updated after each render,
  // not during one.
  const onSelectRef = useRef<((id: string | null) => void) | undefined>(undefined)
  const onSelect = isAll ? props.onSelect : undefined
  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  // Stable key: markers only rebuild when the set of clubs changes, not when
  // the parent re-renders with a new array identity.
  const clubsKey = clubs.map((c) => `${c.id}:${c.color ?? ''}:${c.latitude ?? ''}:${c.longitude ?? ''}`).join(',')

  // One club's page: its map sits well down the page, so Google's script is asked for only once the map is near the
  // window. A browser with no way to tell asks at once, as the Clubs page does.
  const [near, setNear] = useState(() => isAll || typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const el = mapRef.current
    if (near || !el) return
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setNear(true)
    }, { rootMargin: '300px 0px' })
    watch.observe(el)
    return () => watch.disconnect()
  }, [near, singlePin?.lat, singlePin?.lng])

  useEffect(() => {
    if (!apiKey || !near) return
    loadMapsScript(apiKey, () => setLoaded(true))
  }, [apiKey, near])

  // Create the map ONCE per mount. The effect runs when the script has
  // loaded, as it always has; what it draws it reads through an effect
  // event, which sees the props of the render that loaded it.
  const makeMap = useEffectEvent(() => {
    if (!mapRef.current || mapObj.current) return
    const g = google.maps
    mapObj.current = new g.Map(mapRef.current, {
      center: !isAll && singlePin ? { lat: singlePin.lat, lng: singlePin.lng } : LOUISIANA_CENTER,
      zoom: isAll ? 7 : 14,
      styles: mapStyles(dark),
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: isAll,
      zoomControl: true,
      clickableIcons: false,
      // Whole zoom steps leave a lot of empty map around the state; this
      // lets fitBounds land in between.
      isFractionalZoomEnabled: true,
      gestureHandling: isAll ? 'cooperative' : 'none',
    })
    if (isAll) {
      const info = new g.InfoWindow({ maxWidth: 270 })
      info.addListener('closeclick', () => onSelectRef.current?.(null))
      infoRef.current = info
    } else if (places) {
      // The new club page's places: one plain pin each, named by its place, and both in view.
      const bounds = new g.LatLngBounds()
      for (const place of places) {
        new g.Marker({
          optimized: false,
          position: { lat: place.lat, lng: place.lng },
          map: mapObj.current,
          title: place.name,
          icon: {
            url: markerSvg(NAVY, GOLD, 30),
            scaledSize: new g.Size(30, 40),
            anchor: new g.Point(15, 40),
          },
        })
        bounds.extend({ lat: place.lat, lng: place.lng })
      }
      if (places.length > 1) mapObj.current.fitBounds(bounds, 48)
    } else if (singlePin) {
      singleMarkerRef.current = new g.Marker({
        optimized: false,
        position: { lat: singlePin.lat, lng: singlePin.lng },
        map: mapObj.current,
        title: props.mode === 'single' ? props.clubName : undefined,
        icon: {
          url: markerSvg(NAVY, GOLD, 30),
          scaledSize: new g.Size(30, 40),
          anchor: new g.Point(15, 40),
        },
      })
    }
  })
  useEffect(() => {
    if (loaded) makeMap()
  }, [loaded])
  // The style the map was last given, so only a change of look styles it again.
  const styled = useRef<boolean | null>(null)
  useEffect(() => {
    const map = mapObj.current
    if (!loaded || !map) return
    if (styled.current !== null && styled.current !== dark) map.setOptions({ styles: mapStyles(dark) })
    styled.current = dark
  }, [dark, loaded])

  // Rebuild markers when the shown clubs change, and frame them all: when
  // the set of clubs or the frame changes, as before, reading the clubs of
  // that render through an effect event.
  const drawMarkers = useEffectEvent(() => {
    if (!isAll || !mapObj.current) return
    const g = google.maps
    const map = mapObj.current

    markersRef.current.forEach(({ marker }) => marker.setMap(null))
    markersRef.current.clear()
    infoRef.current?.close()

    const bounds = new g.LatLngBounds()
    for (const club of clubs) {
      const pin = clubLocation(club)
      if (!pin) continue
      const marker = new g.Marker({
        position: { lat: pin.lat, lng: pin.lng },
        map,
        title: club.name,
        icon: pinIcon(club, 'normal'),
        // Drawn as their own elements rather than baked into the map image.
        // "Optimized" pins are painted with the map, so at an in-between
        // zoom (the whole-state view) they were scaled down with it.
        optimized: false,
      })
      marker.addListener('click', () => onSelectRef.current?.(club.id))
      markersRef.current.set(club.id, { marker, club, pin })
      bounds.extend(marker.getPosition()!)
    }

    // Frame what's shown: the whole state, or a region filter's clubs.
    const count = markersRef.current.size
    if (frame === 'state') {
      fitLouisiana(map)
    } else if (count === 1) {
      map.panTo(bounds.getCenter())
      map.setZoom(FOCUS_ZOOM)
    } else if (count > 1) {
      map.fitBounds(bounds, 48)
    } else {
      map.panTo(LOUISIANA_CENTER)
      map.setZoom(7)
    }
  })
  useEffect(() => {
    if (loaded) drawMarkers()
  }, [loaded, clubsKey, frame])

  // Selection and hover: restyle pins, and bring the selected club into view.
  useEffect(() => {
    if (!isAll || !loaded || !mapObj.current) return
    markersRef.current.forEach(({ marker, club }, id) => {
      const state: PinState = id === selectedId ? 'selected' : id === hoveredId ? 'hover' : 'normal'
      marker.setIcon(pinIcon(club, state))
      marker.setZIndex(state === 'selected' ? 1000 : state === 'hover' ? 900 : undefined)
    })
  }, [loaded, selectedId, hoveredId, clubsKey, isAll])

  // The selected club's card: when the selection or the set of clubs changes, as before.
  const openSelected = useEffectEvent(() => {
    if (!isAll || !mapObj.current) return
    const map = mapObj.current
    const info = infoRef.current
    const entry = selectedId ? markersRef.current.get(selectedId) : undefined
    if (!entry) {
      info?.close()
      return
    }
    map.panTo(entry.marker.getPosition()!)
    if ((map.getZoom() ?? 7) < FOCUS_ZOOM) map.setZoom(FOCUS_ZOOM)
    if (info) {
      info.setContent(infoContent(entry.club, entry.pin))
      info.open({ map, anchor: entry.marker, shouldFocus: false })
    }
  })
  useEffect(() => {
    if (loaded) openSelected()
  }, [loaded, selectedId, clubsKey])

  // "You are here", once the visitor asks for clubs near them. The effect
  // reads the two numbers of the place, which are what it has always run on.
  const userLat = userLocation?.lat
  const userLng = userLocation?.lng
  useEffect(() => {
    if (!isAll || !loaded || !mapObj.current) return
    const g = google.maps
    userMarkerRef.current?.setMap(null)
    userMarkerRef.current = null
    if (userLat === undefined || userLng === undefined) return
    const here = { lat: userLat, lng: userLng }
    userMarkerRef.current = new g.Marker({
      optimized: false,
      position: here,
      map: mapObj.current,
      title: 'You are here',
      icon: { url: USER_DOT, scaledSize: new g.Size(22, 22), anchor: new g.Point(11, 11) },
      zIndex: 1100,
      clickable: false,
    })
    // Frame the visitor and the three closest clubs.
    const nearest = [...markersRef.current.values()]
      .map((e) => ({ e, d: (e.pin.lat - here.lat) ** 2 + (e.pin.lng - here.lng) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
    const bounds = new g.LatLngBounds(here, here)
    nearest.forEach(({ e }) => bounds.extend(e.marker.getPosition()!))
    mapObj.current.fitBounds(bounds, 64)
  }, [loaded, userLat, userLng, isAll])

  /** Back to every shown club, nothing selected. */
  function showAll() {
    onSelectRef.current?.(null)
    const map = mapObj.current
    if (!map) return
    if (frame === 'state') { fitLouisiana(map); return }
    if (markersRef.current.size === 0) return
    const bounds = new google.maps.LatLngBounds()
    markersRef.current.forEach(({ marker }) => bounds.extend(marker.getPosition()!))
    if (markersRef.current.size === 1) {
      map.panTo(bounds.getCenter())
      map.setZoom(FOCUS_ZOOM)
    } else {
      map.fitBounds(bounds, 48)
    }
  }

  if (!apiKey) {
    if (props.mode === 'single' && props.quietWithoutKey) return null
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-dashed bg-muted/30 text-sm text-muted-foreground"
        style={{ height }}
      >
        Add VITE_GOOGLE_MAPS_API_KEY to .env.local to enable the map.
      </div>
    )
  }

  if (props.mode === 'single' && !singlePin) return null

  return (
    <div className="relative overflow-hidden rounded-xl border bg-[#f2efe6]" style={dark ? { height, backgroundColor: 'var(--map-land)' } : { height }}>
      <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
      {props.mode === 'single' && singlePin && props.directions !== false && (
        <a
          href={directionsUrl(singlePin)}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-2.5 right-2.5 z-10 rounded-md bg-brand-navy px-2.5 py-1.5 text-xs font-semibold text-white shadow-md transition-colors hover:bg-brand-navy/90"
        >
          Get directions ↗
        </a>
      )}
      {isAll && loaded && selectedId && (
        <button
          type="button"
          onClick={showAll}
          className="absolute left-2.5 top-2.5 z-10 min-h-11 rounded-md bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-md ring-1 ring-black/5 transition-colors hover:bg-muted"
        >
          ← Show all clubs
        </button>
      )}
      {!loaded && (
        dark ? (
          // The map's own land colour and name colour in dark mode (--map-* in src/index.css), 4.5:1 or better.
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="text-sm" style={{ color: 'var(--map-town-name)' }}>Loading map...</p>
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-veil-on-light/30">
            <p className="text-sm text-muted-on-light">Loading map...</p>
          </div>
        )
      )}
    </div>
  )
}
