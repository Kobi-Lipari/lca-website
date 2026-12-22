// src/areas/clubs/components/DirectoryMap.tsx
/// <reference types="google.maps" />
//
// The Clubs directory's map (WS09 step 33), drawn through LCAMap's mode
// "directory" and fetched only when the directory draws it. Its pins are
// the page's own buttons laid over the map, in the list's order, never the
// provider's markers, so a keyboard reaches each and a screen reader hears
// the club's name and town:
//   - solid where the club states how it meets, hollow where it does not,
//     and no number on any pin;
//   - a count circle where clubs share a point or a town, or where closed
//     marks would touch at the map's zoom (decision 18: joined into one
//     circle at the middle of their clubs' points, which splits again as the
//     map zooms in); pressing it opens it one step (one zoom step on Google's
//     map) and draws each of its pins, with the focus on the first of them in
//     the list's order (on All of Louisiana when none of them is in the
//     frame); zooming out closes an opened circle, a town's or a joined one,
//     whose clubs would join again, and zooming in keeps it open (on the
//     stand-in, a smaller sheet is a zoom out);
//   - a mark with the focus that goes, folded into a circle, split, or
//     opened, hands the focus to the mark that now holds its club, so it
//     never drops to the page;
//   - an opened circle's pins that would touch, and a mark that touches one
//     of them, spread round the middle of their points; every mark inside the
//     frame and never under All of Louisiana, so none covers another and each
//     can be seen (directoryPins.ts, drawMarks);
//   - the pressed pin is selected: larger, with a ring in the light look's
//     gold ink, and aria-pressed; the pin of the card under the pointer or
//     the focus is lifted, a little larger and above the others;
//   - "All of Louisiana" goes back to the whole state, with nothing selected
//     and every circle closed;
//   - once the page knows a place (WS09 step 34), the map moves to it and its
//     nearest clubs, framed together, no closer than PLACE_ZOOM; "All of
//     Louisiana" still goes back to the whole state, and the place's going
//     does too. The frame says which it shows, the whole state or a place, by
//     data-view, so the stand-in, which has no zoom, says it as well.
// With a maps key the pins sit over Google's map. The accessibility test
// build has no key and draws the stand-in instead when a page asks for it
// (directoryPins.ts, mapSource): the same pins over a plain sheet of the
// map's paper, placed across the whole-state view, and no script of the
// provider's is ever asked for.
// With clubsOwnMap on, none of this is drawn at first: the whole state is the
// site's own map (ClubStateMap.tsx), and one of the two maps here is its
// street map, whose All of Louisiana goes back to it.
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent } from 'react'
import {
  LOUISIANA_BOUNDS,
  LOUISIANA_CENTER,
  mapStyles,
  fitLouisiana,
  loadMapsScript,
} from '@/areas/clubs/clubMap'
import {
  PLACE_ZOOM,
  circleHolding,
  drawMarks,
  focusBounds,
  groupName,
  mapSource,
  markId,
  pinName,
  standInPlace,
  stillOpen,
  zoomedOut,
  type DirectoryMapProps,
  type MapPin,
  type MapScale,
  type MarkFrame,
  type PinGroup,
  HIT,
  PIN_DRAWN,
  PIN_GAP,
  PIN_RING,
  PIN_RING_DARK,
} from '@/areas/clubs/directoryPins'
import { LOAD_MAP, MAP_NAME, WHOLE_STATE } from '@/areas/clubs/directoryWords'
import { useColorScheme } from '@/hooks/useColorScheme'
import { FEATURES } from '@/lib/features'
import { LCA } from '@/lib/brand'
import { cn } from '@/lib/utils'

// The pins are drawn over the map in either look, so their colours are fixed values, written into the SVG as raw hex. On the
// light map a pin that states its times is solid navy and one that does not is an outline; on the dark map the two swap
// their inks (a solid white pin and a white outline) so solid still reads as solid, and each reaches 3:1 against the
// dark map's ground. The count circle is white with a navy edge in both.
const NAVY = LCA.navy
const PAPER = '#f2efe6'
/** The stand-in's sheet in the dark look: the dark map's land (--map-land in src/index.css). */
const PAPER_DARK = '#1f2c4a'
const WHITE = '#ffffff'

/** A pin's size in pixels, wide by tall, for each of its states. */
const SIZES = { normal: [26, 34], lifted: [32, 42], selected: [38, 50] } as const

type PinState = keyof typeof SIZES

/** Where a point goes on the layer over the map, in pixels from its top left corner, or null while it cannot be placed. */
type PlaceOf = (lat: number, lng: number) => { x: number; y: number } | null

/** One pin: a teardrop, filled or drawn as an outline, with the ring when selected. */
function PinShape({ listed, state, dark }: { listed: boolean; state: PinState; dark: boolean }) {
  const [w, h] = SIZES[state]
  return (
    <svg aria-hidden="true" width={w} height={h} viewBox="-2 -2 28 36" focusable="false">
      {state === 'selected' && (
        <>
          <circle cx="12" cy="10" r="11.4" fill="none" stroke={WHITE} strokeWidth="4.2" />
          <circle data-ring="true" cx="12" cy="10" r="11.4" fill="none" stroke={dark ? PIN_RING_DARK : PIN_RING} strokeWidth="2.6" />
        </>
      )}
      <path
        d="M12 1C7.3 1 3.5 4.8 3.5 9.5c0 6.6 8.5 21.5 8.5 21.5s8.5-14.9 8.5-21.5C20.5 4.8 16.7 1 12 1z"
        fill={listed ? (dark ? WHITE : NAVY) : dark ? 'none' : WHITE}
        stroke={listed ? (dark ? NAVY : WHITE) : dark ? WHITE : NAVY}
        strokeWidth={listed ? 1.5 : 2.4}
      />
      {listed && <circle cx="12" cy="9.5" r="3.2" fill={dark ? NAVY : WHITE} />}
    </svg>
  )
}

/** The widest window, in pixels, that counts as a phone for the map's wait (Tailwind's sm breakpoint is 640). */
const PHONE_MAX = 639

const MARK_BUTTON = 'pointer-events-auto absolute flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-brand-navy'

/** The pins and circles, as buttons in the list's order. */
function MapMarks({ pins, opened, placeOf, frame, selectedId, liftedId, onPin, onCircle }: {
  /** The pins, in the list's order. */
  pins: MapPin[]
  /** The clubs of each circle the visitor opened. */
  opened: ReadonlySet<string>
  placeOf: PlaceOf
  /** The map's frame, which a spread is kept inside, or null while it has no size. */
  frame: MarkFrame | null
  selectedId: string | null
  liftedId: string | null
  onPin: (pin: MapPin) => void
  onCircle: (group: PinGroup) => void
}) {
  // Closed marks that would touch where the map puts them join into one circle; an opened circle's pins that would touch are
  // spread apart inside the frame, so each can be seen and pressed.
  const { dark } = useColorScheme()
  const { marks, at: drawnAt } = drawMarks(pins, opened, placeOf, selectedId, frame)
  // The card under the pointer or the focus lifts the circle that holds its club, a town's or a joined one.
  const liftedCircle = circleHolding(marks, liftedId)
  // The club whose mark last had the focus (a circle's first club), and that mark's button, kept while the focus stays
  // on it or the button goes with it; a focus the visitor moves elsewhere lets it go.
  const layer = useRef<HTMLDivElement>(null)
  const held = useRef<{ club: string; el: HTMLElement } | null>(null)
  const took = (club: string) => (event: FocusEvent<HTMLElement>) => {
    held.current = { club, el: event.currentTarget }
  }
  const left = (event: FocusEvent<HTMLElement>) => {
    const el = event.currentTarget
    // A button taken away as it is drawn again is gone by now; one the visitor left is still there.
    queueMicrotask(() => {
      if (el.isConnected && held.current?.el === el) held.current = null
    })
  }
  // A mark with the focus folded into a circle, split, or drawn under another key leaves the focus on the page: it goes
  // to the circle that now holds the club, or to the club's own pin.
  useEffect(() => {
    const was = held.current
    if (!was || was.el.isConnected) return
    const active = document.activeElement
    if (active && active !== document.body) {
      held.current = null
      return
    }
    const key = circleHolding(marks, was.club)
    const next = [...(layer.current?.querySelectorAll<HTMLElement>(key ? '[data-circle]' : '[data-pin]') ?? [])]
      .find((el) => el.getAttribute(key ? 'data-circle' : 'data-pin') === (key ?? was.club))
    held.current = null
    next?.focus()
  })
  return (
    <div ref={layer} data-slot="map-pins" className="pointer-events-none absolute inset-0">
      {marks.map((mark) => {
        if (mark.kind === 'group') {
          const at = drawnAt.get(markId(mark))
          if (!at) return null
          const lifted = liftedCircle === mark.group.key
          const size = lifted ? 40 : 34
          const style: CSSProperties = { left: at.x, top: at.y, transform: 'translate(-50%, -50%)', zIndex: lifted ? 900 : 10 }
          return (
            <button
              key={mark.group.key}
              type="button"
              data-circle={mark.group.key}
              data-lifted={lifted ? 'true' : undefined}
              aria-label={groupName(mark.group)}
              onClick={() => onCircle(mark.group)}
              onFocus={took(mark.group.pins[0].id)}
              onBlur={left}
              className={cn(MARK_BUTTON, 'leading-none')}
              style={style}
            >
              <svg aria-hidden="true" width={size} height={size} viewBox="0 0 34 34" focusable="false">
                <circle cx="17" cy="17" r="15.5" fill={WHITE} stroke={NAVY} strokeWidth="2.5" />
                <text x="17" y="17" textAnchor="middle" dominantBaseline="central" fontSize="14" fontWeight="700" fill={NAVY}>{mark.group.pins.length}</text>
              </svg>
            </button>
          )
        }
        const { pin } = mark
        const at = drawnAt.get(markId(mark))
        if (!at) return null
        const state: PinState = pin.id === selectedId ? 'selected' : pin.id === liftedId ? 'lifted' : 'normal'
        const style: CSSProperties = {
          left: at.x,
          top: at.y,
          // The 44 by 44 button is centered on the drawn pin, whose tip is the point: 5 pixels of it lie below the tip.
          transform: `translate(-50%, calc(-100% + ${(HIT - PIN_DRAWN.height) / 2}px))`,
          zIndex: state === 'selected' ? 1000 : state === 'lifted' ? 900 : 10,
        }
        return (
          <button
            key={pin.id}
            type="button"
            data-pin={pin.id}
            data-listed={pin.listed ? 'true' : 'false'}
            data-lifted={state === 'lifted' ? 'true' : undefined}
            aria-label={pinName(pin)}
            aria-pressed={state === 'selected'}
            onClick={() => onPin(pin)}
            onFocus={took(pin.id)}
            onBlur={left}
            className={cn(MARK_BUTTON, 'leading-none')}
            style={style}
          >
            <PinShape listed={pin.listed} state={state} dark={dark} />
          </button>
        )
      })}
    </div>
  )
}

/** The room All of Louisiana takes in the map's top left corner, with PIN_GAP round it, once it is drawn and has a size. */
function clearOf(button: HTMLElement | null): MarkFrame['clear'] {
  if (!button || button.offsetWidth === 0 || button.offsetHeight === 0) return null
  return { right: button.offsetLeft + button.offsetWidth + PIN_GAP, bottom: button.offsetTop + button.offsetHeight + PIN_GAP }
}

const WHOLE_BUTTON = 'pointer-events-auto absolute left-2.5 top-2.5 z-[1100] inline-flex min-h-11 items-center rounded-md bg-surface px-3 text-sm font-semibold text-ink shadow-md ring-1 ring-black/5 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-brand-navy'

/**
 * What the two maps share: the circles opened (by the clubs each held, so a circle stays open while any of them is
 * drawn), what a press does, where the focus goes once a circle opens, and whether the map shows the whole state or the
 * page's place.
 */
function useMarks(props: DirectoryMapProps) {
  // Each circle opened, by the clubs it held, so a zoom out can close one whose clubs would join again.
  const [opened, setOpened] = useState<ReadonlyArray<readonly string[]>>([])
  // The scale the marks were last drawn at, so a zoom out is known from a zoom in.
  const scaleWas = useRef<MapScale | null>(null)
  // The place whose view "All of Louisiana" left, so a new place moves the map again and the same one does not.
  const [left, setLeft] = useState<string | null>(null)
  const focus = props.focus ?? null
  // The map's frame and its All of Louisiana; and the clubs of a circle just opened, in the list's order, whose first
  // drawn pin takes the focus once it is drawn, since the circle's own button is gone.
  const frame = useRef<HTMLDivElement>(null)
  const whole = useRef<HTMLButtonElement>(null)
  const focusTo = useRef<string[] | null>(null)
  useEffect(() => {
    const ids = focusTo.current
    if (ids === null) return
    focusTo.current = null
    const drawn = [...(frame.current?.querySelectorAll<HTMLElement>('[data-pin]') ?? [])]
    const first = ids.map((id) => drawn.find((el) => el.getAttribute('data-pin') === id)).find((el) => el !== undefined)
    ;(first ?? whole.current)?.focus()
  })
  return {
    pins: props.pins,
    opened: new Set(opened.flat()),
    frame,
    whole,
    view: (focus && focus.key !== left ? 'place' : 'state') as 'place' | 'state',
    onPin: (pin: MapPin) => props.onSelect(pin.id === props.selectedId ? null : pin.id),
    open: (group: PinGroup) => {
      focusTo.current = group.pins.map((pin) => pin.id)
      setOpened((now) => [...now, group.pins.map((pin) => pin.id)])
    },
    /** The marks were drawn at this scale: on a zoom out, the circles whose clubs would join again close. */
    zoomedTo: (scale: MapScale, placeOf: PlaceOf, frame: MarkFrame | null) => {
      const was = scaleWas.current
      scaleWas.current = scale
      if (!was || opened.length === 0 || !zoomedOut(was, scale)) return
      const still = stillOpen(props.pins, opened, placeOf, props.selectedId, frame)
      if (still.length < opened.length) setOpened(still)
    },
    closeAll: () => {
      setOpened([])
      setLeft(focus?.key ?? null)
      props.onSelect(null)
      props.onWhole?.()
    },
  }
}

/** The stand-in: the pins over a plain sheet of the map's paper, for the accessibility test build. */
function StandInMap(props: DirectoryMapProps) {
  const { pins, opened, frame: box, whole, view, onPin, open, zoomedTo, closeAll } = useMarks(props)
  const { dark } = useColorScheme()
  // The sheet's size in pixels and the room All of Louisiana takes, measured before it is painted and again when either
  // changes, so a spread is worked out in pixels as on Google's map.
  const [size, setSize] = useState<{ width: number; height: number; clear: MarkFrame['clear'] }>({ width: 0, height: 0, clear: null })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const clear = clearOf(whole.current)
      setSize((now) => (now.width === el.clientWidth && now.height === el.clientHeight && now.clear?.right === clear?.right && now.clear?.bottom === clear?.bottom
        ? now
        : { width: el.clientWidth, height: el.clientHeight, clear }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    if (whole.current) watch.observe(whole.current)
    return () => watch.disconnect()
  }, [box, whole])
  const placeOf: PlaceOf = (lat, lng) => {
    // The points are laid inside the sheet, below the band that holds All of Louisiana, so no pin sits under it.
    const { x, y } = standInPlace(lat, lng)
    return { x: 16 + (x / 100) * (size.width - 32), y: 64 + (y / 100) * (size.height - 76) }
  }
  const markFrame = size.width > 0 && size.height > 0 ? size : null
  // The stand-in has no zoom: the sheet's own size is its scale, so a smaller sheet is a zoom out.
  useEffect(() => {
    if (markFrame) zoomedTo({ x: markFrame.width - 32, y: markFrame.height - 76 }, placeOf, markFrame)
  })
  return (
    <div ref={box} role="group" aria-label={MAP_NAME} data-map="stand-in" data-view={view} className="relative isolate overflow-hidden rounded-xl border" style={{ height: props.height ?? 480 }}>
      <svg aria-hidden="true" className="absolute inset-0 size-full" preserveAspectRatio="none" viewBox="0 0 100 100" focusable="false">
        <rect data-map-paper="true" width="100" height="100" fill={dark ? PAPER_DARK : PAPER} />
      </svg>
      <MapMarks pins={pins} opened={opened} placeOf={placeOf} frame={markFrame} selectedId={props.selectedId} liftedId={props.liftedId} onPin={onPin} onCircle={open} />
      <button ref={whole} type="button" onClick={closeAll} className={WHOLE_BUTTON}>{WHOLE_STATE}</button>
    </div>
  )
}

/** Google's map, with the pins laid over it where the map puts their points. */
function GoogleMap(props: DirectoryMapProps) {
  const { pins, opened, frame, whole, view, onPin, open, zoomedTo, closeAll } = useMarks(props)
  // The provider's dark style while the site is dark; the map is styled again when Appearance changes while it is open.
  const { dark } = useColorScheme()
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string
  const mapRef = useRef<HTMLDivElement>(null)
  const mapObj = useRef<google.maps.Map | null>(null)
  const layer = useRef<google.maps.OverlayView | null>(null)
  const [loaded, setLoaded] = useState(false)
  // Google's script is asked for only once the map is near the window, the visitor presses the placeholder's button, or
  // the page picks a club or a place; until then the frame holds its final size, so nothing moves when the map arrives.
  const [armed, setArmed] = useState(false)
  // Each move of the map draws the pins again where it now puts them.
  const [, setMoves] = useState(0)
  // What the map was last framed on: the whole state, or a place by its key; and the place as the page now gives it.
  const framed = useRef<string>('state')
  const focus = useRef(props.focus ?? null)
  focus.current = props.focus ?? null

  const chosen = props.selectedId !== null || props.focus != null
  useEffect(() => {
    if (chosen) setArmed(true)
  }, [chosen])

  // Near the window: when the page has finished loading and the browser is idle, so the list paints first.
  useEffect(() => {
    const el = frame.current
    if (armed || !el) return
    // On a phone the map is in the first screen: it waits for a tap (or a chosen club or place), so the list comes first.
    if (typeof window.matchMedia === 'function' && window.matchMedia(`(max-width: ${PHONE_MAX}px)`).matches) return
    if (typeof IntersectionObserver === 'undefined') {
      setArmed(true)
      return
    }
    let idle: number | undefined
    let stopped = false
    const arm = () => {
      if (stopped) return
      if (window.requestIdleCallback) idle = window.requestIdleCallback(() => setArmed(true), { timeout: 1500 })
      else setArmed(true)
    }
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      watch.disconnect()
      if (document.readyState === 'complete') arm()
      else window.addEventListener('load', arm, { once: true })
    }, { rootMargin: '300px 0px' })
    watch.observe(el)
    return () => {
      stopped = true
      watch.disconnect()
      window.removeEventListener('load', arm)
      if (idle !== undefined) window.cancelIdleCallback?.(idle)
    }
  }, [armed, frame])

  useEffect(() => {
    if (armed) loadMapsScript(apiKey, () => setLoaded(true))
  }, [apiKey, armed])

  useEffect(() => {
    if (!loaded || !mapRef.current || mapObj.current) return
    const g = google.maps
    const map = new g.Map(mapRef.current, {
      center: LOUISIANA_CENTER,
      zoom: 7,
      styles: mapStyles(dark),
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      zoomControl: true,
      clickableIcons: false,
      isFractionalZoomEnabled: true,
      gestureHandling: 'cooperative',
    })
    mapObj.current = map
    const moved = () => setMoves((n) => n + 1)
    class PinLayer extends g.OverlayView {
      onAdd() {}
      draw() { moved() }
      onRemove() {}
    }
    const overlay = new PinLayer()
    overlay.setMap(map)
    layer.current = overlay
    map.addListener('bounds_changed', moved)
    fitLouisiana(map)
    framed.current = 'state'
    // The map is made once; a later change of look is the next effect's, which styles it again.
  }, [loaded, dark])

  // The style the map was last given, so only a change of look styles it again.
  const styled = useRef<boolean | null>(null)
  useEffect(() => {
    const map = mapObj.current
    if (!loaded || !map) return
    if (styled.current !== null && styled.current !== dark) map.setOptions({ styles: mapStyles(dark) })
    styled.current = dark
  }, [dark, loaded])

  // A place the page takes moves the map to it and its nearest clubs; its going, or All of Louisiana, back to the whole state.
  const target = view === 'place' && props.focus ? props.focus.key : 'state'
  useEffect(() => {
    const map = mapObj.current
    if (!loaded || !map || target === framed.current) return
    framed.current = target
    const place = focus.current
    if (target === 'state' || !place || place.points.length === 0) {
      fitLouisiana(map)
      return
    }
    const listener = google.maps.event.addListenerOnce(map, 'idle', () => {
      if ((map.getZoom() ?? 0) > PLACE_ZOOM) map.setZoom(PLACE_ZOOM)
    })
    // As in fitLouisiana: when the view is already there no 'idle' comes, so
    // the listener goes after two seconds rather than wait to undo the
    // visitor's own next zoom.
    window.setTimeout(() => listener.remove(), 2000)
    map.fitBounds(focusBounds(place.points), 48)
  }, [loaded, target])

  // A point the map puts outside its frame (after a circle zooms in, say) has
  // no mark drawn, so the focus never lands on a pin nobody can see.
  const placeOf: PlaceOf = (lat, lng) => {
    const projection = layer.current?.getProjection()
    const frame = mapRef.current
    if (!projection || !frame) return null
    const at = projection.fromLatLngToContainerPixel(new google.maps.LatLng(lat, lng))
    if (!at) return null
    if (at.x < 0 || at.y < 0 || at.x > frame.clientWidth || at.y > frame.clientHeight) return null
    return { x: at.x, y: at.y }
  }

  // The frame the marks are kept inside: the map's own size, and the room of All of Louisiana.
  const markFrame = (): MarkFrame | null => {
    const el = mapRef.current
    return el && el.clientWidth > 0 && el.clientHeight > 0 ? { width: el.clientWidth, height: el.clientHeight, clear: clearOf(whole.current) } : null
  }

  // The map's scale is the pixels it gives the whole state, read from its projection after each move, so a zoom out
  // closes the circles whose clubs would join again.
  useEffect(() => {
    const projection = layer.current?.getProjection()
    if (!loaded || !projection) return
    const { south, west, north, east } = LOUISIANA_BOUNDS
    const corner = (lat: number, lng: number) => projection.fromLatLngToContainerPixel(new google.maps.LatLng(lat, lng))
    const [top, bottom] = [corner(north, west), corner(south, east)]
    if (!top || !bottom) return
    zoomedTo({ x: Math.abs(bottom.x - top.x), y: Math.abs(bottom.y - top.y) }, placeOf, markFrame())
  })

  function openCircle(group: PinGroup) {
    open(group)
    const map = mapObj.current
    if (!map) return
    map.panTo({ lat: group.lat, lng: group.lng })
    map.setZoom((map.getZoom() ?? 7) + 1)
  }

  function wholeState() {
    closeAll()
    framed.current = 'state'
    if (mapObj.current) fitLouisiana(mapObj.current)
  }

  return (
    <div ref={frame} role="group" aria-label={MAP_NAME} data-map="maps" data-view={view} className="relative isolate overflow-clip rounded-xl border bg-muted" style={{ height: props.height ?? 480 }}>
      <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
      {loaded && (
        <>
          <MapMarks pins={pins} opened={opened} placeOf={placeOf} frame={markFrame()} selectedId={props.selectedId} liftedId={props.liftedId} onPin={onPin} onCircle={openCircle} />
          <button ref={whole} type="button" onClick={wholeState} className={WHOLE_BUTTON}>{WHOLE_STATE}</button>
        </>
      )}
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center">
          {armed ? (
            <p className="text-sm text-muted-foreground">Loading map...</p>
          ) : (
            <button type="button" data-map-load="true" onClick={() => setArmed(true)} className="inline-flex min-h-11 items-center rounded-md bg-surface px-4 text-sm font-semibold text-ink shadow-md ring-1 ring-black/5 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-brand-navy">
              {LOAD_MAP}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** The site's own map of the state, a file of its own that only clubsOwnMap fetches. */
const ClubStateMap = lazy(() => import('@/areas/clubs/components/ClubStateMap'))

/** The directory's map: Google's with a maps key, the stand-in when the test build asks for it, and nothing otherwise. */
export default function DirectoryMap(props: DirectoryMapProps) {
  const source = mapSource()
  if (FEATURES.clubsOwnMap) {
    // The state is the site's own drawing, key or no key; the street map behind it is whichever of the two below this build has.
    return (
      <Suspense fallback={<div style={{ height: props.height ?? 480 }} />}>
        <ClubStateMap {...props} street={source === 'maps' ? GoogleMap : source === 'stand-in' ? StandInMap : null} />
      </Suspense>
    )
  }
  if (source === 'maps') return <GoogleMap {...props} />
  if (source === 'stand-in') return <StandInMap {...props} />
  return null
}
