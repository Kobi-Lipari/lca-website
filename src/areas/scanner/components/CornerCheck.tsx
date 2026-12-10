// src/areas/scanner/components/CornerCheck.tsx
//
// The corner check (WS15 part 1, Scan-E): the photo just taken with four
// corner handles and "Is the whole grid in the frame?", with Retake and Use
// this photo. Every photo passes it before anything is sent.
//
// A corner moves three ways (WCAG 2.5.7, a single pointer needs no drag):
// - by dragging its handle;
// - by the arrow keys while its handle has the focus, 1 per cent of the
//   photo a press, 5 with Shift;
// - by tapping the handle, which chooses it (aria-pressed), and then tapping
//   the spot on the photo it goes to.
// What moved is said in a status line. The corners are fractions of the
// photo, so they hold at any size the photo is drawn.
//
// On a phone the check covers the whole screen, the bottom tab bar
// included, as the dock sits under every layer (BottomDock.tsx); from 768
// pixels up it sits in the page.

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CAPTURE_WORDS as W } from '../captureWords'
import { CORNER_NAMES, FULL_FRAME, moveCorner, nudge, placeWords, pointIn, type Corners } from '../capture'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface CornerCheckProps {
  /** The photo, as an object URL. */
  url: string
  /** Where the corners start: the photo's own unless given. */
  initial?: Corners
  /** Use this photo, with the corners as they are. */
  onUse: (corners: Corners) => void
  onRetake: () => void
  /** The browser could not show the photo: it is not one it can open. */
  onNotAPhoto?: () => void
  /** Words over the buttons while the photo is being straightened. */
  busy?: string | null
  /** The phone's layer, covering the tab bar; false keeps it in the page at every width (the tests' and the laptop's). */
  covers?: boolean
}

export function CornerCheck({ url, initial = FULL_FRAME, onUse, onRetake, onNotAPhoto, busy = null, covers = true }: CornerCheckProps) {
  const [corners, setCorners] = useState<Corners>(initial)
  const [chosen, setChosen] = useState<number | null>(null)
  const [said, setSaid] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  /** The drag under way: which corner, and whether the pointer has moved since it went down. */
  const drag = useRef<{ index: number; moved: boolean } | null>(null)
  /** Set when a drag ends, so the click that follows it does not also choose the corner. */
  const dragged = useRef(false)
  const headingId = useId()
  const helpId = useId()

  // The check opens over what was there: the focus goes to its heading.
  useEffect(() => {
    heading.current?.focus()
  }, [])

  const at = (clientX: number, clientY: number) => pointIn(box.current?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0, height: 0 }, clientX, clientY)

  function place(index: number, to: { x: number; y: number }) {
    const next = moveCorner(corners, index, to)
    setCorners(next)
    setSaid(`${CORNER_NAMES[index]} corner moved to ${placeWords(next[index])}.`)
  }

  function onPointerDown(index: number, e: PointerEvent<HTMLButtonElement>) {
    drag.current = { index, moved: false }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Some browsers refuse capture for a pointer they already let go of.
    }
  }

  function onPointerMove(index: number, e: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.index !== index) return
    drag.current.moved = true
    setCorners((current) => moveCorner(current, index, at(e.clientX, e.clientY)))
  }

  function onPointerUp(index: number) {
    const was = drag.current
    drag.current = null
    if (was?.index === index && was.moved) {
      dragged.current = true
      setChosen(null)
      setSaid(`${CORNER_NAMES[index]} corner moved to ${placeWords(corners[index])}.`)
    }
  }

  /** A tap (no drag) chooses the corner, or lets it go again. A drag ends in onPointerUp, and its click is ignored. */
  function onHandleClick(index: number, e: MouseEvent<HTMLButtonElement>) {
    e.stopPropagation()
    if (dragged.current) {
      dragged.current = false
      return
    }
    if (chosen === index) {
      setChosen(null)
      setSaid(`${CORNER_NAMES[index]} corner let go.`)
    } else {
      setChosen(index)
      setSaid(`${CORNER_NAMES[index]} corner chosen. Tap the spot on the photo to move it there.`)
    }
  }

  function onKey(index: number, e: KeyboardEvent<HTMLButtonElement>) {
    const to = nudge(corners[index], e.key, e.shiftKey)
    if (!to) return
    e.preventDefault()
    place(index, to)
  }

  /** The second tap: the chosen corner goes to the spot. */
  function onPhotoClick(e: MouseEvent<HTMLDivElement>) {
    if (chosen === null) return
    place(chosen, at(e.clientX, e.clientY))
    setChosen(null)
  }

  const points = corners.map((c) => `${c.x * 100},${c.y * 100}`).join(' ')

  return (
    <section
      aria-labelledby={headingId}
      data-slot="corner-check"
      className={cn(covers && 'fixed inset-0 z-50 overflow-y-auto bg-background p-4 md:static md:z-auto md:overflow-visible md:bg-transparent md:p-0')}
    >
      <div className="mx-auto max-w-2xl rounded-xl border bg-card p-4 shadow-sm sm:p-6">
        <h2 id={headingId} ref={heading} tabIndex={-1} className={cn('text-lg font-semibold text-ink', FOCUS_RING)}>
          {W.cornerHeading}
        </h2>
        <p id={helpId} className="mt-1 text-sm text-ink-muted">
          {W.cornerHelp}
        </p>

        {/* Room round the photo, so a handle at its very edge is still a whole target. */}
        <div className="mt-4 flex justify-center p-6">
          <div ref={box} data-slot="corner-photo" className="relative inline-block touch-none select-none" onClick={onPhotoClick}>
            <img
              src={url}
              alt="Your scoresheet, with the four corners of the move grid marked"
              draggable={false}
              onError={onNotAPhoto}
              className="block max-h-[60vh] w-auto max-w-full rounded border border-hairline"
            />
            <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polygon points={points} className="fill-brand-navy/10 stroke-brand-navy" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
            </svg>
            {corners.map((c, i) => (
              <button
                key={CORNER_NAMES[i]}
                type="button"
                data-corner={i}
                aria-label={`${CORNER_NAMES[i]} corner`}
                aria-describedby={helpId}
                aria-pressed={chosen === i}
                style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
                className={cn(
                  'absolute flex -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full',
                  TARGET,
                  FOCUS_RING,
                )}
                onPointerDown={(e) => onPointerDown(i, e)}
                onPointerMove={(e) => onPointerMove(i, e)}
                onPointerUp={() => onPointerUp(i)}
                onPointerCancel={() => onPointerUp(i)}
                onClick={(e) => onHandleClick(i, e)}
                onKeyDown={(e) => onKey(i, e)}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'block size-6 rounded-full border-[3px] border-brand-navy bg-surface ring-2 ring-surface',
                    chosen === i && 'size-7 bg-brand-navy',
                  )}
                />
              </button>
            ))}
          </div>
        </div>

        <p role="status" aria-live="polite" className="min-h-5 text-sm text-ink-muted">
          {busy ?? said}
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" variant="outline" className={TARGET} onClick={onRetake} disabled={busy !== null}>
            {W.retake}
          </Button>
          <Button type="button" variant="gold" className={TARGET} onClick={() => onUse(corners)} disabled={busy !== null}>
            {W.useThisPhoto}
          </Button>
        </div>
      </div>
    </section>
  )
}
