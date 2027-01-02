// src/components/home/HomeHero.tsx
//
// The homepage hero: one still block on the navy ground, chosen by the
// calendar (domain/events/homeHero.ts). Nothing moves or advances, and every
// rung has exactly one primary action. A partner event never gets a Register
// button or a count. In the quiet and clubs rungs the three doors sit inside
// the hero and the doors band below is left out.
import { ORGANIZER_SITE_WORDS } from '@/lib/eventRowWords'
import { isLcaOrganizer } from '@domain/events/lcaListing'
import { cloneElement, isValidElement, useMemo, useState, type ReactElement, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DateBlock } from '@/components/DateBlock'
import { DoorsHero as Doors } from '@/components/home/DoorsHero'
import { eventDates, eventLink, eventPageLink, placeLine, spotsLine } from '@/components/home/eventWords'
import {
  calendarSummary, countdownWords, dateRangeWords, daysAwayOf, nextUpcoming, nextUpEvent, nextUpKind, shortDayWords, sideEventsOf, weekdayRangeWords,
  type HeroPick,
} from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { HomeHeroSearch } from '@/components/search/HomeSearchBand'
import { chipAddress, visibleChips } from '@/components/home/topChips'
import { LIGHTER_CHIPS, goNearMe, lighterOn } from '@/components/home/lighterData'
import { ONCE_WORDS, onceOn, sameWeekendRows, tournamentSideOn } from '@/components/home/homeOnceData'
import { LiveTrustLine, TrustLine } from '@/components/home/TrustLine'; import { useLiveFigures } from '@/components/home/useLiveFigures'; import { PhoneStrip } from '@/components/home/PhoneStrip'; import { WideStrip, type StripNext } from '@/components/home/WideStrip'; import type { TrustSideData } from '@/components/home/useTrustChoice'; import type { TrustFigures } from '@/components/home/trustFigures'
import { GOLD_ON_PHOTO, HEADING_FONT, LINE_ON_PHOTO, SOFT_ON_PHOTO, hairline } from '@/components/home/topStyle'
import { ResponsiveImage } from '@/components/ResponsiveImage'; import { SitePhotoImage } from '@/components/SitePhotoImage'; import { HERO_PICTURE_SIZES } from '@domain/events/heroPicture'; import { useSitePhoto } from '@/lib/sitePhotos'; import { coverGradient, safeScrim } from '@domain/settings/sitePhotos'; import { HERO_FADE_CLEAR_ABOVE, HERO_FADE_RGB_DARK, HERO_FADE_RGB_LIGHT, HERO_LOOK_FADE_STOPS, HERO_LOOK_PHOTO_SHADE_STOPS, HERO_LOOK_SHADE_STOPS, HERO_PHOTO_SHADE_STOPS, HERO_SHADE_STOPS, tabletShadeFor, HERO_LOOK_ALONE_PHOTO, HERO_LOOK_TABLET_SHADE,  chipSpan, HERO_BADGE_STYLE, HERO_LOOK_FADE_DARK, HERO_LOOK_FADE_LIGHT, HERO_LOOK_PHOTO_SHADE, HERO_LOOK_PANEL_PHONE, HERO_LOOK_HEADLINE_BLOCK, HERO_LOOK_BAND, HERO_LOOK_HEADING, HERO_LOOK_SHADE, HERO_LOOK_WORDS, HERO_PHOTO_BAND, HERO_PHOTO_POSITION, HERO_PHOTO_SHADE } from '@/components/home/heroLook'
import heroAvif640 from '@/assets/generated/LCA_Slide_3-640.avif'
import heroAvif1024 from '@/assets/generated/LCA_Slide_3-1024.avif'
import heroWebp640 from '@/assets/generated/LCA_Slide_3-640.webp'
import heroWebp1024 from '@/assets/generated/LCA_Slide_3-1024.webp'
import { ACTION_SIZE } from '@/lib/brand'
import { FEATURES } from '@/lib/features'
import { navEntry } from '@/lib/nav'
import { useSponsors } from '@/lib/siteSettings'
import type { PublicSponsors } from '@domain/settings/sponsors'
import { SponsorPanel } from '@/components/home/SponsorPanel'
import { cn } from '@/lib/utils'

/** The hero holds this height while the feed loads, so nothing below it moves. */
export const HERO_MIN_HEIGHT = 'min-h-[19rem] sm:min-h-[16rem]'

const shell = 'border-b-[3px] border-lca-gold bg-brand-navy px-4 py-10 text-white sm:px-6 sm:py-14'

export function HomeHeroSkeleton() {
  return <div aria-hidden="true" className={cn(shell, HERO_MIN_HEIGHT)} data-slot="home-hero-skeleton" />
}

/** A tag on the navy ground: words in an outline, never colour alone. */
function HeroTag({ gold = false, children }: { gold?: boolean; children: ReactNode }) {
  return (
    <span className={cn('rounded-full border px-2.5 py-0.5 text-xs font-medium', gold ? 'border-lca-gold text-white' : 'border-white/40 text-white')}>
      {children}
    </span>
  )
}

const EYEBROW: Record<string, string> = {
  eventDay: 'Happening now',
  lastCall: 'Last call to register',
  register: 'Registration is open',
  announced: 'Coming up',
}

function EventHero({ pick }: { pick: HeroPick<UnifiedTournament> }) {
  const e = pick.event!
  const link = eventLink(e)
  const partner = e.source !== 'lca'
  const eyebrow: string = partner ? ((pick.daysAway ?? 99) <= 7 ? 'This weekend in Louisiana' : 'Coming up in Louisiana') : (EYEBROW[pick.mode] ?? 'Coming up')
  const spots = spotsLine(e)
  const place = placeLine(e)
  const open = pick.registration === 'open'
  const primary = partner
    ? 'See the event details'
    : open && pick.mode !== 'eventDay' ? 'Register now' : pick.mode === 'eventDay' ? 'See the event' : 'See the event details'

  return (
    <div className={cn('mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:gap-8', HERO_MIN_HEIGHT)}>
      <DateBlock value={e.start_date.slice(0, 10)} endValue={e.end_date?.slice(0, 10)} className="self-start sm:size-24" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold uppercase tracking-wider text-gold-on-dark-badge">{eyebrow}</p>
          {pick.mode === 'eventDay' && <HeroTag gold>Today</HeroTag>}
          {!partner && pick.registration === 'full' && <HeroTag>Event full</HeroTag>}
          {!partner && pick.registration === 'closed' && pick.mode !== 'eventDay' && <HeroTag>Registration closed</HeroTag>}
          <HeroTag gold={!partner}>{nextUpKind(e)}</HeroTag>
        </div>
        <h1 className="mt-3 text-balance text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{e.name}</h1>
        <p className="mt-2 text-base text-white/80">{eventDates(e)}{place ? ` · ${place}` : ''}</p>
        {spots && <p className="mt-1 text-sm text-white/70">{spots}</p>}
        {partner && <p className="mt-1 text-sm text-white/70">{isLcaOrganizer(e.organizer) && !e.link ? 'Register by email' : ORGANIZER_SITE_WORDS}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          {link && (
            <Button asChild variant="gold" size="lg" className={ACTION_SIZE}>
              {link.external ? (
                <a href={link.href} target="_blank" rel="noopener noreferrer">{primary}<ArrowUpRight aria-hidden="true" className="size-4" /><span className="sr-only"> (opens in a new tab)</span></a>
              ) : (
                <Link to={link.href}>{primary}</Link>
              )}
            </Button>
          )}
          <Link to="/tournaments" className="inline-flex min-h-11 items-center text-sm font-medium text-white underline-offset-4 hover:underline">All tournaments</Link>
        </div>
      </div>
    </div>
  )
}

function DoorsHero({ mode }: { mode: 'quiet' | 'clubs' }) {
  const quiet = mode === 'quiet'
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-balance text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Play. Compete. Connect.</h1>
      <p className="mt-3 max-w-xl text-base text-white/80">
        {quiet ? 'No tournament starts in the next few weeks. Clubs meet all year, so there is always a game to find.' : 'Tournaments, scholastic programs and clubs across Louisiana.'}
      </p>
      <div className="mt-6">
        <Button asChild variant="gold" size="lg" className={ACTION_SIZE}>
          <Link to={quiet ? '/tournaments' : '/clubs'}>{quiet ? 'See upcoming tournaments' : 'Find a club'}</Link>
        </Button>
      </div>
      <Doors />
    </div>
  )
}

// ── The new top section (build spec 5.2), behind homeTopV2 ──────────────────

/**
 * The least height of the Glass panel in every state (loading, error, empty and
 * with an event), 376 pixels: the height of the panel with an event and its
 * side events, so the heading and the search beside it do not move when the
 * calendar arrives.
 */
const PANEL_MIN_HEIGHT = 'min-h-[23.5rem]'
/** The lighter homepage's panel has no side events and holds 300 px in every state: the height of the left column while its fonts load (the line under the headline on two lines), so the page below does not move when they arrive. */
const PANEL_MIN_HEIGHT_LIGHTER = 'min-h-[18.75rem]'

/** The side events show at most this many rows. */
const SIDE_EVENT_ROWS = 3

const PANEL_BUTTON = 'inline-flex min-h-11 items-center justify-center rounded-[10px] px-[17px] py-[11px] text-sm font-semibold'
/** The gold button's colours (gold ground, navy words), as style: they are fixed on the photo in both looks. */
const PANEL_BUTTON_STYLE = { background: '#C8A94A', color: '#1A2744' } as const

/** Whether the calendar is still loading, could not be loaded, or is in. */
export type CalendarState = 'loading' | 'error' | 'ready'

/** A side event's name, linked to its page. */
function SideName({ e }: { e: UnifiedTournament }) {
  const link = eventPageLink(e)
  if (!link || link.external) return <span className="min-w-0">{e.name}</span>
  return <Link to={link.href} className="-my-2 inline-flex min-h-11 min-w-0 items-center underline underline-offset-4">{e.name}</Link>
}

function GlassPanel({ events, event, now, calendar = 'ready', lighter = false, sponsors = null, random, tight = false, cover }: { cover?: number; tight?: boolean; events: readonly UnifiedTournament[] | undefined; event: UnifiedTournament | null; now: number; calendar?: CalendarState; lighter?: boolean; sponsors?: PublicSponsors | null; random?: () => number }) {
  const tournaments = navEntry('tournaments').href ?? ''
  const summary = useMemo(() => calendarSummary(events, now), [events, now])
  const panelClass = cn('rounded-2xl p-[22px] text-white', lighter ? PANEL_MIN_HEIGHT_LIGHTER : PANEL_MIN_HEIGHT, tight && HERO_LOOK_PANEL_PHONE)
  const titleSize = lighter ? 'text-xl' : 'text-[23px]'
  const glass = { background: `rgba(13,19,34,${Math.max(0.55, cover ?? 0)})`, backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', border: hairline(0.2) }

  if (calendar === 'loading') {
    // The panel holds the height of the panel with an event in it while the calendar comes, so nothing around it moves when the event arrives.
    return (
      <div data-slot="glass-panel" data-ring-ground="navy" aria-busy="true" className={panelClass} style={glass}>
        <p className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: GOLD_ON_PHOTO }}>Next up</p>
        <p role="status" className={cn('mt-3 text-sm', FEATURES.loadingShapes && 'sr-only')} style={{ color: LINE_ON_PHOTO }}>Loading the calendar…</p>
        {FEATURES.loadingShapes && (
          <div aria-hidden="true" className="mt-4 space-y-3">
            {['h-5 w-3/4', 'h-3 w-1/2', 'h-3 w-2/3'].map((size) => <span key={size} data-loading-bar="navy" className={cn('block rounded', size)} />)}
            <span data-loading-bar="navy" className="block h-11 w-40 rounded-[10px]" />
          </div>
        )}
      </div>
    )
  }
  if (calendar === 'error') {
    return (
      <div data-slot="glass-panel" data-ring-ground="navy" className={panelClass} style={glass}>
        <p className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: GOLD_ON_PHOTO }}>Next up</p>
        <h2 className={cn('mt-3', titleSize)} style={HEADING_FONT}>The calendar could not be loaded.</h2>
        <p className="mt-2 text-sm" style={{ color: LINE_ON_PHOTO }}>Try again in a moment, or open the full list of tournaments.</p>
        <div className="mt-5">
          <Link to={tournaments} className={PANEL_BUTTON} style={PANEL_BUTTON_STYLE}>All tournaments</Link>
        </div>
      </div>
    )
  }
  if (!event) {
    return (
      <div data-slot="glass-panel" data-ring-ground="navy" className={panelClass} style={glass}>
        <p className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: GOLD_ON_PHOTO }}>Next up</p>
        <h2 className={cn('mt-3', titleSize)} style={HEADING_FONT}>Nothing on the calendar right now.</h2>
        <p className="mt-2 text-sm" style={{ color: LINE_ON_PHOTO }}>Clubs meet all year, so there is always a game to find.</p>
        <div className="mt-5">
          <Link to={navEntry('clubs').href ?? ''} className={PANEL_BUTTON} style={PANEL_BUTTON_STYLE}>Find a club</Link>
        </div>
      </div>
    )
  }

  const start = event.start_date.slice(0, 10)
  const end = event.end_date?.slice(0, 10)
  const link = eventPageLink(event)
  const countdown = countdownWords(daysAwayOf(event, now))
  // homeOnce: the lighter card lists up to two more events from the same weekend and place under its button, unless a sponsor
  // panel is showing at the top (then the card is as it was).
  const once = lighter && tournamentSideOn(sponsors)
  const sides = once ? sameWeekendRows(event, events ?? [], now) : lighter ? [] : sideEventsOf(event, events ?? [], now).slice(0, SIDE_EVENT_ROWS)
  // With "Same weekend" rows the card is a little tighter from 901 px, where it sits beside the headline column, so that it is no
  // taller than that column and the section keeps its height whether or not the calendar has side events.
  const rows = once && sides.length > 0
  const place = event.city ?? ''
  const kind = nextUpKind(event)
  const line = [weekdayRangeWords(start, end), place, kind].filter(Boolean).join(' · ')
  const allText = summary.count > 0 ? `All ${summary.count} events →` : 'All events →'

  const card = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: GOLD_ON_PHOTO }}>Next up</p>
        {countdown && (
          <span
            data-slot="countdown"
            className="rounded-full px-2.5 py-0.5 text-xs font-medium"
            style={HERO_BADGE_STYLE}
          >
            {countdown}
          </span>
        )}
      </div>
      <p className={cn('mt-3.5 text-[36px] leading-none font-bold tracking-[-0.03em] tabular-nums', tight && 'max-[600px]:mt-3 max-[600px]:text-[30px]', rows && 'min-[901px]:mt-3')}>
        <span aria-hidden="true">{dateRangeWords(start, end)}</span>
        <span className="sr-only">{eventDates(event)}</span>
      </p>
      <h2 className={cn('mt-2.5', titleSize, tight && 'max-[600px]:mt-2', rows && 'min-[901px]:mt-2')} style={{ ...HEADING_FONT, color: '#FFFFFF' }}>{event.name}</h2>
      <p className={cn('mt-1.5 text-sm', rows && 'min-[901px]:mt-1')} style={{ color: LINE_ON_PHOTO }}>{line}</p>
      {!once && sides.length > 0 && (
        <div className="mt-[18px]">
          <p id="home-side-events" className="text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: '#AAB4C8' }}>Also that weekend</p>
          <ul aria-labelledby="home-side-events" className="mt-1.5 m-0 list-none p-0 text-sm" style={{ color: LINE_ON_PHOTO }}>
            {sides.map((e, i) => (
              <li key={e.id} className="flex items-baseline justify-between gap-3 py-2" style={i > 0 ? { borderTop: hairline(0.15) } : undefined}>
                <span className="min-w-0">{e.name}</span>
                <span className="flex-none tabular-nums">{shortDayWords(e.start_date.slice(0, 10))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className={cn('mt-5 flex flex-wrap items-center gap-x-5 gap-y-2', tight && 'max-[600px]:mt-4', rows && 'min-[901px]:mt-4')}>
        {link?.external ? (
          <a href={link.href} target="_blank" rel="noopener noreferrer" className={PANEL_BUTTON} style={PANEL_BUTTON_STYLE}>
            See the event<ArrowUpRight aria-hidden="true" className="ml-1 size-4" /><span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <Link to={link?.href ?? tournaments} className={PANEL_BUTTON} style={PANEL_BUTTON_STYLE}>See the event</Link>
        )}
        {!lighter && (
          <Link to={tournaments} className="inline-flex min-h-11 items-center text-sm font-semibold" style={{ color: GOLD_ON_PHOTO }}>
            {allText}
          </Link>
        )}
      </div>
      {once && sides.length > 0 && (
        <div data-slot="same-weekend" className="mt-5 pt-3.5 min-[901px]:mt-3.5 min-[901px]:pt-2.5" style={{ borderTop: hairline(0.15) }}>
          <p id="home-same-weekend" className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: LINE_ON_PHOTO }}>{ONCE_WORDS.sameWeekend}</p>
          <ul aria-labelledby="home-same-weekend" className="m-0 mt-1 list-none p-0 text-sm min-[901px]:mt-0" style={{ color: '#FFFFFF' }}>
            {sides.map((e, i) => (
              <li key={e.id} className="flex items-baseline justify-between gap-3 py-2 min-[901px]:py-1" style={i > 0 ? { borderTop: hairline(0.15) } : undefined}>
                <SideName e={e} />
                <span className="flex-none tabular-nums">{shortDayWords(e.start_date.slice(0, 10))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )

  // With at least one active sponsor the panel takes turns between the event card and each sponsor (sponsors); with none it is the event card alone, as it always was.
  if (sponsors && sponsors.items.length > 0) return <SponsorPanel sponsors={sponsors} eventCard={card} className={panelClass} style={glass} titleSize={titleSize} random={random} tight={tight} />
  return (
    <div data-slot="glass-panel" data-ring-ground="navy" className={panelClass} style={glass}>
      {card}
    </div>
  )
}

export interface HomeTopProps {
  pick: HeroPick<UnifiedTournament>
  /** The feed the page already has: the status line, the side events and "All N events" read it. Without it they are left out. */
  events?: readonly UnifiedTournament[]
  /** The trust line, drawn on the bottom of the photo. */
  trust?: ReactNode
  /** The moment the page reads as now; the page's own clock when omitted. */
  now?: number
  /** Where the calendar is: the section draws at once, and its panel says so while the calendar loads or when it could not be had. */
  calendar?: CalendarState
  /** The lighter homepage's top: no status line, three chips, no side events in the panel, one size of words more. */
  lighter?: boolean
  /** heroLook: the Community and energetic words, type, photo and buttons. */
  look?: boolean
  /** Only for looking at a trust strip rule (?trustRule=1 to 4), read from the page's address while heroLook is on. */
  trustRule?: 1 | 2 | 3 | 4
  /** heroPhoto: the lighter photo treatment, and the clear band above the words on a phone. */
  photo?: boolean
  /** The active sponsors, for a test or a fixture; the page reads them from the site settings when omitted (sponsors). */
  sponsors?: PublicSponsors | null
  /** The random source for the sponsor a still panel opens on; a test gives its own. */
  sponsorRandom?: () => number
}

/**
 * The top of the homepage: the photo with its gradient, the status line, the
 * headline, the search box, the chips and the Glass panel for the next event,
 * in two columns from 901 px and one column under it. Free of switches: the
 * switches are read by HomeHero below.
 */
export function HomeTopV2({ pick, events, trust, now: given, calendar = 'ready', lighter = false, look = false, photo = false, trustRule, sponsors: sponsorsGiven, sponsorRandom }: HomeTopProps) {
  const read = useSponsors()
  const sponsors = sponsorsGiven === undefined ? read : sponsorsGiven
  // A photo an admin chose for the top (sitePhotos), or null: the built-in photo below, as it always was.
  const site = useSitePhoto('homeTop')
  const cover = site ? safeScrim(site.scrim) : undefined
  const bandPx = photo ? (look ? HERO_LOOK_BAND : HERO_PHOTO_BAND) : HERO_LOOK_BAND
  // The page's clock is read once, when the section first draws; a test gives its own.
  const [now] = useState(() => given ?? Date.now())
  const navigate = useNavigate()
  // LCA's own next event leads the card; an outside event stays only when it is the one to show.
  const event = nextUpEvent(pick.event ?? nextUpcoming(events, now), events, now)
  const summary = calendarSummary(events, now)
  const counted = summary.count === 1 ? '1 event' : `${summary.count} events`
  const status =
    !lighter && calendar === 'ready' && summary.count > 0 && summary.nextDay
      ? { wide: `${counted} on the calendar · next one ${shortDayWords(summary.nextDay)}`, phone: `${counted} · next one ${shortDayWords(summary.nextDay)}` }
      : null
  const headline = (
          <h1 className={cn(lighter ? 'mt-0' : 'mt-3.5', 'mb-3 text-[34px] text-white min-[601px]:text-[44px] min-[901px]:text-[52px]', look && 'max-[600px]:mb-0 max-[600px]:text-[34px] max-[600px]:!leading-[1.04] max-[600px]:!font-black min-[901px]:mb-5')} style={look ? HERO_LOOK_HEADING : HEADING_FONT}>
            {look ? <HeroTitleWords /> : 'Find your next game in Louisiana.'}
          </h1>
  )
  const line = (
          <p className={cn('min-h-[3em] max-w-[46ch] leading-normal', lighter ? 'text-base' : 'text-[17px]', look && 'min-[601px]:max-w-[56ch] max-[600px]:hidden')} style={{ color: SOFT_ON_PHOTO }}>
            {look ? HERO_LOOK_WORDS.line : <>Tournaments, clubs and scholastic chess across Louisiana.</>}
          </p>
  )
  const once = lighter && onceOn()
  const search = <HomeHeroSearch round={look} />
  const chips = (
          <nav aria-label="Find tournaments" data-slot="home-top-chips">
            {/* From 601 pixels the chips are inline, so text-wrap: balance spreads them over the rows that wrap needs, never leaving the last one alone; on a phone they scroll on one row. */}
            <ul className={look ? 'm-0 mt-2 min-[901px]:mt-4 list-none p-0 leading-none [text-wrap:balance] max-[600px]:-mx-4 max-[600px]:flex max-[600px]:gap-x-2 max-[600px]:overflow-x-auto max-[600px]:px-4 max-[600px]:pb-1' : 'm-0 mt-2 list-none p-0 leading-none [text-wrap:balance] max-[600px]:-mx-4 max-[600px]:flex max-[600px]:gap-x-2 max-[600px]:overflow-x-auto max-[600px]:px-4 max-[600px]:pb-1'}>
              {lighter ? LIGHTER_CHIPS.map((chip) => (
                <li key={chip.label} className="mr-2 inline-block align-top max-[600px]:mr-0 max-[600px]:flex-none">
                  {'near' in chip ? (
                    <button type="button" aria-label={once ? undefined : `${chip.label}, clubs near you`} onClick={() => goNearMe(navigate)} className={look ? 'inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold text-white' : 'inline-flex min-h-11 items-center whitespace-nowrap text-sm font-medium text-white'} style={{ color: '#FFFFFF' }}>
                      <span className={chipSpan(look)} style={{ border: hairline(0.4) }}>{once ? ONCE_WORDS.nearMe : chip.label}</span>
                    </button>
                  ) : (
                    <Link to={chipAddress(chip.filters)} className={look ? 'inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold text-white' : 'inline-flex min-h-11 items-center whitespace-nowrap text-sm font-medium text-white'} style={{ color: '#FFFFFF' }}>
                      <span className={chipSpan(look)} style={{ border: hairline(0.4) }}>{chip.label}</span>
                    </Link>
                  )}
                </li>
              )) : visibleChips().map((chip) => (
                <li key={chip.label} className="mr-2 inline-block align-top max-[600px]:mr-0 max-[600px]:flex-none">
                  {/* The link is 44 pixels tall for a finger; the chip is drawn inside it at the design's height. */}
                  <Link to={chipAddress(chip.filters)} className={look ? 'inline-flex min-h-11 items-center whitespace-nowrap text-[13px] font-semibold text-white' : 'inline-flex min-h-11 items-center whitespace-nowrap text-[13px] font-medium text-white'} style={{ color: '#FFFFFF' }}>
                    <span className={chipSpan(look)} style={{ border: hairline(0.4) }}>{chip.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
  )
  return (
    <section aria-label="Find your next game" data-slot="home-top" data-hero-mode={pick.mode} className="relative isolate overflow-hidden text-white">
      <div aria-hidden="true" className="absolute inset-0 -z-30 dark:hidden" style={{ background: '#0D1322' }} />
      <div aria-hidden="true" className="absolute inset-0 -z-30 hidden dark:block" style={{ background: '#0B0E15' }} />
      {/* The hall photo (slide 3, 2048 by 1536) in the 640 and 1024 pixel files, AVIF first and WebP after; it fills the section, which is never wider than the window, so the sizes are the window's width. It is the page's first picture: eager and fetched ahead of the rest. */}
      {site ? (
        <SitePhotoImage
          photo={site}
          sizes={HERO_PICTURE_SIZES}
          decorative
          priority
          className={photo || look ? 'absolute inset-0 -z-20 size-full object-cover max-[600px]:bottom-auto max-[600px]:h-[var(--hero-photo-band)]' : 'absolute inset-0 -z-20 size-full object-cover'}
          style={{ ['--hero-photo-band' as string]: `${bandPx}px` }}
        />
      ) : (
        <ResponsiveImage
          avif={[{ src: heroAvif640, width: 640 }, { src: heroAvif1024, width: 1024 }]}
          webp={[{ src: heroWebp640, width: 640 }, { src: heroWebp1024, width: 1024 }]}
          fallback={heroWebp1024}
          width={2048}
          height={1536}
          sizes={HERO_PICTURE_SIZES}
          alt=""
          priority
          className={photo ? 'absolute inset-0 -z-20 size-full object-cover max-[600px]:bottom-auto max-[600px]:h-[var(--hero-photo-band)]' : look ? `absolute inset-0 -z-20 size-full object-cover max-[600px]:bottom-auto max-[600px]:h-[var(--hero-photo-band)] ${HERO_LOOK_ALONE_PHOTO}` : 'absolute inset-0 -z-20 size-full object-cover'}
          style={photo ? { objectPosition: HERO_PHOTO_POSITION, ['--hero-photo-band' as string]: `${look ? HERO_LOOK_BAND : HERO_PHOTO_BAND}px` } : look ? { ['--hero-photo-band' as string]: `${HERO_LOOK_BAND}px` } : { filter: 'brightness(0.6) saturate(0.85)' }}
        />
      )}
      <div aria-hidden="true" className={look ? 'absolute inset-0 -z-10 max-[900.5px]:hidden' : photo ? 'absolute inset-0 -z-10 max-[600px]:hidden' : 'absolute inset-0 -z-10'} style={{ background: site ? coverGradient(90, (photo ? (look ? HERO_LOOK_PHOTO_SHADE_STOPS : HERO_PHOTO_SHADE_STOPS) : look ? HERO_LOOK_SHADE_STOPS : HERO_SHADE_STOPS), site.scrim) : photo ? (look ? HERO_LOOK_PHOTO_SHADE : HERO_PHOTO_SHADE) : look ? HERO_LOOK_SHADE : 'linear-gradient(90deg, rgba(13,19,34,0.93), rgba(13,19,34,0.4))' }} />
      {/* From 601 to 900 pixels the words fill the width over the whole photo, so heroLook shades it evenly there. */}
      {look && <div aria-hidden="true" className="absolute inset-0 -z-10 hidden min-[601px]:max-[900.5px]:block" style={{ background: cover !== undefined ? tabletShadeFor(cover) : HERO_LOOK_TABLET_SHADE }} />}
      {/* On a phone with heroLook the photo is a band behind the headline that fades into the ground: the veil ends in the light ground's navy, or the dark ground's, so no edge shows in either look. */}
      {look && <div aria-hidden="true" data-slot="hero-fade" className="absolute inset-x-0 top-0 -z-10 h-[var(--hero-photo-band)] min-[601px]:hidden dark:hidden" style={{ ['--hero-photo-band' as string]: `${HERO_LOOK_BAND}px`, background: site ? coverGradient(180, HERO_LOOK_FADE_STOPS, site.scrim, { rgb: HERO_FADE_RGB_LIGHT, keepBefore: HERO_FADE_CLEAR_ABOVE }) : HERO_LOOK_FADE_LIGHT }} />}
      {look && <div aria-hidden="true" data-slot="hero-fade" className="absolute inset-x-0 top-0 -z-10 hidden h-[var(--hero-photo-band)] dark:block min-[601px]:dark:hidden" style={{ ['--hero-photo-band' as string]: `${HERO_LOOK_BAND}px`, background: site ? coverGradient(180, HERO_LOOK_FADE_STOPS, site.scrim, { rgb: HERO_FADE_RGB_DARK, keepBefore: HERO_FADE_CLEAR_ABOVE }) : HERO_LOOK_FADE_DARK }} />}
      <div className={cn('mx-auto grid w-full max-w-[1200px] items-center gap-7 px-4 py-7 min-[601px]:gap-8 min-[601px]:px-7 min-[601px]:py-10 min-[901px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] min-[901px]:gap-10 min-[901px]:px-10 min-[901px]:py-[60px]', photo && !look && 'max-[600px]:pt-[calc(var(--hero-photo-band)+28px)]', look && 'min-[901px]:py-[65px]')} style={photo && !look ? { ['--hero-photo-band' as string]: `${HERO_PHOTO_BAND}px` } : undefined}>
        <div className="min-w-0">
          {/* The status line's place is kept while the calendar loads and when it has nothing to say, so the heading under it does not move when the line arrives. */}
          {lighter ? null : status ? (
            <p className="flex items-center gap-2 text-sm font-medium" style={{ color: SOFT_ON_PHOTO }}>
              <span aria-hidden="true" className="size-2 flex-none rounded-full" style={{ background: '#C8A94A' }} />
              {/* A phone has its own shorter words, so the line keeps to the one row its place holds. */}
              <span className="max-[600px]:hidden">{status.wide}</span>
              <span className="min-[601px]:hidden">{status.phone}</span>
            </p>
          ) : (
            <p aria-hidden="true" data-slot="status-place" className="invisible text-sm font-medium">&nbsp;</p>
          )}
          {look ? <div className={HERO_LOOK_HEADLINE_BLOCK}>{lighter && AFFILIATE_LINE}{headline}{line}</div> : <>{lighter && AFFILIATE_LINE}{headline}{line}</>}
          {search}{chips}
        </div>
        <GlassPanel events={events} event={event} now={now} calendar={calendar} lighter={lighter} sponsors={sponsors} random={sponsorRandom} tight={look} cover={cover} />
      </div>
      {isValidElement(trust) && (lighter || look || cover !== undefined) ? cloneElement(trust as ReactElement<{ side?: TrustSideData; next?: StripNext; cover?: number }>, { ...(lighter ? { next: { events, featured: event, now, calendar, sponsored: Boolean(sponsors && sponsors.items.length > 0) } } : look ? { side: { events, featured: event, now, force: trustRule } } : {}), ...(cover !== undefined ? { cover } : {}) }) : trust}
    </section>
  )
}

/** The trust strip rule named in the address (?trustRule=1 to 4), and only while heroLook is on, so the page as it ships never reads it. */
function trustRuleOption(): 1 | 2 | 3 | 4 | undefined {
  if (!FEATURES.heroLook || typeof window === 'undefined') return undefined
  const v = new URLSearchParams(window.location.search).get('trustRule')
  return v === '1' ? 1 : v === '2' ? 2 : v === '3' ? 3 : v === '4' ? 4 : undefined
}

/** Who the association is, above the lighter homepage's headline. The founding year is in the strip below. */
const AFFILIATE_LINE = (
  <p data-slot="affiliate-line" className="m-0 mb-2 text-[12.5px] font-bold uppercase leading-snug tracking-[0.08em] min-[601px]:text-sm" style={{ color: GOLD_ON_PHOTO }}>
    US Chess state affiliate
  </p>
)

/** The lighter homepage's strip: the phone's under 601 pixels, the wide one from there, one set of figures for both. */
function LighterStrip({ figures, next, cover }: { figures: TrustFigures; next?: StripNext; cover?: number }) {
  return <><PhoneStrip figures={figures} cover={cover} /><WideStrip figures={figures} next={next} cover={cover} /></>
}

/** The lighter homepage's strip with the figures read here, for a page that does not hand them over. */
function LiveLighterStrip({ next, cover }: { next?: StripNext; cover?: number }) {
  return <LighterStrip figures={useLiveFigures()} next={next} cover={cover} />
}

/** The headline's words for heroLook. On a phone it breaks into three short lines, "Your next game" / "is closer than" / "you think."; from 601 pixels it is one block of words, as the words read. */
function HeroTitleWords() {
  return <><span className="max-[600px]:block">Your next game</span> <span className="max-[600px]:block">is closer than</span> <span className="max-[600px]:block">you think.</span></>
}

/**
 * The hero. With homeTopV2 on, the new top section; the trust line on its photo reads `figures` when the page
 * hands it the lists it has already loaded, and fetches its own when it does not.
 */
export function HomeHero({ pick, events, figures, calendar }: { pick: HeroPick<UnifiedTournament>; events?: readonly UnifiedTournament[]; figures?: TrustFigures; calendar?: CalendarState }) {
  if (FEATURES.homeTopV2) {
    const lighter = lighterOn()
    return <HomeTopV2 pick={pick} events={events} calendar={calendar} lighter={lighter} look={FEATURES.heroLook} photo={FEATURES.heroPhoto} trustRule={trustRuleOption()} trust={!FEATURES.homeTrustLine ? undefined : lighter ? (figures ? <LighterStrip figures={figures} /> : <LiveLighterStrip />) : figures ? <TrustLine figures={figures} /> : <LiveTrustLine />} />
  }
  const doorsInHero = pick.mode === 'quiet' || pick.mode === 'clubs'
  return (
    <section aria-label="Next at LCA" data-hero-mode={pick.mode} className={shell}>
      {doorsInHero ? <DoorsHero mode={pick.mode as 'quiet' | 'clubs'} /> : <EventHero pick={pick} />}
    </section>
  )
}
