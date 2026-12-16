// src/components/map/MapPopover.tsx
//
// The card a pin opens on the Tournaments map and the Clubs map: a dialog
// over the map, above its pin when there is room, else below, never past the
// frame's edges, with a caret in its colour pointing at the pin. What it
// holds (a town's events, a club) is its children; Escape inside it is the
// caller's to answer.
import { type ReactNode, type Ref } from 'react'
import { cn } from '@/lib/utils'

// The late fade: after the move's ease (340 milliseconds), none for less motion.
const REVEAL = 'animate-in fade-in-0 motion-reduce:animate-none'
const REVEAL_TIMING = { animationDelay: '260ms', animationDuration: '160ms', animationFillMode: 'both' as const }

export interface MapPopoverProps {
  /** The pin's screen point in the frame. */
  sx: number
  sy: number
  /** The frame's size. */
  width: number
  height: number
  label: string
  /** A card opened with an eased zoom fades in as the move ends, so it appears beside its pin. */
  lateReveal: boolean
  popoverRef: Ref<HTMLDivElement>
  onEscape: () => void
  children: ReactNode
}

export function MapPopover({ sx, sy, width, height, label, lateReveal, popoverRef, onEscape, children }: MapPopoverProps) {
  const popoverWidth = Math.min(300, width - 16)
  const above = sy > height * 0.55
  const left = Math.min(Math.max(8, sx - popoverWidth / 2), width - popoverWidth - 8)
  const room = above ? sy - 32 - 8 : height - sy - 32 - 8
  return (
    <>
      {/* The caret: a turned square in the popover's colour, drawn over its edge, pointing at the pin. */}
      <span
        aria-hidden="true"
        className={cn('absolute z-40 size-3 rotate-45 border-border bg-popover', above ? 'border-b border-r' : 'border-l border-t', lateReveal && REVEAL)}
        style={{
          ...(lateReveal ? REVEAL_TIMING : {}),
          left: Math.min(Math.max(sx, left + 16), left + popoverWidth - 16) - 6,
          top: above ? sy - 32 - 6.5 : sy + 32 - 5.5,
        }}
      />
      <div
        ref={popoverRef}
        role="dialog"
        aria-label={label}
        data-map-popover=""
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            onEscape()
          }
        }}
        className={cn('absolute z-30 flex flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl', lateReveal && REVEAL)}
        style={{
          ...(lateReveal ? REVEAL_TIMING : {}),
          left,
          width: popoverWidth,
          maxHeight: Math.max(160, Math.min(360, room)),
          ...(above ? { bottom: height - sy + 32 } : { top: sy + 32 }),
        }}
      >
        {children}
      </div>
    </>
  )
}
