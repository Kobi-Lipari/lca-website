// src/areas/events/components/TournamentMap.tsx
//
// The Tournaments page's Map view (decision 116), loaded only when the view
// is opened (the page imports it lazily), so the Calendar view never pays for
// the map's outlines and towns.
//
// What it draws, all from data shipped with the site (no tiles, no map
// service, no map library):
//   - the base map, shared with the Clubs map (map/MapSurface.tsx, decision
//     120): Louisiana and its neighbors from the Census Bureau's boundaries
//     in the site's navy and gold, with a palette of its own in dark mode,
//     the states' names and a few big towns' names, more as the map zooms
//     in, each only where it touches no pin and no other name;
//   - one pin per town with events in the current filters, with the count.
//     LCA hosted pins are gold with a star; the others are plain with a dark
//     ring, so the two differ by shape and fill as well as colour, and the
//     legend says which is which. Pins too close to tell apart at the zoom
//     are joined into one, shown as a stack (mapPlaces.ts, clusterPins).
// Each pin is a button named for its town and count ("New Orleans, LA, 7
// tournaments"). Pressing a town's pin zooms in on the town (never out, when
// the map is already closer) and opens a popover listing the town's events,
// date with weekday and name; each selects that event in the details beside
// the map. Escape or the close button closes it and gives the focus back to
// the pin. Pressing a stack zooms to fit just its towns, so they come apart
// into their own pins, and gives the focus to the biggest town's pin; a stack
// too close to come apart even at the closest zoom opens its joined list. A
// town's events share its one point: the map knows towns, not venues. Below the map the same events are listed by town, so everything on
// the map can be reached without it, and the events whose town is not in the
// table are listed under "Not shown on the map", never dropped.
//
// Moving the map (map/useMapSurface.ts): the zoom buttons, dragging, pinching
// on a touch screen, the arrow keys and plus and minus while the map has the
// focus, and the wheel only with Ctrl or Command held or after the map was
// clicked, so the page still scrolls past it. "Fit to tournaments" frames
// every pin. The map frames the events again whenever the filters change, and
// a State filter frames its state. Moves are eased over a third of a second,
// and jump with no easing for a visitor who asks for less motion.
//
// The page around it (decision 120): on a computer the map takes the left
// column, as tall as the column beside it, and the selected tournament's
// details and the "By town" list share the right column, the list scrolling
// under the details so no space sits empty; on a phone they stack as the map,
// the details, then the list.
import { runByLca } from '@domain/events/lcaListing'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { MapPinOff, Scan, Star, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { type UnifiedTournament } from '@/areas/events/clearinghouse'
import { formatEventDate } from '@/lib/format'
import { STATE_FRAMES } from '@/components/map/gulfMapData'
import { MapPopover } from '@/components/map/MapPopover'
import { MapSurface } from '@/components/map/MapSurface'
import {
  PIN_SIZE, SPACING, STACK_SIZE, TARGET, boxOf, clampView, clusterPins, fitBox, markName, pinsFor, placeMapNames, plural, townLabel,
  unionBox, zoomToStack, zoomToTown, type Box, type MapView, type PinMark,
} from '@/components/map/mapPlaces'
import { lessMotion, useMapSurface } from '@/components/map/useMapSurface'
import { cn } from '@/lib/utils'
import { CANCELLED_WORD, isCancelled } from '@domain/events/cancelled'

// ── Pieces ────────────────────────────────────────────────────────────────────


/** The look of a pin, on the map and in the legend. */
function PinFace({ lca, count, stack, current, small }: { lca: boolean; count: number | null; stack: boolean; current?: boolean; small?: boolean }) {
  const size = small ? 16 : stack ? STACK_SIZE : PIN_SIZE
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative flex items-center justify-center rounded-full border-2 text-[12px] font-bold tabular-nums leading-none shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform duration-150 motion-reduce:transition-none',
        lca ? 'border-card bg-lca-gold text-brand-navy' : 'border-ink bg-card text-ink',
        // A stack: a second ring behind the first, as if more pins sat under it.
        stack && (lca ? 'outline-2 outline-offset-2 outline-lca-gold/60' : 'outline-2 outline-offset-2 outline-ink/45'),
        current && 'scale-110',
      )}
      style={{ width: size, height: size }}
    >
      {count}
      {lca && !small && (
        // A navy badge with a gold star: the brand's two colours, the same in every look.
        <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full border border-lca-gold bg-brand-navy">
          <Star className="size-2.5 fill-lca-gold stroke-lca-gold" />
        </span>
      )}
      {/* The small legend mark's star takes the navy words colour of the gold circle it sits in. */}
      {lca && small && <Star className="size-2 fill-current" />}
    </span>
  )
}

/** One event in a list: its date with weekday, its name, and whether the LCA hosts it. */
function EventRow({ t, selected, onSelect }: { t: UnifiedTournament; selected: boolean; onSelect: (t: UnifiedTournament) => void }) {
  return (
    <button
      type="button"
      aria-current={selected ? 'true' : undefined}
      onClick={() => onSelect(t)}
      className={cn(
        'relative flex min-h-11 w-full items-start gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-muted/60',
        selected && 'bg-lca-gold/12 shadow-[inset_2px_0_0_var(--color-lca-gold)]',
      )}
    >
      <span className={cn('w-[6.25rem] flex-shrink-0 pt-px text-xs font-medium tabular-nums', selected ? 'text-ink' : 'text-muted-foreground')}>{formatEventDate(t.start_date)}</span>
      <span className="min-w-0 flex-1 text-sm font-medium leading-snug text-foreground">{t.name}{isCancelled(t.cancelled_at) && <span className="text-muted-foreground"> · {CANCELLED_WORD}</span>}</span>
      {/* LCA hosted: the map's own gold mark, the same as in its legend. */}
      {runByLca(t) && (
        <span className="mt-0.5 flex flex-shrink-0 items-center">
          <PinFace lca count={null} stack={false} small />
          <span className="sr-only">LCA hosted</span>
        </span>
      )}
    </button>
  )
}

// ── The map ───────────────────────────────────────────────────────────────────

export interface TournamentMapProps {
  /** The events the filters keep. */
  tournaments: UnifiedTournament[]
  /** The state the State filter names, framed when the filters change; null for "All" and "Out of State". */
  frameState: string | null
  /** Changes whenever the filters do; the map then frames the events again and closes its popover. */
  fitKey: string
  /** The key ("source-id") of the event shown in the details. */
  selectedKey: string | null
  onSelect: (t: UnifiedTournament) => void
  /** The selected event's details, drawn beside the map (below it on a phone). */
  details: ReactNode
  /** Shown when no event matches: clears every filter. */
  onClearFilters: () => void
}

const keyOf = (t: UnifiedTournament) => `${t.source}-${t.id}`

export function TournamentMap({ tournaments, frameState, fitKey, selectedKey, onSelect, details, onClearFilters }: TournamentMapProps) {
  const surface = useMapSurface()
  const { size, width, height, view, viewRef, moveTo, at } = surface
  const ids = useId()
  const headingId = `${ids}-heading`
  const hintId = `${ids}-hint`

  const { pins, unplaced } = useMemo(() => pinsFor(tournaments), [tournaments])
  const pinsBox = useMemo(() => boxOf(pins.map((p) => p.town)), [pins])

  /** The box the filters frame: the state the State filter names with every pin, or the pins alone. */
  const frameBox = useCallback((): Box => {
    const state = frameState && STATE_FRAMES[frameState] ? STATE_FRAMES[frameState] : null
    return unionBox(state, pinsBox) ?? STATE_FRAMES.LA
  }, [frameState, pinsBox])

  // Frame the events when the map is first measured, and again whenever the filters change.
  const framed = useRef<string | null>(null)
  // The open popover, by the town of the pin that opened it, so it stays with that town as marks join and split.
  const [openTown, setOpenTown] = useState<string | null>(null)
  useEffect(() => {
    if (!size) return
    const key = `${fitKey}|${size.width}x${size.height}`
    if (framed.current === key) return
    const first = framed.current === null
    const refilter = framed.current !== null && !framed.current.startsWith(`${fitKey}|`)
    framed.current = key
    if (refilter) setOpenTown(null)
    moveTo(fitBox(frameBox(), size.width, size.height), first || !refilter)
  }, [fitKey, size, frameBox, moveTo])

  const fitPins = () => moveTo(fitBox(pinsBox ?? frameBox(), width, height))

  // ── Marks, names and the popover ─────────────────────────────────────────

  const marks = useMemo(() => clusterPins(pins, view, SPACING), [pins, view])
  const selectedTown = useMemo(() => {
    const t = tournaments.find((e) => keyOf(e) === selectedKey)
    return t ? pins.find((p) => p.events.includes(t))?.key ?? null : null
  }, [tournaments, selectedKey, pins])

  /** Pin names beside their pins, then the states' and towns' names where they fit (mapPlaces.ts, placeMapNames). */
  const names = useMemo(() => placeMapNames(marks, pins, view, width, height), [marks, pins, view, width, height])

  const openMark = openTown ? marks.find((m) => m.pins.some((p) => p.key === openTown)) ?? null : null
  const openKey = openMark?.key ?? null

  const pinRefs = useRef(new Map<string, HTMLButtonElement>())
  const popoverRef = useRef<HTMLDivElement>(null)

  const closePopover = useCallback((focusPin: boolean) => {
    const key = openKey
    setOpenTown(null)
    // After the popover is gone, the focus goes back to the pin that opened it.
    if (focusPin && key) window.setTimeout(() => pinRefs.current.get(key)?.focus(), 0)
  }, [openKey])

  // The popover takes the focus when it opens, on its first event; not again as it follows its town.
  useEffect(() => {
    if (!openTown) return
    popoverRef.current?.querySelector<HTMLButtonElement>('ul button')?.focus({ preventScroll: true })
  }, [openTown])

  // A press outside the popover and its pin closes it.
  useEffect(() => {
    if (!openKey) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (popoverRef.current?.contains(target)) return
      if (pinRefs.current.get(openKey)?.contains(target)) return
      setOpenTown(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [openKey])

  // A pin's list opened with an eased zoom fades in as the move ends, so it appears beside its pin.
  const [lateReveal, setLateReveal] = useState(false)
  // After a stack comes apart, the town whose pin takes the focus.
  const focusTown = useRef<string | null>(null)
  // What a stack's zoom did, for a screen reader.
  const [zoomNote, setZoomNote] = useState('')

  /** A pin pressed, by a click, Enter or Space: zoom in on it, then list its town's events, or split the stack. */
  const pressMark = (m: PinMark) => {
    if (m.key === openKey) {
      setOpenTown(null)
      return
    }
    const v = viewRef.current
    const same = (a: MapView, b: MapView) => Math.abs(a.k - b.k) < 1e-6 && Math.abs(a.tx - b.tx) < 0.5 && Math.abs(a.ty - b.ty) < 0.5
    if (m.pins.length > 1) {
      const { view: target, splits } = zoomToStack(m, pins, v, width, height, SPACING)
      if (splits) {
        setOpenTown(null)
        focusTown.current = m.anchor.key
        setZoomNote(`Zoomed in on ${townLabel(m.anchor)} and ${plural(m.pins.length - 1, 'nearby town', 'nearby towns')}`)
        moveTo(target)
        return
      }
      // Too close to come apart at the closest zoom: their joined list.
      const moves = !same(target, v)
      if (moves) moveTo(target)
      setLateReveal(moves && !lessMotion())
      setOpenTown(m.anchor.key)
      return
    }
    const target = zoomToTown(v, m.anchor.town, width, height)
    const moves = !same(target, v)
    if (moves) moveTo(target)
    setLateReveal(moves && !lessMotion())
    setOpenTown(m.anchor.key)
  }

  // Once a stack has come apart, the focus goes to its biggest town's own pin.
  useEffect(() => {
    const town = focusTown.current
    if (!town) return
    focusTown.current = null
    const mark = marks.find((x) => x.pins.some((p) => p.key === town))
    if (mark) pinRefs.current.get(mark.key)?.focus({ preventScroll: true })
  }, [marks])

  const choose = (t: UnifiedTournament) => {
    onSelect(t)
    // Below 1024 pixels the details sit below the map, and the page brings them into view.
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setOpenTown(null)
  }

  /** A pin brought into the frame when a keyboard reaches it off the edge. */
  const showMark = (m: PinMark) => {
    if (m.sx >= 24 && m.sy >= 24 && m.sx <= width - 24 && m.sy <= height - 24) return
    const v = viewRef.current
    moveTo(clampView({ k: v.k, tx: width / 2 - v.k * m.anchor.town.x, ty: height / 2 - v.k * m.anchor.town.y }, width, height))
  }

  // ── Drawing ───────────────────────────────────────────────────────────────

  const total = tournaments.length
  const placed = total - unplaced.length
  const summary = total === 0
    ? 'No tournaments match these filters'
    : `${plural(placed, 'tournament', 'tournaments')} in ${plural(pins.length, 'town', 'towns')}`
  return (
    <div className="grid grid-cols-1 gap-6 lg:h-[clamp(600px,calc(100vh-7rem),780px)] lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
      <section aria-labelledby={headingId} data-map-part="map" className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card lg:min-h-0">
        <div className="flex items-center justify-between gap-x-4 border-b border-border py-2 pl-4 pr-2.5">
          <div className="min-w-0">
            <h2 id={headingId} className="text-sm font-semibold text-ink">Tournament map</h2>
            <p className="text-xs text-muted-foreground" aria-live="polite">{summary}</p>
          </div>
          <Button type="button" variant="outline" size="sm" className="min-h-11 min-w-11 gap-1.5 text-xs" onClick={fitPins} disabled={pins.length === 0} aria-label="Fit to tournaments">
            <Scan className="size-3.5" aria-hidden="true" /> <span className="hidden sm:inline">Fit to tournaments</span>
          </Button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <MapSurface
            surface={surface}
            label="Tournament map"
            hintId={hintId}
            hintText="Drag or use the arrow keys to move the map, and the zoom buttons or plus and minus to zoom. Each pin is a button: pressing it zooms in on its town and lists the town's tournaments, and pressing a pin for several nearby towns zooms in until each town has its own pin. The same tournaments are listed by town beside the map, or below it on a phone."
            zoomNote={zoomNote}
            names={names}
            onFit={fitPins}
            heightClass="h-[420px] sm:h-[480px] lg:h-auto lg:min-h-[420px] lg:flex-1"
          >
            {/* The pins: buttons over the map, in the order of the list beside it. */}
            {marks.map((m) => {
              const open = m.key === openKey
              const current = m.pins.some((p) => p.key === selectedTown)
              return (
                <div key={m.key} className="contents">
                  <button
                    ref={(el) => { if (el) pinRefs.current.set(m.key, el); else pinRefs.current.delete(m.key) }}
                    type="button"
                    aria-label={markName(m)}
                    aria-expanded={open}
                    aria-haspopup="dialog"
                    data-pin={m.anchor.town.key}
                    data-lca={m.lca ? 'true' : 'false'}
                    onClick={() => pressMark(m)}
                    onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpenTown(null) } }}
                    onFocus={() => showMark(m)}
                    className={cn(
                      'absolute flex items-center justify-center rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-ink',
                      open || current ? 'z-20' : 'z-10',
                    )}
                    style={{ left: 0, top: 0, width: TARGET, height: TARGET, ...at(m.sx - TARGET / 2, m.sy - TARGET / 2) }}
                  >
                    <PinFace lca={m.lca} count={m.count} stack={m.pins.length > 1} current={open || current} />
                  </button>
                  {open && (
                    <MapPopover
                      sx={m.sx}
                      sy={m.sy}
                      width={width}
                      height={height}
                      label={m.pins.length === 1 ? `Tournaments in ${townLabel(m.anchor)}` : `Tournaments in ${townLabel(m.anchor)} and nearby`}
                      lateReveal={lateReveal}
                      popoverRef={popoverRef}
                      onEscape={() => closePopover(true)}
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-border py-1.5 pl-3.5 pr-1">
                        <div className="min-w-0 py-1.5">
                          <h3 className="truncate text-sm font-semibold text-ink">{townLabel(m.anchor)}{m.pins.length > 1 ? ' and nearby' : ''}</h3>
                          <p className="text-xs text-muted-foreground">{plural(m.count, 'tournament', 'tournaments')}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => closePopover(true)}
                          aria-label="Close"
                          className="inline-flex size-11 flex-shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        >
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="overflow-y-auto overscroll-contain p-1.5">
                        {m.pins.map((pin) => (
                          <div key={pin.key}>
                            {m.pins.length > 1 && (
                              <p className="px-2.5 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{townLabel(pin)}</p>
                            )}
                            <ul>
                              {pin.events.map((t) => (
                                <li key={keyOf(t)}>
                                  <EventRow t={t} selected={keyOf(t) === selectedKey} onSelect={choose} />
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </MapPopover>
                  )}
                </div>
              )
            })}

            {/* What the pins mean. */}
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col gap-1.5 rounded-lg border border-border bg-card/95 px-3 py-2 text-[11px] text-muted-foreground shadow-sm backdrop-blur-sm" aria-hidden="true">
              {tournaments.some(runByLca) && (
                <span data-slot="legend-lca" className="flex items-center gap-2"><PinFace lca count={null} stack={false} small /> LCA hosted</span>
              )}
              <span className="flex items-center gap-2"><PinFace lca={false} count={null} stack={false} small /> Other organizers</span>
              <span className="text-[10.5px]">Press a pin to zoom in</span>
            </div>

            {total === 0 && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/45 p-6">
                <div className="flex max-w-xs flex-col items-center gap-2 rounded-xl border border-border bg-card px-6 py-5 text-center shadow-lg">
                  <MapPinOff className="size-5 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">No tournaments match these filters</p>
                  <p className="text-xs text-muted-foreground">Try another date range or type, or clear the filters.</p>
                  <Button type="button" variant="outline" size="sm" className="mt-1 min-h-11 text-xs" onClick={onClearFilters}>Clear filters</Button>
                </div>
              </div>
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
              {unplaced.map((t, i) => (
                <li key={keyOf(t)} className="flex items-baseline">
                  <button type="button" onClick={() => onSelect(t)} aria-current={keyOf(t) === selectedKey ? 'true' : undefined} className="-my-3 inline-flex min-h-11 items-center px-0.5 text-left underline decoration-border underline-offset-2 hover:text-foreground hover:decoration-current">
                    {t.name}{t.city ? ` (${t.city})` : ' (no town given)'}{isCancelled(t.cancelled_at) ? `, ${CANCELLED_WORD}` : ''}
                  </button>
                  {i < unplaced.length - 1 && <span aria-hidden="true">,</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Beside the map on a computer, below it on a phone: the selected tournament, then the list by town, which
          takes the rest of the column and scrolls inside it, so the column is as tall as the map and holds no empty space. */}
      <div className="flex min-w-0 flex-col gap-6 lg:min-h-0 lg:gap-4">
        <div className="min-w-0 lg:max-h-[58%] lg:flex-none lg:overflow-y-auto lg:rounded-xl">{details}</div>

        {pins.length > 0 && (
          <section aria-labelledby={`${ids}-towns`} data-map-part="towns" className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card lg:min-h-[10rem] lg:flex-1">
            <div className="border-b border-border px-4 py-3">
              <h2 id={`${ids}-towns`} className="text-base font-semibold text-ink">By town</h2>
              <p className="text-sm text-muted-foreground">Every tournament on the map, listed by its town.</p>
            </div>
            <ul className="columns-1 gap-0 p-1.5 sm:columns-2 sm:[column-rule:1px_solid_var(--color-border)] lg:min-h-0 lg:flex-1 lg:columns-auto lg:overflow-y-auto">
              {pins.map((pin) => (
                <li key={pin.key} className="break-inside-avoid px-1.5 pb-2 pt-2.5">
                  <h3 className="flex items-center justify-between gap-2 px-2.5 pb-1 text-sm font-semibold text-ink">
                    <span className="flex min-w-0 items-center gap-2">
                      <PinFace lca={pin.lca} count={null} stack={false} small />
                      <span className="truncate">{townLabel(pin)}</span>
                    </span>
                    <span className="flex-shrink-0 text-xs font-medium text-muted-foreground">{plural(pin.events.length, 'tournament', 'tournaments')}</span>
                  </h3>
                  <ul>
                    {pin.events.map((t) => (
                      <li key={keyOf(t)}>
                        <EventRow t={t} selected={keyOf(t) === selectedKey} onSelect={onSelect} />
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}

export default TournamentMap
