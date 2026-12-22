// src/areas/clubs/components/ClubStateMap.tsx
//
// The Clubs directory's map of the state with clubsOwnMap on: the drawing of
// Louisiana the Tournaments map is drawn on (src/components/map/MapSurface.tsx,
// with no tiles, no map service and no key), with one numbered pin for each
// town that has a club, so the two pages' maps look and move alike.
//   - A pin is a button named for its town and how many clubs it has. Pressing
//     it zooms in on the town and lists its clubs in a card over the map, each
//     a button that does what a club's pin does on the street map: it selects
//     the club, and the page brings its card into view. Pins too close to tell
//     apart are joined into one with their count, and pressing that zooms in
//     until they come apart. Escape or Close gives the focus back to the pin.
//   - The street map is not drawn until it is asked for. Once a town is in
//     view, a Street map button opens it framed on that town's clubs, and its
//     own All of Louisiana comes back here. The page passes the map to draw
//     (DirectoryMap.tsx); with none, for want of a key, there is no button.
//   - A place the page knows (a ZIP code, or Near me) frames that place and its
//     nearest clubs. All of Louisiana frames the state again.
// The pointer, touch, wheel and key moves are the Tournaments map's
// (src/components/map/useMapSurface.ts), and so are the pins' sizes.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentType } from 'react'

import { clubMarkName, townPins, type ClubTownMark } from '@/areas/clubs/clubTowns'
import type { DirectoryMapProps, MapFocus } from '@/areas/clubs/directoryPins'
import { MAP_NAME, STREET_MAP, WHOLE_STATE } from '@/areas/clubs/directoryWords'
import { DayLabels } from '@/areas/clubs/components/ClubRowParts'
import { MapPopover } from '@/components/map/MapPopover'
import { MapSurface } from '@/components/map/MapSurface'
import { STATE_FRAMES } from '@/components/map/gulfMapData'
import { project } from '@/components/map/gulfProjection'
import {
  PIN_SIZE, SPACING, STACK_SIZE, TARGET, boxOf, clampView, clusterPins, fitBox, placeMapNames, plural, townZoom, zoomToStack, zoomToTown, type Box, type MapView,
} from '@/components/map/mapPlaces'
import { lessMotion, useMapSurface } from '@/components/map/useMapSurface'
import { cn } from '@/lib/utils'

const BUTTON = 'inline-flex min-h-11 items-center rounded-md border border-hairline bg-surface px-3 text-sm font-semibold text-ink shadow-md outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus'

const HINT = 'Drag or use the arrow keys to move the map, and the zoom buttons or plus and minus to zoom. Each pin is a button for a town: pressing it zooms in and lists the town\'s clubs, and pressing a pin for several nearby towns zooms in until each has its own pin. The same clubs are in the list on this page.'

const sameView = (a: MapView, b: MapView) => Math.abs(a.k - b.k) < 1e-6 && Math.abs(a.tx - b.tx) < 0.5 && Math.abs(a.ty - b.ty) < 0.5

/** The box round a place and its nearest clubs, in map units. */
function boxAround(focus: MapFocus): Box {
  return boxOf(focus.points.map((p) => {
    const [x, y] = project(p.lng, p.lat)
    return { x, y }
  })) ?? STATE_FRAMES.LA
}

/** The look of a pin: its number, on white with a dark ring for one club and on navy for more, as on the Tournaments map; gold when it holds the chosen club. */
function TownFace({ count, stack, chosen, lifted }: { count: number; stack: boolean; chosen: boolean; lifted: boolean }) {
  const size = stack ? STACK_SIZE : PIN_SIZE
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex items-center justify-center rounded-full border-2 text-[12px] font-bold tabular-nums leading-none shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform duration-150 motion-reduce:transition-none',
        chosen ? 'border-brand-navy bg-lca-gold text-brand-navy' : count > 1 ? 'border-lca-gold bg-brand-navy text-white' : 'border-ink bg-card text-ink',
        stack && 'outline-2 outline-offset-2 outline-ink/45',
        (chosen || lifted) && 'scale-115',
      )}
      style={{ width: size, height: size }}
    >
      {count}
    </span>
  )
}

export interface ClubStateMapProps extends DirectoryMapProps {
  /** The street map, drawn in this map's place once it is asked for, or null where the site has none. */
  street: ComponentType<DirectoryMapProps> | null
}

export default function ClubStateMap({ street: Street, ...props }: ClubStateMapProps) {
  // What the street map was opened on, or null while the state is drawn.
  const [opened, setOpened] = useState<MapFocus | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  const cameBack = useRef(false)
  // A new place, or a place cleared, is framed on the state's map.
  const place = props.focus?.key ?? null
  const [placeBefore, setPlaceBefore] = useState(place)
  if (placeBefore !== place) {
    setPlaceBefore(place)
    setOpened(null)
  }
  // The page's key follows the map that is drawn.
  const { onStreets } = props
  const streets = Street !== null && opened !== null
  useEffect(() => {
    if (!streets) return
    onStreets?.(true)
    return () => onStreets?.(false)
  }, [streets, onStreets])
  // Back from the street map, the focus goes to the state's map, since the button pressed is gone.
  useEffect(() => {
    if (opened || !cameBack.current) return
    cameBack.current = false
    frame.current?.querySelector<HTMLElement>('[aria-roledescription="map"]')?.focus({ preventScroll: true })
  }, [opened])

  if (Street && opened) {
    return (
      <Street
        {...props}
        focus={opened}
        onWhole={() => {
          cameBack.current = true
          setOpened(null)
        }}
      />
    )
  }
  return (
    <div ref={frame} data-map="own" data-view={place === null ? 'state' : 'place'} className="relative isolate overflow-hidden rounded-xl border border-hairline" style={{ height: props.height ?? 480 }}>
      <StateMap {...props} onStreet={Street ? setOpened : null} />
    </div>
  )
}

function StateMap({ pins: clubs, selectedId, liftedId, onSelect, focus = null, onStreet }: DirectoryMapProps & { onStreet: ((on: MapFocus) => void) | null }) {
  const surface = useMapSurface()
  const { size, width, height, view, viewRef, moveTo, at } = surface
  const ids = useId()
  const towns = useMemo(() => townPins(clubs), [clubs])
  const marks = useMemo(() => clusterPins(towns, view, SPACING), [towns, view])
  const names = useMemo(() => placeMapNames(marks, towns, view, width, height), [marks, towns, view, width, height])

  // The open card, by its town, so it stays with the town as pins join and come apart.
  const [openTown, setOpenTown] = useState<string | null>(null)
  const [lateReveal, setLateReveal] = useState(false)
  const [zoomNote, setZoomNote] = useState('')
  const pinRefs = useRef(new Map<string, HTMLButtonElement>())
  const popover = useRef<HTMLDivElement>(null)
  // After a stack comes apart, the town whose pin takes the focus.
  const focusTown = useRef<string | null>(null)

  const placeKey = focus?.key ?? null
  const latest = useRef(focus)
  useEffect(() => {
    latest.current = focus
  })
  // The state, or the page's place, is framed when the map is first measured, when its size changes and when the place does.
  const framed = useRef<string | null>(null)
  useEffect(() => {
    if (!size) return
    const key = `${placeKey ?? 'state'}|${size.width}x${size.height}`
    if (framed.current === key) return
    const first = framed.current === null
    framed.current = key
    setOpenTown(null)
    moveTo(fitBox(latest.current ? boxAround(latest.current) : STATE_FRAMES.LA, size.width, size.height), first)
  }, [placeKey, size, moveTo])

  const openMark = openTown ? marks.find((m) => m.pins.some((p) => p.key === openTown)) ?? null : null
  const openKey = openMark?.key ?? null

  const close = useCallback((refocus: boolean) => {
    const key = openKey
    setOpenTown(null)
    if (refocus && key) window.setTimeout(() => pinRefs.current.get(key)?.focus({ preventScroll: true }), 0)
  }, [openKey])

  // The card takes the focus as it opens, on its first club.
  useEffect(() => {
    if (openTown) popover.current?.querySelector<HTMLButtonElement>('ul button')?.focus({ preventScroll: true })
  }, [openTown])

  // A press outside the card and its pin closes it.
  useEffect(() => {
    if (!openKey) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (popover.current?.contains(target) || pinRefs.current.get(openKey)?.contains(target)) return
      setOpenTown(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [openKey])

  useEffect(() => {
    const town = focusTown.current
    if (!town) return
    focusTown.current = null
    const mark = marks.find((m) => m.pins.some((p) => p.key === town))
    if (mark) pinRefs.current.get(mark.key)?.focus({ preventScroll: true })
  }, [marks])

  function press(m: ClubTownMark) {
    if (m.key === openKey) {
      setOpenTown(null)
      return
    }
    const v = viewRef.current
    if (m.pins.length > 1) {
      const { view: target, splits } = zoomToStack(m, towns, v, width, height, SPACING)
      if (splits) {
        setOpenTown(null)
        focusTown.current = m.anchor.key
        setZoomNote(`Zoomed in on ${m.anchor.town.name} and ${plural(m.pins.length - 1, 'nearby town', 'nearby towns')}`)
        moveTo(target)
        return
      }
      const moves = !sameView(target, v)
      if (moves) moveTo(target)
      setLateReveal(moves && !lessMotion())
      setOpenTown(m.anchor.key)
      return
    }
    const target = zoomToTown(v, m.anchor.town, width, height)
    const moves = !sameView(target, v)
    if (moves) moveTo(target)
    setLateReveal(moves && !lessMotion())
    setOpenTown(m.anchor.key)
  }

  /** A pin brought into the frame when a keyboard reaches it off the edge. */
  function show(m: ClubTownMark) {
    if (m.sx >= 24 && m.sy >= 24 && m.sx <= width - 24 && m.sy <= height - 24) return
    const v = viewRef.current
    moveTo(clampView({ k: v.k, tx: width / 2 - v.k * m.anchor.town.x, ty: height / 2 - v.k * m.anchor.town.y }, width, height))
  }

  function wholeState() {
    setOpenTown(null)
    onSelect(null)
    moveTo(fitBox(STATE_FRAMES.LA, width, height))
  }

  /** Opens the street map on these pins' clubs. */
  function openStreet(on: readonly ClubTownMark[]) {
    const points = on.flatMap((m) => m.pins.flatMap((p) => p.events.map(({ lat, lng }) => ({ lat, lng }))))
    if (points.length > 0) onStreet?.({ key: `streets:${on.map((m) => m.key).join('|')}`, points })
  }

  const stateK = fitBox(STATE_FRAMES.LA, width, height).k
  const zoomedIn = view.k > stateK * 1.02
  const inView = marks.filter((m) => m.sx >= 0 && m.sy >= 0 && m.sx <= width && m.sy <= height)
  // The street map is offered at a town's own zoom; the open card has the button itself.
  const offerStreet = onStreet !== null && openMark === null && inView.length > 0 && view.k >= townZoom(width, height) * 0.98

  return (
    <MapSurface surface={surface} label={MAP_NAME} hintId={`${ids}-hint`} hintText={HINT} zoomNote={zoomNote} names={names} onFit={wholeState} heightClass="h-full">
      {marks.map((m) => {
        const open = m.key === openKey
        const holds = (id: string | null) => id !== null && m.pins.some((p) => p.events.some((club) => club.id === id))
        const chosen = holds(selectedId)
        const lifted = holds(liftedId)
        const title = m.pins.length === 1 ? m.anchor.town.name : `${m.anchor.town.name} and nearby`
        return (
          <div key={m.key} className="contents">
            <button
              ref={(el) => { if (el) pinRefs.current.set(m.key, el); else pinRefs.current.delete(m.key) }}
              type="button"
              aria-label={clubMarkName(m)}
              aria-expanded={open}
              aria-haspopup="dialog"
              data-town={m.anchor.town.name}
              data-lifted={lifted ? 'true' : undefined}
              onClick={() => press(m)}
              onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(false) } }}
              onFocus={() => show(m)}
              className={cn('absolute flex items-center justify-center rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-ink', open || chosen || lifted ? 'z-20' : 'z-10')}
              style={{ left: 0, top: 0, width: TARGET, height: TARGET, ...at(m.sx - TARGET / 2, m.sy - TARGET / 2) }}
            >
              <TownFace count={m.count} stack={m.pins.length > 1} chosen={chosen} lifted={open || lifted} />
            </button>
            {open && (
              <MapPopover sx={m.sx} sy={m.sy} width={width} height={height} label={`Clubs in ${title}`} lateReveal={lateReveal} popoverRef={popover} onEscape={() => close(true)}>
                <div className="flex items-start justify-between gap-2 border-b border-border py-1.5 pl-3.5 pr-1">
                  <div className="min-w-0 py-1.5">
                    <h3 className="truncate text-sm font-semibold text-ink">{title}</h3>
                    <p className="text-xs text-muted-foreground">{plural(m.count, 'club', 'clubs')}</p>
                  </div>
                  <button type="button" onClick={() => close(true)} aria-label="Close" className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground">
                    <span aria-hidden="true" className="text-lg leading-none">×</span>
                  </button>
                </div>
                <ul className="min-h-0 overflow-y-auto overscroll-contain p-1.5">
                  {m.pins.flatMap((p) => p.events).map((club) => (
                    <li key={club.id}>
                      <button
                        type="button"
                        aria-current={club.id === selectedId ? 'true' : undefined}
                        onClick={() => {
                          setOpenTown(null)
                          onSelect(club.id)
                        }}
                        className="flex min-h-11 w-full flex-col items-start gap-1 rounded-md px-2 py-2 text-left hover:bg-muted/60"
                      >
                        <span className="text-sm font-semibold leading-snug text-ink">{club.name}</span>{' '}
                        <DayLabels statement={club.statement ?? null} />
                      </button>
                    </li>
                  ))}
                </ul>
                {onStreet && (
                  <div className="border-t border-border p-1.5">
                    <button type="button" onClick={() => openStreet([m])} className="flex min-h-11 w-full items-center rounded-md px-2 text-sm font-semibold text-ink underline underline-offset-2 hover:bg-muted/60">{STREET_MAP}</button>
                  </div>
                )}
              </MapPopover>
            )}
          </div>
        )
      })}
      {(zoomedIn || placeKey !== null) && (
        <div className="absolute left-2.5 top-2.5 z-20 flex flex-wrap gap-2 pr-16">
          <button type="button" onClick={wholeState} className={BUTTON}>{WHOLE_STATE}</button>
          {offerStreet && <button type="button" onClick={() => openStreet(inView)} className={BUTTON}>{STREET_MAP}</button>}
        </div>
      )}
    </MapSurface>
  )
}
