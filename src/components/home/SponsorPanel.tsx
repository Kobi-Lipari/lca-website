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
// - For a visitor who asks for less motion nothing rotates: the event card shows, with a quiet line under it, "With
//   thanks to" and each sponsor's name as a link.
// - A sponsor's name and link are the sponsor's own words from Site settings; nothing is said about the sponsor beyond
//   them, and the label says plainly that this is a sponsor.
import { useId, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowUpRight, Pause, Play } from 'lucide-react'
import type { PublicSponsor, PublicSponsors } from '@domain/settings/sponsors'
import { GOLD_ON_PHOTO, HEADING_FONT, LINE_ON_PHOTO, hairline } from '@/components/home/topStyle'
import { usePrefersReducedMotion, useSponsorRotation } from '@/components/home/useSponsorRotation'
import { cn } from '@/lib/utils'

const BUTTON = 'inline-flex min-h-11 items-center justify-center rounded-[10px] px-[17px] py-[11px] text-sm font-semibold'
const SPONSOR_BUTTON_STYLE = { background: '#C8A94A', color: '#1A2744' } as const
const FADE_MS = 250

/** The sponsor's link, as every one on the site is written: a new tab, and told to search engines that it is a sponsor's. */
export const SPONSOR_LINK_REL = 'sponsored noopener noreferrer'

// The space is written outside the span, so it stays in the link's name whichever way the name is worked out.
const NEW_TAB = <>{' '}<span className="sr-only">(opens in a new tab)</span></>

/** One sponsor's card. */
export function SponsorCard({ sponsor, titleSize }: { sponsor: PublicSponsor; titleSize: string }) {
  return (
    <div data-slot="sponsor-card" className="flex h-full flex-col">
      <p data-slot="sponsor-label" className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: GOLD_ON_PHOTO }}>{sponsor.label}</p>
      {/* A white tile, so any logo reads in light and dark. The tile is a fixed size, so a slow picture moves nothing. */}
      <span data-slot="sponsor-logo" className="mt-3.5 flex h-[88px] w-[200px] max-w-full flex-none items-center justify-center rounded-lg p-3" style={{ background: '#FFFFFF' }}>
        <img src={sponsor.logo} alt="" decoding="async" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
      </span>
      <p className={cn('mt-3.5', titleSize)} style={{ ...HEADING_FONT, color: '#FFFFFF' }}>{sponsor.name}</p>
      {sponsor.message && <p className="mt-1.5 text-sm" style={{ color: LINE_ON_PHOTO }}>{sponsor.message}</p>}
      <div className="mt-auto pt-5">
        <a href={sponsor.link} target="_blank" rel={SPONSOR_LINK_REL} className={BUTTON} style={SPONSOR_BUTTON_STYLE}>
          Visit {sponsor.name}<ArrowUpRight aria-hidden="true" className="ml-1 size-4" />{NEW_TAB}
        </a>
      </div>
    </div>
  )
}

/** "With thanks to A, B and C", each name a link; for a visitor who asks for less motion. */
export function ThanksLine({ sponsors }: { sponsors: readonly PublicSponsor[] }) {
  return (
    <p data-slot="sponsor-thanks" className="mt-3 text-sm" style={{ color: LINE_ON_PHOTO }}>
      With thanks to{' '}
      {sponsors.map((s, i) => (
        <span key={`${s.name}-${i}`}>
          <a href={s.link} target="_blank" rel={SPONSOR_LINK_REL} className="inline-flex min-h-11 items-center underline underline-offset-2" style={{ color: '#FFFFFF' }}>
            {s.name}{NEW_TAB}
          </a>
          {i < sponsors.length - 2 ? ', ' : i === sponsors.length - 2 ? ' and ' : ''}
        </span>
      ))}
    </p>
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
}

/** The panel with sponsors: the carousel, or for less motion the event card and the thanks line. */
export function SponsorPanel({ sponsors, eventCard, className, style, titleSize }: SponsorPanelProps) {
  const reduced = usePrefersReducedMotion()
  const rotation = useSponsorRotation({ sponsors: sponsors.items.length, eventSeconds: sponsors.eventSeconds, sponsorSeconds: sponsors.sponsorSeconds, reducedMotion: reduced })
  const id = useId()
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  if (reduced) {
    return (
      <div data-slot="glass-panel" data-ring-ground="navy" className={className} style={style}>
        {eventCard}
        <ThanksLine sponsors={sponsors.items} />
      </div>
    )
  }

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
              {n === 0 ? eventCard : <SponsorCard sponsor={sponsors.items[n - 1]} titleSize={titleSize} />}
            </div>
          )
        })}
      </div>
      <div data-slot="panel-controls" className="mt-4 flex flex-wrap items-center justify-between gap-x-3" style={{ borderTop: hairline(0.15) }}>
        <button
          type="button"
          onClick={rotation.stopped ? rotation.play : rotation.pause}
          className="inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-[10px] pr-2 text-sm font-semibold"
          style={{ color: '#FFFFFF' }}
        >
          {rotation.stopped ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
          {rotation.stopped ? 'Play' : 'Pause'}
        </button>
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
