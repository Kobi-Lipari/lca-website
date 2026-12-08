// src/areas/events/components/TournamentMap.tsx
//
// The Tournaments page's Map view (decision 116), loaded only when the view
// is opened (the page imports it lazily), so the Calendar view never pays for
// the map's outlines and towns.
//
// What it draws, all from data shipped with the site (no tiles, no map
// service, no map library):
//   - Louisiana and its neighbors from the Census Bureau's boundaries
//     (gulfMapData.ts) through the page's own projection (gulfProjection.ts):
//     the water, the land, Louisiana in its own colour with its parish lines,
//     the lakes, the state lines and the coast, in the site's navy and gold,
//     with a palette of its own in dark mode;
//   - the states' names and a few big towns' names, more as the map zooms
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
// Moving the map: the zoom buttons, dragging, pinching on a touch screen,
// the arrow keys and plus and minus while the map has the focus, and the
// wheel only with Ctrl or Command held or after the map was clicked, so the
// page still scrolls past it. "Fit to tournaments" frames every pin. The map
// frames the events again whenever the filters change, and a State filter
// frames its state. Moves are eased over a third of a second, and jump with
// no easing for a visitor who asks for less motion.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { MapPinOff, Minus, Plus, Scan, Star, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDate, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { GULF_PATHS, STATE_FRAMES } from '@/areas/events/map/gulfMapData'
import { MAP_SIZE } from '@/areas/events/map/gulfProjection'
import {
  PIN_SIZE, SPACING, STACK_SIZE, TARGET, boxOf, clampView, clusterPins, fitBox, markName, pinsFor, placeMapNames, plural, townLabel,
  unionBox, zoomAbout, zoomLimits, zoomToStack, zoomToTown, type Box, type MapView, type PinMark,
} from '@/areas/events/map/mapPlaces'
import { cn } from '@/lib/utils'

// ── Look ──────────────────────────────────────────────────────────────────────

/**
 * The map's own colours. The map is a picture, so it is drawn in colours of
 * its own rather than the page's tokens: a warm paper land, Louisiana a shade
 * lighter with a navy edge, and soft blue water in the light look; deep navy
 * water, slate land and a gold edge in dark mode. The words on it reach 4.5:1
 * on the land they sit on in both.
 */
const PALETTES = {
  light: {
    water: '#d4e0eb', waterEdge: '#97afc5', abroad: '#e3dfd4', land: '#ece8de', louisiana: '#fbfaf6', louisianaEdge: '#1a2744',
    parish: '#d9d1bf', stateLine: '#9d9586', stateName: '#5f5b53', townDot: '#1a2744', townName: '#2b3549', halo: '#fbfaf6',
  },
  dark: {
    water: '#0a1628', waterEdge: '#34507c', abroad: '#151f31', land: '#1a2539', louisiana: '#22304d', louisianaEdge: '#c8a94a',
    parish: '#33415f', stateLine: '#66738f', stateName: '#9aa6bf', townDot: '#c8a94a', townName: '#e3e8f1', halo: '#1a2539',
  },
} as const

/** Dark mode is the .dark class on <html> (src/lib/colorScheme.ts), set only under the new look. */
function subscribeDark(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}
const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')

const lessMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ── Sizes ─────────────────────────────────────────────────────────────────────

/** The frame's size before it is measured (and in a test, where nothing is laid out). */
const FALLBACK = { width: 800, height: 520 }

function useFrameSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => {
      const width = el.clientWidth
      const height = el.clientHeight
      setSize(width > 0 && height > 0 ? { width, height } : FALLBACK)
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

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
        'flex min-h-11 w-full items-start gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-muted/60',
        selected && 'bg-lca-gold/12 shadow-[inset_2px_0_0_var(--color-lca-gold)]',
      )}
    >
      <span className={cn('w-[5.75rem] flex-shrink-0 pt-px text-[11px] font-medium tabular-nums', selected ? 'text-ink' : 'text-muted-foreground')}>{formatDate(t.start_date).replace(/, \d{4}$/, '')}</span>
      <span className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-foreground">{t.name}</span>
      {/* LCA hosted: the map's own gold mark, the same as in its legend. */}
      {t.is_lca === 1 && (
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
  const dark = useSyncExternalStore(subscribeDark, isDark, () => false)
  const colors = dark ? PALETTES.dark : PALETTES.light
  const frameRef = useRef<HTMLDivElement>(null)
  const size = useFrameSize(frameRef)
  const width = size?.width ?? FALLBACK.width
  const height = size?.height ?? FALLBACK.height
  const ids = useId()
  const headingId = `${ids}-heading`
  const hintId = `${ids}-hint`

  const { pins, unplaced } = useMemo(() => pinsFor(tournaments), [tournaments])
  const pinsBox = useMemo(() => boxOf(pins.map((p) => p.town)), [pins])

  const [view, setView] = useState<MapView>(() => fitBox(STATE_FRAMES.LA, FALLBACK.width, FALLBACK.height))
  const viewRef = useRef(view)
  useLayoutEffect(() => {
    viewRef.current = view
  }, [view])
  // A move the visitor asks for (a zoom button, Fit, new filters, a key) is eased by the browser: the
  // map, the pins and the names each move by a CSS transform from the old view to the new one, so the
  // pins stay on their towns all the way, with no timer of the page's own. A drag, a pinch or the wheel
  // follows the pointer at once, and so does every move for a visitor who asks for less motion.
  const [eased, setEased] = useState(false)

  /** Moves to the view, eased, or at once for less motion or when asked. */
  const moveTo = useCallback((target: MapView, instant = false) => {
    setEased(!instant && !lessMotion())
    setView(target)
  }, [])

  /** Follows the pointer or the wheel: at once. */
  const follow = useCallback((next: (v: MapView) => MapView) => {
    setEased(false)
    setView(next)
  }, [])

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
  const zoomBy = (factor: number) => moveTo(zoomAbout(viewRef.current, factor, width / 2, height / 2, width, height))
  const { min: kMin, max: kMax } = zoomLimits(width, height)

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
    // On a narrow screen the details sit below the map, and the page brings them into view.
    if (width < 640) setOpenTown(null)
  }

  /** A pin brought into the frame when a keyboard reaches it off the edge. */
  const showMark = (m: PinMark) => {
    if (m.sx >= 24 && m.sy >= 24 && m.sx <= width - 24 && m.sy <= height - 24) return
    const v = viewRef.current
    moveTo(clampView({ k: v.k, tx: width / 2 - v.k * m.anchor.town.x, ty: height / 2 - v.k * m.anchor.town.y }, width, height))
  }

  // ── Dragging, pinching, the wheel and the keys ────────────────────────────

  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ moved: boolean; distance: number | null } | null>(null)
  const [armed, setArmed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [hint, setHint] = useState(false)
  const hintTimer = useRef<number | null>(null)

  const localPoint = (e: { clientX: number; clientY: number }) => {
    const r = frameRef.current?.getBoundingClientRect()
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) }
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, [data-map-popover]')) return
    frameRef.current?.setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, localPoint(e))
    gesture.current = { moved: false, distance: null }
    setArmed(true)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev || !gesture.current) return
    const next = localPoint(e)
    pointers.current.set(e.pointerId, next)
    const all = [...pointers.current.values()]
    if (all.length >= 2) {
      // Two fingers: zoom by how far apart they move, about the point between them.
      const [a, b] = all
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      if (gesture.current.distance) {
        const factor = distance / gesture.current.distance
        follow((v) => zoomAbout(v, factor, mid.x, mid.y, width, height))
      }
      gesture.current = { moved: true, distance }
      return
    }
    const dx = next.x - prev.x
    const dy = next.y - prev.y
    if (!gesture.current.moved && Math.hypot(dx, dy) < 2) return
    if (!gesture.current.moved) setDragging(true)
    gesture.current.moved = true
    follow((v) => clampView({ k: v.k, tx: v.tx + dx, ty: v.ty + dy }, width, height))
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId)
    setDragging(false)
    if (pointers.current.size === 0) gesture.current = null
    else if (gesture.current) gesture.current.distance = null
  }

  // The wheel zooms only with Ctrl or Command held (a trackpad's pinch sends Ctrl), or once the map was clicked.
  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || armed)) {
        setHint(true)
        if (hintTimer.current) window.clearTimeout(hintTimer.current)
        hintTimer.current = window.setTimeout(() => setHint(false), 1600)
        return
      }
      e.preventDefault()
      const p = localPoint(e)
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022))
      follow((v) => zoomAbout(v, factor, p.x, p.y, width, height))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [armed, width, height, follow])
  useEffect(() => () => { if (hintTimer.current) window.clearTimeout(hintTimer.current) }, [])

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    const step = 80
    const pan = (dx: number, dy: number) => moveTo(clampView({ ...viewRef.current, tx: viewRef.current.tx + dx, ty: viewRef.current.ty + dy }, width, height))
    const keys: Record<string, () => void> = {
      ArrowLeft: () => pan(step, 0), ArrowRight: () => pan(-step, 0), ArrowUp: () => pan(0, step), ArrowDown: () => pan(0, -step),
      '+': () => zoomBy(1.5), '=': () => zoomBy(1.5), '-': () => zoomBy(1 / 1.5), _: () => zoomBy(1 / 1.5), '0': fitPins,
    }
    const act = keys[e.key]
    if (!act) return
    e.preventDefault()
    act()
  }

  // ── Drawing ───────────────────────────────────────────────────────────────

  const total = tournaments.length
  const placed = total - unplaced.length
  const summary = total === 0
    ? 'No tournaments match these filters'
    : `${plural(placed, 'tournament', 'tournaments')} in ${plural(pins.length, 'town', 'towns')}`
  const transition = eased ? 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
  /** A thing drawn at a screen point, moved there by a transform so a move can be eased. */
  const at = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)`, transition })
  // The late fade: after the move's ease (340 milliseconds), none for less motion.
  const reveal = 'animate-in fade-in-0 motion-reduce:animate-none'
  const revealTiming = { animationDelay: '260ms', animationDuration: '160ms', animationFillMode: 'both' as const }
  const line = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

  // Where the open popover sits: above its pin when there is room, else below, never past the frame's edges.
  const popoverWidth = Math.min(300, width - 16)
  const popoverAbove = openMark ? openMark.sy > height * 0.55 : false
  const popoverLeft = openMark ? Math.min(Math.max(8, openMark.sx - popoverWidth / 2), width - popoverWidth - 8) : 0
  const popoverRoom = openMark ? (popoverAbove ? openMark.sy - 32 - 8 : height - openMark.sy - 32 - 8) : 0

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
      <section aria-labelledby={headingId} data-map-part="map" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card lg:col-start-1 lg:row-start-1">
        <div className="flex items-center justify-between gap-x-4 border-b border-border py-2 pl-4 pr-2.5">
          <div className="min-w-0">
            <h2 id={headingId} className="text-sm font-semibold text-ink">Tournament map</h2>
            <p className="text-xs text-muted-foreground" aria-live="polite">{summary}</p>
          </div>
          <Button type="button" variant="outline" size="sm" className="min-h-11 min-w-11 gap-1.5 text-xs" onClick={fitPins} disabled={pins.length === 0} aria-label="Fit to tournaments">
            <Scan className="size-3.5" aria-hidden="true" /> <span className="hidden sm:inline">Fit to tournaments</span>
          </Button>
        </div>

        <div
          ref={frameRef}
          role="group"
          aria-roledescription="map"
          aria-label="Tournament map"
          aria-describedby={hintId}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => { if (pointers.current.size === 0) setArmed(false) }}
          data-view-k={view.k.toFixed(3)}
          className="relative h-[420px] touch-none select-none overflow-hidden outline-offset-[-3px] sm:h-[480px] lg:h-[540px] xl:h-[580px]"
          style={{ backgroundColor: colors.water, cursor: dragging ? 'grabbing' : 'grab' }}
        >
          <p id={hintId} className="sr-only">
            Drag or use the arrow keys to move the map, and the zoom buttons or plus and minus to zoom. Each pin is a button: pressing it zooms in on its town and lists the town&apos;s tournaments, and pressing a pin for several nearby towns zooms in until each town has its own pin. The same tournaments are listed by town below the map.
          </p>
          <p className="sr-only" aria-live="polite">{zoomNote}</p>
          <svg width={width} height={height} className="absolute inset-0 block" aria-hidden="true" focusable="false">
            <g style={{ transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.k})`, transformOrigin: '0 0', transition }}>
              <rect x={-MAP_SIZE.width} y={-MAP_SIZE.height} width={MAP_SIZE.width * 3} height={MAP_SIZE.height * 3} fill={colors.water} />
              <path d={GULF_PATHS.abroad} fill={colors.abroad} stroke={colors.waterEdge} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
              <path d={GULF_PATHS.land} fill={colors.land} />
              <path d={GULF_PATHS.louisiana} fill={colors.louisiana} />
              <path d={GULF_PATHS.parishes} stroke={colors.parish} strokeWidth={0.75} {...line} />
              <path d={GULF_PATHS.lakes} fill={colors.water} stroke={colors.waterEdge} strokeWidth={0.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              <path d={GULF_PATHS.stateLines} stroke={colors.stateLine} strokeWidth={1.1} strokeDasharray="5 3" {...line} />
              <path d={GULF_PATHS.coast} stroke={colors.waterEdge} strokeWidth={0.9} {...line} />
              <path d={GULF_PATHS.louisiana} stroke={colors.louisianaEdge} strokeOpacity={0.55} strokeWidth={1.4} {...line} />
            </g>
            <g style={{ fontFamily: 'inherit' }}>
              {names.states.map((s) => (
                <g key={s.code} style={at(s.x, s.y)}>
                  <text textAnchor="middle" dominantBaseline="central" fill={colors.stateName} fontSize={10.5} fontWeight={600} letterSpacing="0.22em" opacity={0.95}>
                    {s.text}
                  </text>
                </g>
              ))}
              {names.towns.map((n) => (
                <g key={n.key} style={at(n.x, n.y)}>
                  <circle r={2.6} fill={colors.townDot} stroke={colors.halo} strokeWidth={1.2} />
                  <text
                    x={n.side === 'right' ? 6 : -6}
                    textAnchor={n.side === 'right' ? 'start' : 'end'}
                    dominantBaseline="central"
                    fill={colors.townName}
                    stroke={colors.halo}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    fontSize={n.rank === 1 ? 12 : 11}
                    fontWeight={n.rank === 1 ? 600 : 500}
                  >
                    {n.text}
                  </text>
                </g>
              ))}
              {names.pinNames.map((n) => (
                <g key={n.key} style={at(n.x, n.y)}>
                  <text textAnchor={n.anchor} dominantBaseline="central" fill={colors.townName} stroke={colors.halo} strokeWidth={3.5} strokeLinejoin="round" paintOrder="stroke" fontSize={12.5} fontWeight={700}>
                    {n.text}
                  </text>
                </g>
              ))}
            </g>
          </svg>

          {/* The pins: buttons over the map, in the order of the list below it. */}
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
                  // The caret: a turned square in the popover's colour, drawn over its edge, pointing at the pin.
                  <span
                    aria-hidden="true"
                    className={cn('absolute z-40 size-3 rotate-45 border-border bg-popover', popoverAbove ? 'border-b border-r' : 'border-l border-t', lateReveal && reveal)}
                    style={{
                      ...(lateReveal ? revealTiming : {}),
                      left: Math.min(Math.max(m.sx, popoverLeft + 16), popoverLeft + popoverWidth - 16) - 6,
                      top: popoverAbove ? m.sy - 32 - 6.5 : m.sy + 32 - 5.5,
                    }}
                  />
                )}
                {open && (
                  <div
                    ref={popoverRef}
                    role="dialog"
                    aria-label={m.pins.length === 1 ? `Tournaments in ${townLabel(m.anchor)}` : `Tournaments in ${townLabel(m.anchor)} and nearby`}
                    data-map-popover=""
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation()
                        closePopover(true)
                      }
                    }}
                    className={cn('absolute z-30 flex flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl', lateReveal && reveal)}
                    style={{
                      ...(lateReveal ? revealTiming : {}),
                      left: popoverLeft,
                      width: popoverWidth,
                      maxHeight: Math.max(160, Math.min(360, popoverRoom)),
                      ...(popoverAbove ? { bottom: height - m.sy + 32 } : { top: m.sy + 32 }),
                    }}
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
                  </div>
                )}
              </div>
            )
          })}

          {/* Zoom. */}
          <div className="absolute right-3 top-3 z-20 flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.6)} disabled={view.k >= kMax - 1e-6} className="inline-flex size-11 items-center justify-center text-ink transition-colors hover:bg-muted/60 disabled:opacity-40">
              <Plus className="size-4" aria-hidden="true" />
            </button>
            <span className="h-px bg-border" aria-hidden="true" />
            <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.6)} disabled={view.k <= kMin + 1e-6} className="inline-flex size-11 items-center justify-center text-ink transition-colors hover:bg-muted/60 disabled:opacity-40">
              <Minus className="size-4" aria-hidden="true" />
            </button>
          </div>

          {/* What the pins mean. */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col gap-1.5 rounded-lg border border-border bg-card/95 px-3 py-2 text-[11px] text-muted-foreground shadow-sm backdrop-blur-sm" aria-hidden="true">
            <span className="flex items-center gap-2"><PinFace lca count={null} stack={false} small /> LCA hosted</span>
            <span className="flex items-center gap-2"><PinFace lca={false} count={null} stack={false} small /> Other organizers</span>
            <span className="text-[10.5px]">Press a pin to zoom in</span>
          </div>

          {/* The wheel, unarmed: how to zoom with it. */}
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 top-1/2 z-30 mx-auto w-fit -translate-y-1/2 rounded-full bg-brand-navy/90 px-4 py-2 text-xs font-medium text-white shadow-lg transition-opacity duration-200 motion-reduce:transition-none',
              hint ? 'opacity-100' : 'opacity-0',
            )}
          >
            Hold Ctrl or ⌘ and scroll to zoom, or click the map first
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
                    {t.name}{t.city ? ` (${t.city})` : ' (no town given)'}
                  </button>
                  {i < unplaced.length - 1 && <span aria-hidden="true">,</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="min-w-0 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">{details}</div>

      {pins.length > 0 && (
        <section aria-labelledby={`${ids}-towns`} data-map-part="towns" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card lg:col-start-1 lg:row-start-2">
          <div className="border-b border-border px-4 py-3">
            <h2 id={`${ids}-towns`} className="text-sm font-semibold text-ink">By town</h2>
            <p className="text-xs text-muted-foreground">Every tournament on the map, listed by its town.</p>
          </div>
          <ul className="columns-1 gap-0 p-1.5 sm:columns-2 sm:[column-rule:1px_solid_var(--color-border)]">
            {pins.map((pin) => (
              <li key={pin.key} className="break-inside-avoid px-1.5 pb-2 pt-2.5">
                <h3 className="flex items-center justify-between gap-2 px-2.5 pb-1 text-[13px] font-semibold text-ink">
                  <span className="flex min-w-0 items-center gap-2">
                    {pin.lca
                      ? <PinFace lca count={null} stack={false} small />
                      : <PinFace lca={false} count={null} stack={false} small />}
                    <span className="truncate">{townLabel(pin)}</span>
                  </span>
                  <span className="flex-shrink-0 text-[11px] font-medium text-muted-foreground">{plural(pin.events.length, 'tournament', 'tournaments')}</span>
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
  )
}

export default TournamentMap
