// src/areas/clubs/components/ClubSvgMap.tsx
//
// The Clubs page's map (decision 120): the Tournaments map's own base map
// (src/components/map/MapSurface.tsx, from the Census Bureau's boundaries,
// with no tiles, no map service and no key) with a pin for each club over it,
// in place of Google's map. The page owns which club is selected and which is
// under the pointer; the map follows it, as the old map did, and reports a
// pin pressed with onSelect.
//   - A pin is a button named for its club and town, navy with a dot in the
//     club's color, gold when it is the selected club. Pins too close to tell
//     apart at the zoom are joined into one, shown as a stack with its count;
//     pressing a stack zooms to fit just its clubs so they come apart, and one
//     too close to come apart even at the closest zoom opens its joined list.
//   - Pressing a pin selects the club, zooms in on it, and opens a card over
//     the map with its name, town, meeting times, a link to its page and
//     directions. A club picked in the list beside the map does the same.
//     Escape or Close closes the card, deselecting the club, and gives the
//     focus back to the pin.
//   - A club with no point on the map is listed under "Not shown on the map",
//     each a button that selects it, so none is dropped. The list beside the
//     map (ClubsPage.tsx) carries every club's name, town and meeting times.
//   - "You are here" is a dot, with the three closest clubs framed, once the
//     visitor asks for clubs near them.
// The pointer, touch, wheel and key moves are the Tournaments map's
// (src/components/map/useMapSurface.ts).
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPinOff } from 'lucide-react'
import { clubLocation, directionsUrl, type MapPoint } from '@/areas/clubs/clubMap'
import { townState } from '@domain/clubs/pageMeta'
import type { MapClub } from '@/areas/clubs/components/LCAMap'
import { MapPopover } from '@/components/map/MapPopover'
import { MapSurface } from '@/components/map/MapSurface'
import { STATE_FRAMES } from '@/components/map/gulfMapData'
import { project } from '@/components/map/gulfProjection'
import {
  PIN_SIZE, SPACING, STACK_SIZE, TARGET, boxOf, clusterPins, fitBox, placeMapNames, plural, unionBox, zoomToStack, zoomToTown,
  type Box, type PinMark, type Town, type TownPin,
} from '@/components/map/mapPlaces'
import { lessMotion, useMapSurface } from '@/components/map/useMapSurface'
import { LCA } from '@/lib/brand'
import { cn } from '@/lib/utils'

export interface ClubSvgMapProps {
  clubs: MapClub[]
  selectedId?: string | null
  hoveredId?: string | null
  onSelect?: (id: string | null) => void
  /** The visitor's position, once they've asked for clubs near them. */
  userLocation?: { lat: number; lng: number } | null
  /** 'state' frames all of Louisiana (the unfiltered view); 'clubs' fits the shown clubs, so a region filter zooms in on that region. */
  frame?: 'state' | 'clubs'
}

type ClubPin = TownPin<MapClub>
type ClubMark = PinMark<MapClub>

const safeColor = (c: string | null | undefined) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : LCA.gold)

/** One club as a pin: the club is the pin's one "event", and its point is the map's own projection of its latitude and longitude. */
function pinOf(club: MapClub, point: MapPoint): ClubPin {
  const [x, y] = project(point.lng, point.lat)
  const town: Town = { key: club.id, name: club.name, state: 'LA', lat: point.lat, lng: point.lng, x, y }
  return { key: club.id, town, events: [club], lca: false }
}

/** "Baton Rouge Chess Club, Baton Rouge" for a screen reader, or with the clubs it stands for. */
function markName(mark: ClubMark): string {
  const club = mark.anchor.events[0]
  const where = club.city ? `${club.name}, ${club.city}` : club.name
  if (mark.pins.length === 1) return where
  return `${where} and ${plural(mark.pins.length - 1, 'nearby club', 'nearby clubs')}, ${plural(mark.count, 'club', 'clubs')}`
}

/** The look of a pin: navy with a dot in the club's color, gold and larger when selected, a count for a stack. */
function ClubPinFace({ color, count, stack, selected, lifted }: { color: string; count: number; stack: boolean; selected: boolean; lifted: boolean }) {
  const size = stack ? STACK_SIZE : PIN_SIZE
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative flex items-center justify-center rounded-full border-2 border-card text-[12px] font-bold tabular-nums leading-none shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform duration-150 motion-reduce:transition-none',
        selected ? 'bg-lca-gold text-brand-navy ring-2 ring-brand-navy' : 'bg-brand-navy text-white',
        stack && 'outline-2 outline-offset-2 outline-brand-navy/45',
        (selected || lifted) && 'scale-110',
      )}
      style={{ width: size, height: size }}
    >
      {stack ? count : <span className="size-2.5 rounded-full border border-white" style={{ backgroundColor: selected ? LCA.navy : color }} />}
    </span>
  )
}

export function ClubSvgMap({ clubs, selectedId = null, hoveredId = null, onSelect, userLocation = null, frame = 'clubs' }: ClubSvgMapProps) {
  const surface = useMapSurface()
  const { size, width, height, view, viewRef, moveTo, at } = surface
  const ids = useId()
  const hintId = `${ids}-hint`

  const { pins, unplaced } = useMemo(() => {
    const placed: ClubPin[] = []
    const none: MapClub[] = []
    for (const club of clubs) {
      const point = clubLocation(club)
      if (point) placed.push(pinOf(club, point))
      else none.push(club)
    }
    return { pins: placed.sort((a, b) => a.town.name.localeCompare(b.town.name)), unplaced: none }
  }, [clubs])
  const pinsBox = useMemo(() => boxOf(pins.map((p) => p.town)), [pins])
  const clubsKey = clubs.map((c) => `${c.id}:${c.latitude ?? ''}:${c.longitude ?? ''}`).join(',')

  const [lateReveal, setLateReveal] = useState(false)
  const [zoomNote, setZoomNote] = useState('')
  // A stack too close to come apart, opened as a list, by its anchor's key.
  const [listOpen, setListOpen] = useState<string | null>(null)
  const pinRefs = useRef(new Map<string, HTMLButtonElement>())
  const popoverRef = useRef<HTMLDivElement>(null)
  // Set by a pin's own press, so the card takes the focus then, and not when the list beside the map picked the club.
  const focusCard = useRef(false)
  // After a stack comes apart, the club whose pin takes the focus.
  const focusPin = useRef<string | null>(null)

  /** The box the page's frame names: all of Louisiana, or the shown clubs; with the visitor, the visitor and the three closest clubs. */
  const frameBox = useCallback((): Box => {
    if (userLocation) {
      const [ux, uy] = project(userLocation.lng, userLocation.lat)
      const here = { x: ux, y: uy }
      const near = [...pins]
        .sort((a, b) => Math.hypot(a.town.x - ux, a.town.y - uy) - Math.hypot(b.town.x - ux, b.town.y - uy))
        .slice(0, 3)
        .map((p) => p.town)
      return boxOf([here, ...near]) ?? STATE_FRAMES.LA
    }
    if (frame === 'state') return STATE_FRAMES.LA
    return unionBox(null, pinsBox) ?? STATE_FRAMES.LA
  }, [frame, pinsBox, pins, userLocation])

  const latest = useRef({ selectedId, frameBox })
  useEffect(() => {
    latest.current = { selectedId, frameBox }
  })

  // Frame the clubs when the map is first measured, and again when the shown clubs, the frame or the visitor's place change.
  const userKey = userLocation ? `${userLocation.lat},${userLocation.lng}` : ''
  const framed = useRef<string | null>(null)
  useEffect(() => {
    if (!size) return
    const key = `${clubsKey}|${frame}|${userKey}|${size.width}x${size.height}`
    if (framed.current === key) return
    const first = framed.current === null
    framed.current = key
    setListOpen(null)
    moveTo(fitBox(latest.current.frameBox(), size.width, size.height), first)
  }, [clubsKey, frame, userKey, size, moveTo])

  // A club picked, from a pin or from the list beside the map: the map moves to it and opens its card, never zooming out.
  const selectedPin = useMemo(() => pins.find((p) => p.key === selectedId) ?? null, [pins, selectedId])
  useEffect(() => {
    if (!size || !selectedPin) return
    const v = viewRef.current
    const target = zoomToTown(v, selectedPin.town, size.width, size.height)
    const moves = Math.abs(target.k - v.k) > 1e-6 || Math.abs(target.tx - v.tx) > 0.5 || Math.abs(target.ty - v.ty) > 0.5
    setLateReveal(moves && !lessMotion())
    if (moves) moveTo(target)
  }, [selectedPin, size, clubsKey, moveTo, viewRef])

  const marks = useMemo(() => clusterPins(pins, view, SPACING), [pins, view])
  const names = useMemo(() => placeMapNames(marks, pins, view, width, height), [marks, pins, view, width, height])

  // The card opens on the mark that holds the selected club, or on a stack opened as a list.
  const openMark: ClubMark | null = useMemo(() => {
    const holding = selectedId ? marks.find((m) => m.pins.some((p) => p.key === selectedId)) : undefined
    if (holding) return holding
    return listOpen ? marks.find((m) => m.pins.some((p) => p.key === listOpen)) ?? null : null
  }, [marks, selectedId, listOpen])
  const openKey = openMark?.key ?? null

  const close = useCallback((refocus: boolean) => {
    const key = openKey
    setListOpen(null)
    onSelect?.(null)
    if (refocus && key) window.setTimeout(() => pinRefs.current.get(key)?.focus(), 0)
  }, [openKey, onSelect])

  // The card takes the focus when a pin's press opened it, on its first link.
  useEffect(() => {
    if (!openKey || !focusCard.current) return
    focusCard.current = false
    popoverRef.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
  }, [openKey])

  // Once a stack has come apart, the focus goes to its biggest club's own pin.
  useEffect(() => {
    const key = focusPin.current
    if (!key) return
    focusPin.current = null
    const mark = marks.find((m) => m.pins.some((p) => p.key === key))
    if (mark) pinRefs.current.get(mark.key)?.focus({ preventScroll: true })
  }, [marks])

  const press = (m: ClubMark) => {
    const v = viewRef.current
    if (m.pins.length > 1) {
      const { view: target, splits } = zoomToStack(m, pins, v, width, height, SPACING)
      if (splits) {
        setListOpen(null)
        focusPin.current = m.anchor.key
        setZoomNote(`Zoomed in on ${m.anchor.town.name} and ${plural(m.pins.length - 1, 'nearby club', 'nearby clubs')}`)
        moveTo(target)
        return
      }
      // Too close to come apart at the closest zoom: their joined list.
      const same = Math.abs(target.k - v.k) < 1e-6 && Math.abs(target.tx - v.tx) < 0.5 && Math.abs(target.ty - v.ty) < 0.5
      if (!same) moveTo(target)
      setLateReveal(!same && !lessMotion())
      focusCard.current = true
      setListOpen(m.anchor.key)
      return
    }
    focusCard.current = true
    if (m.anchor.key === selectedId) {
      // Pressing the open club's pin again closes its card.
      close(false)
      return
    }
    onSelect?.(m.anchor.key)
  }

  const showAll = () => {
    setListOpen(null)
    onSelect?.(null)
    moveTo(fitBox(frameBox(), width, height))
  }

  const [hereX, hereY] = userLocation ? project(userLocation.lng, userLocation.lat) : [0, 0]
  const hereScreen: [number, number] = [view.k * hereX + view.tx, view.k * hereY + view.ty]
  const selectedClub = selectedId ? clubs.find((c) => c.id === selectedId) ?? null : null
  const liftedId = hoveredId

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <MapSurface
          surface={surface}
          label="Club map"
          hintId={hintId}
          hintText="Drag or use the arrow keys to move the map, and the zoom buttons or plus and minus to zoom. Each pin is a button for a club: pressing it shows the club's name, town and meeting times, with a link to its page. Pressing a pin for several nearby clubs zooms in until each club has its own pin. The same clubs are listed beside the map, or below it on a phone."
          zoomNote={zoomNote}
          names={names}
          onFit={showAll}
          heightClass="h-full min-h-[260px]"
        >
          {marks.map((m) => {
            const open = m.key === openKey
            const selected = m.pins.some((p) => p.key === selectedId)
            const lifted = m.pins.some((p) => p.key === liftedId)
            const club = m.anchor.events[0]
            return (
              <div key={m.key} className="contents">
                <button
                  ref={(el) => { if (el) pinRefs.current.set(m.key, el); else pinRefs.current.delete(m.key) }}
                  type="button"
                  aria-label={markName(m)}
                  aria-expanded={open}
                  aria-haspopup="dialog"
                  data-pin={m.anchor.key}
                  onClick={() => press(m)}
                  onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(true) } }}
                  className={cn(
                    'absolute flex items-center justify-center rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-ink',
                    open || selected || lifted ? 'z-20' : 'z-10',
                  )}
                  style={{ left: 0, top: 0, width: TARGET, height: TARGET, ...at(m.sx - TARGET / 2, m.sy - TARGET / 2) }}
                >
                  <ClubPinFace color={safeColor(club.color)} count={m.count} stack={m.pins.length > 1} selected={selected} lifted={lifted} />
                </button>
                {open && (
                  <MapPopover
                    sx={m.sx}
                    sy={m.sy}
                    width={width}
                    height={height}
                    label={selectedClub && selected ? selectedClub.name : 'Clubs close together'}
                    lateReveal={lateReveal}
                    popoverRef={popoverRef}
                    onEscape={() => close(true)}
                  >
                    <ClubCard
                      mark={m}
                      selectedId={selectedId}
                      onPick={(id) => onSelect?.(id)}
                      onClose={() => close(true)}
                    />
                  </MapPopover>
                )}
              </div>
            )
          })}

          {userLocation && (
            <span
              role="img"
              aria-label="You are here"
              className="pointer-events-none absolute z-10 size-4 rounded-full border-2 border-white shadow-md"
              style={{ left: 0, top: 0, backgroundColor: '#2563eb', ...at(hereScreen[0] - 8, hereScreen[1] - 8) }}
            />
          )}

          {selectedId && (
            <button
              type="button"
              onClick={showAll}
              className="absolute left-3 top-3 z-20 min-h-11 rounded-md bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-md ring-1 ring-black/5 transition-colors hover:bg-muted"
            >
              ← Show all clubs
            </button>
          )}
        </MapSurface>
      </div>

      {unplaced.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-border bg-muted/30 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-3">
          <p className="flex flex-shrink-0 items-center gap-1.5 text-xs font-semibold text-foreground">
            <MapPinOff className="size-3.5 text-muted-foreground" aria-hidden="true" />
            Not shown on the map
          </p>
          <ul className="flex flex-wrap gap-x-1 gap-y-0.5 text-xs text-muted-foreground">
            {unplaced.map((c, i) => (
              <li key={c.id} className="flex items-baseline">
                <button
                  type="button"
                  onClick={() => onSelect?.(c.id === selectedId ? null : c.id)}
                  aria-current={c.id === selectedId ? 'true' : undefined}
                  className="-my-3 inline-flex min-h-11 items-center px-0.5 text-left underline decoration-border underline-offset-2 hover:text-foreground hover:decoration-current"
                >
                  {c.name}{c.city ? ` (${c.city})` : ''}
                </button>
                {i < unplaced.length - 1 && <span aria-hidden="true">,</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** What a pin's card holds: the selected club in full, and the other clubs of a stack as buttons that pick them. */
function ClubCard({ mark, selectedId, onPick, onClose }: { mark: ClubMark; selectedId: string | null; onPick: (id: string) => void; onClose: () => void }) {
  const clubs = mark.pins.flatMap((p) => p.events)
  const shown = clubs.find((c) => c.id === selectedId) ?? (clubs.length === 1 ? clubs[0] : null)
  const others = clubs.filter((c) => c !== shown)
  const point = shown ? clubLocation(shown) : undefined
  return (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-border py-1.5 pl-3.5 pr-1">
        <div className="min-w-0 py-1.5">
          <h3 className="text-sm font-semibold leading-snug text-ink">{shown ? shown.name : `${plural(clubs.length, 'club', 'clubs')} close together`}</h3>
          {shown && shown.city && <p className="text-xs text-muted-foreground">{shown.city}, {townState(shown.city).code}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="inline-flex size-11 flex-shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        >
          <span aria-hidden="true" className="text-lg leading-none">×</span>
        </button>
      </div>
      <div className="overflow-y-auto overscroll-contain p-3.5">
        {shown && (
          <>
            {shown.meeting_schedule && <p className="text-sm text-foreground">{shown.meeting_schedule}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-4">
              <Link to={`/clubs/${encodeURIComponent(shown.id)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-2 hover:text-ink/80">
                View club page →
              </Link>
              {point && (
                <a href={directionsUrl(point)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-2 hover:text-ink/80">
                  Directions ↗<span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </div>
          </>
        )}
        {others.length > 0 && (
          <>
            <p className={cn('text-[10px] font-semibold uppercase tracking-wider text-muted-foreground', shown && 'mt-2 border-t border-border pt-2')}>
              {shown ? 'Also close by' : 'Pick a club'}
            </p>
            <ul>
              {others.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onPick(c.id)}
                    className="flex min-h-11 w-full flex-col items-start justify-center rounded-md px-2 text-left hover:bg-muted/60"
                  >
                    <span className="text-sm font-medium text-foreground">{c.name}</span>
                    {c.city && <span className="text-xs text-muted-foreground">{c.city}, {townState(c.city).code}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  )
}

export default ClubSvgMap
