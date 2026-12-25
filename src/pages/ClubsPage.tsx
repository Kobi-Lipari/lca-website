// src/pages/ClubsPage.tsx
import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Calendar, LocateFixed, MapPin, Search, X } from 'lucide-react'

import { getClubs, type ApiClubListItem } from '@/lib/api'
import { PageHero } from '@/components/PageHero'
import { clubColorTint, clubTextColor, clubTextOnDark } from '@/areas/clubs/clubColors'
import { cn } from '@/lib/utils'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { clubLocation, directionsUrl } from '@/areas/clubs/clubMap'
import { LCA } from '@/lib/brand'
import { FEATURES } from '@/lib/features'
import { chromeOn } from '@/lib/nav'
import { REGIONS } from '@/lib/regions'

// ── Constants ─────────────────────────────────────────────────────────────────

/**
 * The map: the Tournaments map's own base map with a pin for each club
 * (decision 120), needing no maps key, fetched once the clubs are drawn.
 */
const ClubSvgMap = lazy(() => import('@/areas/clubs/components/ClubSvgMap'))

const LCA_GOLD = LCA.gold


function abbreviateRegion(region: string): string {
  return region.replace(/\bLouisiana\b/, 'LA')
}

const HERO_STATS = [
  { n: '25+', l: 'clubs statewide' },
  { n: '5', l: 'regions' },
  { n: '300+', l: 'members' },
  { n: '110+', l: 'years of history' },
]

// ── Club logo / initials tile ─────────────────────────────────────────────────

/**
 * Initials for a club with no image. "Chess", "Club" and friends are in
 * almost every name, so including them would make most cards read "CC",
 * dropping them leaves the part that actually identifies the club: Baton
 * Rouge Chess Club becomes BR, Strategic Thoughts NOLA becomes ST.
 */
const FILLER = /^(chess|club|the|of|a|and|association|academy|society|center|centre)$/i

function clubInitials(name: string): string {
  const words = name.split(/[^A-Za-z0-9]+/).filter((w) => w && !FILLER.test(w))
  const source = words.length ? words : name.split(/[^A-Za-z0-9]+/).filter(Boolean)
  if (!source.length) return '?'
  // One significant word takes two letters of itself rather than one, so
  // Bluebonnet and Bunkie do not both come out as "B".
  const letters = source.length === 1 ? source[0].slice(0, 2) : source.slice(0, 2).map((w) => w[0]).join('')
  return letters.toUpperCase()
}

/**
 * The card's left panel: runs the full height of the card, edged in the
 * club's color, with the logo (or initials) centred in it. A small square
 * pinned to the top left left the panel's lower half empty on taller cards.
 */
function ClubLogoPanel({ club }: { club: ApiClubListItem }) {
  const color = club.color || LCA_GOLD
  // A logo that fails to load shows the initials, never a blank white tile (decision 119).
  const [failed, setFailed] = useState<string | null>(null)
  const logo = club.image_url && club.image_url.trim() && failed !== club.image_url ? club.image_url : null
  return (
    <div
      className="flex w-[100px] flex-shrink-0 items-center justify-center self-stretch border-l-4 border-r border-r-border p-2.5 sm:w-[108px]"
      style={{ borderLeftColor: color, backgroundColor: clubColorTint(color, 0.07) }}
    >
      {logo ? (
        <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-white p-1.5 shadow-sm ring-1 ring-black/5">
          <img src={logo} alt="" loading="lazy" onError={() => setFailed(logo)} className="max-h-full max-w-full object-contain" />
        </div>
      ) : (
        <div
          className="flex aspect-square w-full items-center justify-center rounded-lg ring-1 ring-black/5"
          style={{ backgroundColor: clubColorTint(color, 0.16) }}
        >
          <span aria-hidden="true" className={cn('select-none text-2xl font-bold tracking-tight', clubTextOnDark(club.color))} style={{ color: clubTextColor(club.color) }}>
            {clubInitials(club.name)}
          </span>
        </div>
      )}
    </div>
  )
}

// ── Distance ──────────────────────────────────────────────────────────────────

type LatLng = { lat: number; lng: number }

/** Straight-line miles between two points. Good enough for "which is closer". */
function milesBetween(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}

// ── The regions, in one row ────────────────────────────────────────────────────

/** The row of region buttons: one line, scrolling sideways with snap, and a fade on each side that has more beyond it. */
function RegionRow({ active, onChange }: { active: string | null; onChange: (region: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ before: false, after: false })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setMore({ before: el.scrollLeft > 4, after: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
    read()
    el.addEventListener('scroll', read, { passive: true })
    if (typeof ResizeObserver === 'undefined') return () => el.removeEventListener('scroll', read)
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', read)
      observer.disconnect()
    }
  }, [])
  const fade = `linear-gradient(to right, ${more.before ? 'transparent, black 32px' : 'black, black'}, ${more.after ? 'black calc(100% - 32px), transparent' : 'black, black'})`
  return (
    <div
      ref={ref}
      className="flex min-w-0 flex-1 snap-x snap-proximity items-center gap-1.5 overflow-x-auto scroll-px-3"
      style={{ scrollbarWidth: 'none', maskImage: fade, WebkitMaskImage: fade }}
      role="group"
      aria-label="Region"
      data-more-before={more.before}
      data-more-after={more.after}
    >
      {REGIONS.map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={active === r}
          onClick={() => onChange(active === r ? null : r)}
          className={cn(
            'inline-flex min-h-11 flex-shrink-0 snap-start items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            active === r
              ? 'border-brand-navy bg-brand-navy text-white'
              : 'border-border bg-card text-muted-foreground hover:border-lca-gold/60 hover:text-foreground',
          )}
        >
          {abbreviateRegion(r)}
          {active === r && <X className="size-3.5" aria-hidden="true" />}
        </button>
      ))}
    </div>
  )
}

// ── Club card (list beside the map) ───────────────────────────────────────────

function ClubCard({
  club, selected, onSelect, onHover, distance, cardRef,
}: {
  club: ApiClubListItem
  selected: boolean
  onSelect: () => void
  onHover: (on: boolean) => void
  distance: number | null
  cardRef: (el: HTMLDivElement | null) => void
}) {
  const color = club.color || LCA_GOLD
  const pin = clubLocation(club)
  // With newLook off the card is a button, as it always was. Under the new
  // look it is not, because it holds the club's two links and a control may
  // not hold another (axe's nested-interactive): the club's name is the
  // button that shows the club on the map, and a click anywhere else on the
  // card still does, since the name's click reaches the card's own.
  const cardIsButton = !FEATURES.newLook

  return (
    <div
      ref={cardRef}
      role={cardIsButton ? 'button' : undefined}
      tabIndex={cardIsButton ? 0 : undefined}
      aria-pressed={cardIsButton ? selected : undefined}
      aria-label={cardIsButton ? `Show ${club.name} on the map` : undefined}
      onClick={onSelect}
      onKeyDown={cardIsButton ? (e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect() }
      } : undefined}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={cn(
        'group relative flex cursor-pointer overflow-hidden rounded-xl border bg-card text-left shadow-sm outline-none transition-all',
        'hover:border-ink/30 hover:shadow-md focus-visible:ring-2 focus-visible:ring-lca-gold',
        selected && 'shadow-md ring-2',
      )}
      style={selected ? ({ borderColor: color, backgroundColor: clubColorTint(color, 0.06), '--tw-ring-color': clubColorTint(color, 0.45) } as CSSProperties) : undefined}
    >
      <ClubLogoPanel club={club} />
      <div className="min-w-0 flex-1 p-3.5">
        <div className="flex items-start justify-between gap-2">
          {cardIsButton ? (
            <p className="text-sm font-semibold leading-snug text-ink">{club.name}</p>
          ) : (
            <button type="button" aria-pressed={selected} aria-label={`Show ${club.name} on the map`} className="-my-3 min-h-11 cursor-pointer py-3 text-left text-sm font-semibold leading-snug text-ink">
              {club.name}
            </button>
          )}
          {distance != null && (
            <span className="flex-shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {distance < 10 ? distance.toFixed(1) : Math.round(distance)} mi
            </span>
          )}
        </div>
        <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
          <p className="flex items-start gap-1.5">
            <MapPin className="mt-0.5 size-3 flex-shrink-0 text-gold-ink" />
            <span className="min-w-0 break-words">
              {club.city}, LA{club.region ? ` · ${club.region}` : ''}
            </span>
          </p>
          {club.meeting_schedule && (
            <p className="flex items-start gap-1.5">
              <Calendar className="mt-0.5 size-3 flex-shrink-0 text-gold-ink" />
              <span className="min-w-0 break-words">{club.meeting_schedule}</span>
            </p>
          )}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Link
            to={`/clubs/${club.id}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex min-h-11 items-center rounded-md bg-lca-gold px-3 py-1.5 text-xs font-semibold text-brand-navy transition-colors hover:bg-lca-gold/90"
          >
            Visit club
          </Link>
          {pin ? (
            <a
              href={directionsUrl(pin)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-11 items-center rounded-md border border-border px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink/40"
            >
              Directions ↗
            </a>
          ) : (
            <span className="text-[11px] italic text-muted-foreground">Not on the map yet</span>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

const isWide = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches

export function ClubsPage() {
  usePageMeta('clubs')
  const [allClubs, setAllClubs] = useState<ApiClubListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeRegion, setActiveRegion] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [params, setParams] = useSearchParams()
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [userLocation, setUserLocation] = useState<LatLng | null>(null)
  const [locating, setLocating] = useState(false)
  const [locateError, setLocateError] = useState<string | null>(null)
  const cardRefs = useRef(new Map<string, HTMLDivElement>())
  const mapWrapRef = useRef<HTMLDivElement>(null)
  const { hash, key: arrival } = useLocation()
  const chrome = chromeOn()

  // With the chrome on, the footer's Club map link (/clubs#map) brings the
  // map into view once the clubs are drawn, since the router scrolls to no
  // hash: at once, whatever the motion setting, kept clear of the header by
  // the wrapper's scroll margin and the page's scroll padding. A new arrival
  // at #map, as a second press of the link, scrolls again. With the chrome
  // off the map has no id and the page never scrolls to it, as today.
  const mapAsked = chrome && hash === '#map'
  const mapDrawn = !loading && !error
  useEffect(() => {
    if (mapAsked && mapDrawn) mapWrapRef.current?.scrollIntoView({ block: 'start' })
  }, [mapAsked, mapDrawn, arrival])

  useEffect(() => {
    getClubs()
      .then(setAllClubs)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load clubs'))
      .finally(() => setLoading(false))
  }, [])

  const query = search.trim().toLowerCase()
  const isSearching = query.length > 0
  const isFiltered = isSearching || activeRegion !== null

  const searched = isSearching
    ? allClubs.filter(
        (c) =>
          c.name.toLowerCase().includes(query) ||
          (c.city ?? '').toLowerCase().includes(query),
      )
    : allClubs
  const regionScoped = activeRegion
    ? searched.filter((c) => c.region === activeRegion)
    : searched

  // Miles from the visitor, once they've shared where they are.
  const distances = new Map<string, number>()
  if (userLocation) {
    for (const c of regionScoped) {
      const pin = clubLocation(c)
      if (pin) distances.set(c.id, milesBetween(userLocation, pin))
    }
  }
  const displayedClubs = [...regionScoped].sort((a, b) => {
    if (userLocation) {
      const da = distances.get(a.id) ?? Infinity
      const db = distances.get(b.id) ?? Infinity
      if (da !== db) return da - db
    }
    return a.name.localeCompare(b.name)
  })

  // The selected club lives in the URL (?club=id), so a link can open the
  // page with a club already picked out.
  const requested = params.get('club')
  const selectedId = requested && displayedClubs.some((c) => c.id === requested) ? requested : null

  function select(id: string | null, from: 'list' | 'map') {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (id) next.set('club', id)
      else next.delete('club')
      return next
    }, { replace: true })
    if (!id) return
    if (from === 'list' && !isWide()) {
      // Phones: the map sits above the list, so bring it into view.
      mapWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    if (from === 'map' && isWide()) {
      cardRefs.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }

  function findNearMe() {
    if (userLocation) { setUserLocation(null); return }
    if (!('geolocation' in navigator)) {
      setLocateError('Your browser can’t share its location.')
      return
    }
    setLocating(true)
    setLocateError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLocating(false)
      },
      () => {
        setLocateError('Couldn’t get your location. Check your browser’s location permission.')
        setLocating(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }

  const mappedCount = displayedClubs.filter((c) => clubLocation(c)).length

  return (
    <div>
      {/* ── Hero ── */}
      <PageHero photo="clubs"
        size="compact"
        title={PAGES.clubs.name} trail={pageTrail('clubs')}
        subtitle="Clubs across Louisiana host weekly meetings, lessons, and local tournaments."
        asideAlign="end"
        aside={
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {HERO_STATS.map((s) => (
              <div
                key={s.l}
                className="rounded-lg border border-white/10 bg-white/6 px-3 py-2 text-center"
              >
                <div className="text-base font-semibold text-lca-gold">{s.n}</div>
                <div className="mt-0.5 text-[9px] text-white/60">{s.l}</div>
              </div>
            ))}
          </div>
        }
      />

      {/* ── Filter bar: search, then the regions in one row (decision 120) ── */}
      <div className="border-b border-border bg-muted/20">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
            {/* The search, full width above the regions on a phone and at the left of the row from 640 pixels, with its icon and its name. */}
            <div className="relative sm:w-64 sm:flex-shrink-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by club or city…"
                aria-label="Search clubs"
                className="h-11 w-full rounded-full border border-border bg-background pl-9 pr-11 text-sm outline-none transition-colors focus:border-lca-gold"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-0 top-0 inline-flex size-11 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {/* The regions: one row that scrolls sideways, on a phone and on a computer alike, with a fade at an edge that has more beyond it.
                None is chosen to begin with, which shows every region; pressing the chosen one again takes it off. */}
            <RegionRow active={activeRegion} onChange={setActiveRegion} />
          </div>
        </div>
      </div>

      {/* ── Clubs beside the map ── */}
      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading clubs…</p>
        ) : error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : (
          <>
          {/* A link past the map's pins and controls to the list, seen only while it has the focus. */}
          <a
            href={SKIP_MAP_HREF}
            onClick={skipMap}
            className="sr-only rounded-md bg-brand-navy text-sm font-semibold text-white outline-none focus:not-sr-only focus:px-4 focus:py-2 focus:fixed focus:left-4 focus:top-20 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus-visible:ring-3 focus-visible:ring-focus"
          >
            {SKIP_MAP_WORDS}
          </a>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-6">
            {/* Map: on top for phones, on the right and pinned in place on desktop. */}
            <div ref={mapWrapRef} {...(chrome ? { id: 'map' } : {})} className="scroll-mt-20 lg:order-2">
              <div className="lg:sticky lg:top-20">
                <div className="h-[460px] sm:h-[480px] lg:h-[calc(100vh-7rem)] lg:max-h-[720px] lg:min-h-[480px]">
                  <Suspense fallback={<div className="h-full rounded-xl border border-border bg-muted/30" aria-hidden="true" />}>
                    <ClubSvgMap
                      clubs={displayedClubs}
                      selectedId={selectedId}
                      hoveredId={hoveredId}
                      onSelect={(id) => select(id, 'map')}
                      userLocation={userLocation}
                      frame={isFiltered ? 'clubs' : 'state'}
                    />
                  </Suspense>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {mappedCount === displayedClubs.length
                    ? 'Pick a club in the list or a pin on the map.'
                    : `${mappedCount} of ${displayedClubs.length} clubs are on the map so far. Pick one to see it.`}
                </p>
              </div>
            </div>

            {/* List */}
            <div id={SKIP_MAP_ID} tabIndex={-1} style={{ outline: 'none', scrollMarginTop: '5rem' }} className="lg:order-1">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-ink">
                    {displayedClubs.length} {displayedClubs.length === 1 ? 'club' : 'clubs'}
                    {activeRegion && <span className="font-normal text-muted-foreground"> in {activeRegion}</span>}
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    {userLocation ? 'Closest first' : 'Sorted A to Z'}
                    {isFiltered && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          className="underline underline-offset-2 hover:text-foreground"
                          onClick={() => { setSearch(''); setActiveRegion(null) }}
                        >
                          show all
                        </button>
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={findNearMe}
                  disabled={locating}
                  aria-pressed={!!userLocation}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60',
                    userLocation
                      ? 'border-brand-navy bg-brand-navy text-white'
                      : 'border-border bg-card text-ink hover:border-ink/40',
                  )}
                >
                  <LocateFixed className="size-3.5" />
                  {locating ? 'Finding you…' : userLocation ? 'Near me ✓' : 'Clubs near me'}
                </button>
              </div>
              {locateError && <p className="mb-3 text-xs text-destructive">{locateError}</p>}

              {displayedClubs.length === 0 ? (
                <div className="rounded-xl border border-dashed px-6 py-10 text-center">
                  <p className="font-medium text-ink">
                    {isSearching ? 'No clubs match your search' : 'No clubs in this region yet'}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {isSearching
                      ? 'Try a different club name or city.'
                      : 'Check back soon. New clubs are added regularly.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto lg:pb-2 lg:pl-1 lg:pr-2 lg:pt-1 [scrollbar-width:thin]">
                  {displayedClubs.map((club) => (
                    <ClubCard
                      key={club.id}
                      club={club}
                      selected={club.id === selectedId}
                      distance={distances.get(club.id) ?? null}
                      onSelect={() => select(club.id === selectedId ? null : club.id, 'list')}
                      onHover={(on) => setHoveredId(on ? club.id : null)}
                      cardRef={(el) => {
                        if (el) cardRefs.current.set(club.id, el)
                        else cardRefs.current.delete(club.id)
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
          </>
        )}
      </section>

      {/* ── Footer CTA ── */}
      <section className="border-t border-border bg-brand-navy">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-white sm:text-2xl">
                Did we miss a club?
              </h2>
              <p className="mt-2 text-sm text-white/60">
                If your club isn't listed, or the information is incorrect, let us know.
                LCA also supports new club formation across the state.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-shrink-0">
              <Link
                to="/contact"
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-lca-gold px-5 py-2.5 text-center text-sm font-semibold text-brand-navy transition-colors hover:bg-lca-gold/90"
              >
                Contact LCA
              </Link>
              <Link
                to="/membership"
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/25 bg-transparent px-5 py-2.5 text-center text-sm font-medium text-white transition-colors hover:bg-white/10"
              >
                Join LCA
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

/** The link before the map that takes a keyboard past its pins and controls to the list of clubs. */
const SKIP_MAP_ID = 'club-cards'
const SKIP_MAP_HREF = `#${SKIP_MAP_ID}`
const SKIP_MAP_WORDS = 'Skip the map'

/** Moves the focus to the list and scrolls it into view; the address is left as it is. */
function skipMap(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  const list = document.getElementById(SKIP_MAP_ID)
  list?.focus({ preventScroll: true })
  list?.scrollIntoView({ block: 'start' })
}
