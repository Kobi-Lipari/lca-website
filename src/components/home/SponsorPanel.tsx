// src/components/home/SponsorPanel.tsx
//
// The home page's "Next up" panel while sponsors are on (sponsors): the next event card and one card for each active
// sponsor, which take turns (the timing and the rules are in ./useSponsorRotation). Drawn only when at least one
// sponsor is active; with none, HomeHero draws the event card alone, as it always has.
//
// - The panel is a labelled carousel region. The cards sit in one grid cell, one on top of another, so the panel is as
//   tall as the tallest card and never changes height when a card changes; the cards not showing are hidden from
//   everyone (no tab stop, no screen reader, no click). The change is a short fade.
// - A Pause or Play button (44 pixels) and one small tab for each card sit under the cards. Picking a card by hand
//   stops the rotation; Play starts it again.
// - For a visitor who asks for less motion nothing ever moves: the panel opens on one sponsor, picked at random once when
//   it first draws, has no Pause or Play button, and the tabs still let the visitor choose the event card by hand.
// - A sponsor's name and link are the sponsor's own words from Site settings; nothing is said about the sponsor beyond
//   them, and the label says plainly that this is a sponsor.
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowUpRight, Pause, Play } from 'lucide-react'
import type { PublicSponsor, PublicSponsors } from '@domain/settings/sponsors'
import { GOLD_ON_PHOTO, HEADING_FONT, LINE_ON_PHOTO, hairline } from '@/components/home/topStyle'
import { orderSponsors } from '@/components/home/orderSponsors'
import { usePrefersReducedMotion, useSponsorRotation } from '@/components/home/useSponsorRotation'
import { cn } from '@/lib/utils'

const FADE_MS = 250

/** The sponsor's link, as every one on the site is written: a new tab, and told to search engines that it is a sponsor's. */
export const SPONSOR_LINK_REL = 'sponsored noopener noreferrer'

// The space is written outside the span, so it stays in the link's name whichever way the name is worked out.
const NEW_TAB = <>{' '}<span className="sr-only">(opens in a new tab)</span></>

/**
 * One sponsor's card: a quiet label, the logo on a white tile, the name, an optional line, and "Visit <name>". The whole
 * card is one link target (the link's own area is stretched over the card), so its name is just "Visit <name> (opens in a
 * new tab)". The tile has a fixed height, so a slow picture moves nothing downwards, and it hugs the logo's own width up
 * to a cap (220 px on a phone, 280 px from 640), so a wide shallow logo never makes a long empty white strip and a square
 * logo gets a squarish tile. The logo is contained, never stretched or cropped.
 */
export function SponsorCard({ sponsor, titleSize, tight = false }: { sponsor: PublicSponsor; titleSize: string; tight?: boolean }) {
  return (
    <div
      data-slot="sponsor-card"
      className="relative flex h-full flex-col items-center rounded-xl text-center has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2"
      style={{ outlineColor: '#E2C873' }}
    >
      <p data-slot="sponsor-label" className="text-xs font-medium tracking-[0.04em]" style={{ color: LINE_ON_PHOTO }}>{sponsor.label}</p>
      {/* A white tile, so any logo reads in light and dark. 132 px tall; its width follows the logo, from 132 px up to the caps (the logo's own caps plus 20 px of padding on each side). */}
      <span data-slot="sponsor-logo" className={cn('mt-3 flex h-[132px] min-w-[132px] flex-none items-center justify-center rounded-xl p-5', tight && 'max-[600px]:h-[104px] max-[600px]:min-w-[104px] max-[600px]:p-3')} style={{ background: '#FFFFFF' }}>
        <img
          src={sponsor.logo}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          className={cn('h-auto max-h-[92px] w-auto max-w-[180px] object-contain min-[640px]:max-w-[240px]', tight && 'max-[600px]:max-h-[76px]')}
        />
      </span>
      <p className={cn('mt-4', titleSize, tight && 'max-[600px]:mt-2.5')} style={{ ...HEADING_FONT, color: '#FFFFFF' }}>{sponsor.name}</p>
      {sponsor.message && <p className="mt-1.5 text-sm" style={{ color: LINE_ON_PHOTO }}>{sponsor.message}</p>}
      <div className="mt-auto pt-3">
        <a
          href={sponsor.link}
          target="_blank"
          rel={SPONSOR_LINK_REL}
          className="inline-flex min-h-11 items-center text-sm font-semibold outline-none after:absolute after:inset-0 after:content-['']"
          style={{ color: GOLD_ON_PHOTO }}
        >
          Visit {sponsor.name}<ArrowUpRight aria-hidden="true" className="ml-1 size-4" />{NEW_TAB}
        </a>
      </div>
    </div>
  )
}

const fade = (showing: boolean): CSSProperties => ({
  opacity: showing ? 1 : 0,
  visibility: showing ? 'visible' : 'hidden',
  transition: showing ? `opacity ${FADE_MS}ms ease-out` : `opacity ${FADE_MS}ms ease-out, visibility 0s linear ${FADE_MS}ms`,
})

export interface SponsorPanelProps {
  sponsors: PublicSponsors
  /** The event card's contents, as the panel draws them with no sponsor. */
  eventCard: ReactNode
  className: string
  style: CSSProperties
  titleSize: string
  /** heroLook on a phone: the logo tile and the gaps a little smaller. */
  tight?: boolean
  /** The random source for the sponsor a still panel opens on, 0 up to but not including 1; a test gives its own. */
  random?: () => number
}

/**
 * The panel with sponsors: the carousel. For a visitor who asks for less motion it never moves: it opens on one sponsor,
 * picked at random once when the panel first draws (a stable pick for the page view), and has no Pause or Play button; the
 * tabs still let the visitor choose the event card or another sponsor by hand.
 */
export function SponsorPanel({ sponsors: given, eventCard, className, style, titleSize, random = Math.random, tight = false }: SponsorPanelProps) {
  const reduced = usePrefersReducedMotion()
  // The order is chosen once, when the panel first draws: a re-render, the timer and a new copy of the same answer never
  // shuffle again, so a visitor sees one order for the page view.
  const [items] = useState(() => orderSponsors(given.items, given.randomOrder === true, random))
  const sponsors = { ...given, items }
  // Read once, when the panel mounts: a still panel opens on a sponsor chosen by chance; a moving one opens on the event.
  const [firstCard] = useState(() => (reduced ? 1 + Math.min(sponsors.items.length - 1, Math.floor(random() * sponsors.items.length)) : 0))
  const rotation = useSponsorRotation({ firstCard, sponsors: sponsors.items.length, eventSeconds: sponsors.eventSeconds, sponsorSeconds: sponsors.sponsorSeconds, reducedMotion: reduced })
  const id = useId()
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  const total = 1 + sponsors.items.length
  const names = ['the next event', ...sponsors.items.map((s) => `${s.label.toLowerCase()} ${s.name}`)]

  function keys(event: KeyboardEvent<HTMLButtonElement>, at: number) {
    const to = event.key === 'ArrowRight' ? (at + 1) % total : event.key === 'ArrowLeft' ? (at + total - 1) % total : event.key === 'Home' ? 0 : event.key === 'End' ? total - 1 : null
    if (to === null) return
    event.preventDefault()
    rotation.pick(to)
    tabs.current[to]?.focus()
  }

  return (
    <div
      data-slot="glass-panel"
      data-ring-ground="navy"
      data-rotating={rotation.rotating ? 'true' : 'false'}
      role="region"
      aria-roledescription="carousel"
      aria-label="Next event and sponsors"
      className={className}
      style={style}
      {...rotation.hold}
    >
      <div aria-live={rotation.live} data-slot="panel-cards" className="grid">
        {[0, ...sponsors.items.map((_, i) => i + 1)].map((n) => {
          const showing = n === rotation.index
          return (
            <div
              key={n}
              id={`${id}-card-${n}`}
              role="tabpanel"
              aria-roledescription="slide"
              aria-label={`${n + 1} of ${total}: ${names[n]}`}
              aria-hidden={showing ? undefined : true}
              inert={!showing}
              data-card={n === 0 ? 'event' : 'sponsor'}
              data-showing={showing ? 'true' : 'false'}
              className="min-w-0 motion-reduce:!transition-none"
              style={{ gridArea: '1 / 1', ...fade(showing) }}
            >
              {n === 0 ? eventCard : <SponsorCard sponsor={sponsors.items[n - 1]} titleSize={titleSize} tight={tight} />}
            </div>
          )
        })}
      </div>
      <div data-slot="panel-controls" className={cn('mt-4 flex flex-wrap items-center justify-between gap-x-3', tight && 'max-[600px]:mt-2')} style={{ borderTop: hairline(0.15) }}>
        {!reduced && <button
          type="button"
          onClick={rotation.stopped ? rotation.play : rotation.pause}
          className="inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-[10px] pr-2 text-sm font-semibold"
          style={{ color: '#FFFFFF' }}
        >
          {rotation.stopped ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
          {rotation.stopped ? 'Play' : 'Pause'}
        </button>}
        <div role="tablist" aria-label="Choose a card" className="flex items-center">
          {names.map((name, n) => {
            const showing = n === rotation.index
            return (
              <button
                key={n}
                ref={(el) => { tabs.current[n] = el }}
                type="button"
                role="tab"
                id={`${id}-tab-${n}`}
                aria-selected={showing}
                aria-controls={`${id}-card-${n}`}
                aria-label={`${n + 1} of ${total}: ${name}`}
                tabIndex={showing ? 0 : -1}
                onClick={() => rotation.pick(n)}
                onKeyDown={(event) => keys(event, n)}
                className="inline-flex size-11 items-center justify-center rounded-full"
              >
                <span aria-hidden="true" className="block size-2.5 rounded-full" style={{ background: showing ? '#E2C873' : 'transparent', border: `1.5px solid ${showing ? '#E2C873' : 'rgba(255,255,255,0.7)'}` }} />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
