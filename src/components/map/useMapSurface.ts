// src/components/map/useMapSurface.ts
//
// What the Tournaments map and the Clubs map share that is not a component:
// the map's own colours in the light and dark looks, the frame's measured
// size, the view (where the map sits in its frame) with its eased moves, and
// the gestures that change it, which are dragging, pinching on a touch screen
// and the wheel with Ctrl or Command held (or once the map was clicked). The
// drawing is MapSurface.tsx; each map keeps its own pins, its own list and
// its own words, and reads the view from here to place them.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react'
import { STATE_FRAMES } from '@/components/map/gulfMapData'
import { clampView, fitBox, zoomAbout, zoomLimits, type MapView } from '@/components/map/mapPlaces'

// ── Look ──────────────────────────────────────────────────────────────────────

/**
 * The map's own colours. The map is a picture, so it is drawn in colours of
 * its own rather than the page's tokens: a warm paper land, Louisiana a shade
 * lighter with a navy edge, and soft blue water in the light look; deep navy
 * water, slate land and a gold edge in dark mode. The words on it reach 4.5:1
 * on the land they sit on in both.
 */
export const PALETTES = {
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

export const lessMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ── Sizes ─────────────────────────────────────────────────────────────────────

/** The frame's size before it is measured (and in a test, where nothing is laid out). */
export const FALLBACK = { width: 800, height: 520 }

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

// ── The view and its gestures ─────────────────────────────────────────────────

export function useMapSurface() {
  const dark = useSyncExternalStore(subscribeDark, isDark, () => false)
  const colors = dark ? PALETTES.dark : PALETTES.light
  const frameRef = useRef<HTMLDivElement>(null)
  const size = useFrameSize(frameRef)
  const width = size?.width ?? FALLBACK.width
  const height = size?.height ?? FALLBACK.height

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

  const zoomBy = (factor: number) => moveTo(zoomAbout(viewRef.current, factor, width / 2, height / 2, width, height))
  const { min: kMin, max: kMax } = zoomLimits(width, height)

  // ── Dragging, pinching and the wheel ──────────────────────────────────────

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

  const onPointerLeave = () => {
    if (pointers.current.size === 0) setArmed(false)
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

  // ── Drawing helpers ───────────────────────────────────────────────────────

  const transition = eased ? 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
  /** A thing drawn at a screen point, moved there by a transform so a move can be eased. */
  const at = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)`, transition })

  return {
    colors, frameRef, size, width, height,
    view, viewRef, moveTo, follow, zoomBy, kMin, kMax,
    dragging, hint, transition, at,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onPointerLeave },
  }
}

export type MapSurfaceState = ReturnType<typeof useMapSurface>
