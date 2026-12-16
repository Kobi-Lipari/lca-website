// src/components/map/MapSurface.tsx
//
// The base map the Tournaments map and the Clubs map are both drawn on
// (decision 116 for the picture, decision 120 for the sharing): Louisiana and
// its neighbors from the Census Bureau's boundaries (gulfMapData.ts) through
// the page's own projection (gulfProjection.ts), in the site's navy and gold
// with a palette of its own in dark mode, the states' and big towns' names,
// the zoom buttons, and the ways to move it (dragging, pinching, the arrow
// keys, plus and minus, the wheel with Ctrl or Command held). No tiles, no
// map service and no map library: all of it ships with the site.
//
// The frame is the map's one tab stop; its pins, which each map draws as
// buttons, are its children, placed over the picture at the screen points the
// view (useMapSurface.ts) gives them. Each map owns what it puts on the base:
// its pins, its popover, its legend and its list.
import { type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { GULF_PATHS } from '@/components/map/gulfMapData'
import { MAP_SIZE } from '@/components/map/gulfProjection'
import { clampView, type MapNames } from '@/components/map/mapPlaces'
import type { MapSurfaceState } from '@/components/map/useMapSurface'
import { cn } from '@/lib/utils'

const line = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

export interface MapSurfaceProps {
  surface: MapSurfaceState
  /** The frame's name for a screen reader. */
  label: string
  /** Tells a screen reader how to use the map; the frame points at it. */
  hintId: string
  hintText: string
  /** What a stack's zoom did, said politely for a screen reader. */
  zoomNote?: string
  /** The names the map writes (mapPlaces.ts, placeMapNames). */
  names: MapNames
  /** The 0 key: frame every pin. */
  onFit: () => void
  /** Tailwind classes for the frame's height. */
  heightClass: string
  /** The pins, a popover, a legend: drawn over the picture, in the frame. */
  children?: ReactNode
}

export function MapSurface({ surface, label, hintId, hintText, zoomNote = '', names, onFit, heightClass, children }: MapSurfaceProps) {
  const { colors, frameRef, width, height, view, viewRef, moveTo, zoomBy, kMin, kMax, dragging, hint, transition, at, handlers } = surface

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    const step = 80
    const pan = (dx: number, dy: number) => moveTo(clampView({ ...viewRef.current, tx: viewRef.current.tx + dx, ty: viewRef.current.ty + dy }, width, height))
    const keys: Record<string, () => void> = {
      ArrowLeft: () => pan(step, 0), ArrowRight: () => pan(-step, 0), ArrowUp: () => pan(0, step), ArrowDown: () => pan(0, -step),
      '+': () => zoomBy(1.5), '=': () => zoomBy(1.5), '-': () => zoomBy(1 / 1.5), _: () => zoomBy(1 / 1.5), '0': onFit,
    }
    const act = keys[e.key]
    if (!act) return
    e.preventDefault()
    act()
  }

  return (
    <div
      ref={frameRef}
      role="group"
      aria-roledescription="map"
      aria-label={label}
      aria-describedby={hintId}
      tabIndex={0}
      onKeyDown={onKeyDown}
      {...handlers}
      data-view-k={view.k.toFixed(3)}
      className={cn('relative touch-none select-none overflow-hidden outline-offset-[-3px]', heightClass)}
      style={{ backgroundColor: colors.water, cursor: dragging ? 'grabbing' : 'grab' }}
    >
      <p id={hintId} className="sr-only">{hintText}</p>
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

      {children}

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
    </div>
  )
}
