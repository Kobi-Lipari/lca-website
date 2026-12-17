// src/components/home/useSponsorRotation.ts
//
// The timing and the rules of the home page's "Next up" panel while sponsors are on (sponsors): which card shows, when
// it changes, and when it must not. Card 0 is the next event; cards 1 and up are the active sponsors in order.
//
// - The event card shows for `eventSeconds`, each sponsor for `sponsorSeconds`, then back to the event.
// - With no sponsor, or when the visitor has asked for less motion, nothing rotates: the card it opened on stays (the event, or for less motion a sponsor picked once by the panel).
// - Rotation stops while the pointer is over the panel, while anything inside it has keyboard focus, after the
//   visitor presses Pause, and after the visitor picks a card by hand. Play starts it again. A card picked by hand stays
//   up until the visitor presses Play.
// - The changing area is announced politely only when it is not rotating (paused, picked or held by the pointer or
//   the keyboard), and never while it rotates by itself.
import { useCallback, useEffect, useState, useSyncExternalStore, type FocusEvent } from 'react'

const REDUCED = '(prefers-reduced-motion: reduce)'

function subscribeReduced(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined
  const query = window.matchMedia(REDUCED)
  query.addEventListener?.('change', listener)
  return () => query.removeEventListener?.('change', listener)
}

const reducedNow = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCED).matches

/** Whether the visitor's device asks for less motion, kept current if they change it while the page is open. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, reducedNow, () => false)
}

/** Whether a focus event came from the keyboard, or from something the browser cannot tell us about (then it counts). */
function keyboardFocus(target: EventTarget): boolean {
  try {
    return (target as Element).matches(':focus-visible')
  } catch {
    return true
  }
}

export interface SponsorRotationInput {
  /** The card to open on: 0 for the event (the default), or a sponsor's place. */
  firstCard?: number
  /** How many active sponsors there are. */
  sponsors: number
  eventSeconds: number
  sponsorSeconds: number
  reducedMotion: boolean
}

export interface SponsorRotation {
  /** The card showing now: 0 for the event, 1 and up for the sponsors. */
  index: number
  /** Whether the panel is changing cards by itself right now. */
  rotating: boolean
  /** Whether the visitor stopped it (Pause, or a card picked by hand), so the button says Play. */
  stopped: boolean
  /** The value of aria-live on the changing area. */
  live: 'off' | 'polite'
  pause: () => void
  play: () => void
  pick: (index: number) => void
  /** Props for the panel's outer element: the pointer and the keyboard focus. */
  hold: {
    onMouseEnter: () => void
    onMouseLeave: () => void
    onFocus: (event: FocusEvent<HTMLElement>) => void
    onBlur: (event: FocusEvent<HTMLElement>) => void
  }
}

export function useSponsorRotation({ firstCard = 0, sponsors, eventSeconds, sponsorSeconds, reducedMotion }: SponsorRotationInput): SponsorRotation {
  const cards = 1 + Math.max(0, sponsors)
  const [at, setAt] = useState(firstCard)
  const [stopped, setStopped] = useState(false)
  const [pointer, setPointer] = useState(false)
  const [focus, setFocus] = useState(false)

  // The sponsors can come and go while the page is open (the answer is read once, but a test or a change can shrink it).
  const index = at < cards ? at : 0
  const rotating = cards > 1 && !reducedMotion && !stopped && !pointer && !focus

  // One tick a second while the panel is rotating: after `seconds` ticks on a card the next card shows, and the effect, which
  // depends on the card, starts a fresh count for it. Any hold ends the interval, so a held panel runs no timer at all.
  useEffect(() => {
    if (!rotating) return undefined
    const seconds = index === 0 ? eventSeconds : sponsorSeconds
    let ticks = 0
    const timer = setInterval(() => {
      ticks += 1
      if (ticks >= seconds) setAt((index + 1) % cards)
    }, 1000)
    return () => clearInterval(timer)
  }, [rotating, index, cards, eventSeconds, sponsorSeconds])

  const pause = useCallback(() => setStopped(true), [])
  const play = useCallback(() => setStopped(false), [])
  const pick = useCallback((i: number) => {
    setAt(i)
    setStopped(true)
  }, [])

  const hold = {
    onMouseEnter: () => setPointer(true),
    onMouseLeave: () => setPointer(false),
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (keyboardFocus(event.target)) setFocus(true)
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocus(false)
    },
  }

  return { index, rotating, stopped, live: rotating ? 'off' : 'polite', pause, play, pick, hold }
}
