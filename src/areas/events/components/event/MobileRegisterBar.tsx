// src/areas/events/components/event/MobileRegisterBar.tsx
//
// The phone's register bar (eventRegister): the price, the spots and one
// button, in the page's own place in the dock at the foot of the screen, above
// the tab bar. The button goes to the register card and does nothing else, so
// the form, its checks and the payment stay where they are. While the card is
// on screen the bar is not drawn, so the page never shows two gold buttons at
// once. Where the dock hides (from 768 pixels up, with the keyboard open, on
// a very short window) the card alone is the way in.
import { useEffect, useState, type MouseEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DockBar } from '@/components/layout/BottomDock'

/** Whether the element with this id has reached the upper part of the screen. False where the browser cannot say. */
function useReached(id: string): boolean {
  const [reached, setReached] = useState(false)
  useEffect(() => {
    const el = document.getElementById(id)
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      setReached(entries[entries.length - 1].isIntersecting)
    }, { rootMargin: '-64px 0px -35% 0px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [id])
  return reached
}

export function MobileRegisterBar({ price, spots, label, cardId, headingId }: {
  price: string | null
  spots: string
  /** "Register", or "Join the waitlist" once the event is full. */
  label: string
  cardId: string
  headingId: string
}) {
  const reached = useReached(cardId)
  if (reached) return null

  function toCard(event: MouseEvent) {
    const card = document.getElementById(cardId)
    if (!card) return
    event.preventDefault()
    card.scrollIntoView({ block: 'start' })
    document.getElementById(headingId)?.focus({ preventScroll: true })
  }

  return (
    <DockBar kind="action">
      <div role="region" aria-label="Register for this event" data-slot="register-bar" className="flex items-center gap-3 border-t border-hairline bg-surface px-4 py-2.5 text-ink">
        <div className="min-w-0 flex-1">
          {price && <p className="text-base leading-tight font-bold tabular-nums">{price}</p>}
          <p className="text-sm leading-tight text-ink-muted">{spots}</p>
        </div>
        <Button asChild variant="commit" className="min-h-11 px-5 text-base">
          <a href={`#${cardId}`} onClick={toCard}>{label}</a>
        </Button>
      </div>
    </DockBar>
  )
}
