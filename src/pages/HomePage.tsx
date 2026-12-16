// src/pages/HomePage.tsx
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Building2, Calendar, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FacebookFeed } from '@/components/FacebookFeed'
import { PREVIEW_HEAD, PREVIEW_ROW } from '@/components/previewRows'
import { InstagramFeed } from '@/components/InstagramFeed'
import { ResponsiveImage } from '@/components/ResponsiveImage'
import { FEATURES } from '@/lib/features'
import { getClubs, type ApiClubListItem } from '@/lib/api'
import { getClearinghouse } from '@/areas/events/api'
import { louisianaFirst, registrationSummary, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { formatEventDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePageMeta } from '@/hooks/usePageTitle'
import { useAuth } from '@/contexts/auth-context'
import { joinSlotOf } from '@/components/layout/headerParts'
import { HomeSearchBand } from '@/components/search/HomeSearchBand'
import { NewHome } from '@/components/home/NewHome'

import slide1 from '@/assets/LCA_Slide_1.jpg'
import slide1Avif640 from '@/assets/generated/LCA_Slide_1-640.avif'
import slide1Avif1024 from '@/assets/generated/LCA_Slide_1-1024.avif'
import slide1Avif1600 from '@/assets/generated/LCA_Slide_1-1600.avif'
import slide1Webp640 from '@/assets/generated/LCA_Slide_1-640.webp'
import slide1Webp1024 from '@/assets/generated/LCA_Slide_1-1024.webp'
import slide1Webp1600 from '@/assets/generated/LCA_Slide_1-1600.webp'
import { ACTION_SIZE } from '@/lib/brand'
import { HERO_PICTURE_SIZES } from '@domain/events/heroPicture'

const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

/** The photo's label, the small words in the hero's corner. */
const HERO_LABEL = 'Louisiana Chess Community'

/**
 * Slide 1 as the hero's still picture under the new look, in the files
 * scripts/images.mjs writes, at the photo's own shape (2048 by 1237). The
 * picture covers the 420 pixel high hero, so it is drawn 696 pixels wide on
 * a screen narrower than that, and across the screen on a wider one.
 */
const heroStill = {
  avif: [{ src: slide1Avif640, width: 640 }, { src: slide1Avif1024, width: 1024 }, { src: slide1Avif1600, width: 1600 }],
  webp: [{ src: slide1Webp640, width: 640 }, { src: slide1Webp1024, width: 1024 }, { src: slide1Webp1600, width: 1600 }],
  width: 2048,
  height: 1237,
  sizes: HERO_PICTURE_SIZES,
}

/** The photo's darkening, so it reads as texture, not a spotlighted portrait; the scale hides any filter edge on pan. */
const heroPhotoShade = { filter: 'grayscale(35%) brightness(0.55) contrast(1.05)', transform: 'scale(1.04)' }

/** Fisher–Yates shuffle. Moved here from ClubsPage — the homepage preview
 *  column is advertisement-only, so a fresh random order on each visit is a
 *  nice touch there; the actual Clubs page now sorts A–Z so people can find
 *  a specific club instead of hunting through a shuffled grid. */
function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** The three facts under the hero's buttons. */
const HERO_FACTS = [{ n: '300+', l: 'members' }, { n: '25+', l: 'clubs' }, { n: '110+', l: 'years of history' }]

/** Under the new look the footer says since 1915, so the third fact is the regions (decision 119). */
const HERO_FACTS_NEW = [{ n: '300+', l: 'members' }, { n: '25+', l: 'clubs' }, { n: '5', l: 'regions' }]

/**
 * The homepage hero: slide 1 as one still picture, darkened, with the words
 * and buttons over it. Nothing on it moves or advances (WCAG 2.2.2). With
 * newLook on it carries the new look's words; with it off, today's: the
 * since-1915 badge, Join LCA, and the three figures.
 */
function HomeHero() {
  const today = !FEATURES.newLook
  // data-ground="dark": the buttons sit on the darkened photo, and the navy veil is a sibling of them, not an ancestor,
  // so under the new look this marker is what gives them the gold focus ring.
  return (
    <div className="relative overflow-hidden border-b border-border" style={{ height: 420 }} data-ground="dark">
      {/* Slide 1, still, under the darkening, tint, gradient and label of the slide; object-cover centres it. Its JPEG is for a browser that shows neither AVIF nor WebP. */}
      <ResponsiveImage {...heroStill} fallback={slide1} alt="" priority className="absolute inset-0 h-full w-full object-cover" style={heroPhotoShade} />
      <div className="absolute inset-0 bg-brand-navy/55 mix-blend-multiply" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10" />
      <div className="absolute right-4 top-4 rounded-full bg-black/30 px-3 py-1 text-xs text-white/70 backdrop-blur-sm">
        {HERO_LABEL}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-end pb-14 px-6 text-center text-white">
        {/* Under the new look the footer alone says since 1915 (decision 119). */}
        {today && (
          <div className="mb-2 inline-block rounded-full border border-lca-gold/50 bg-lca-gold/20 px-3 py-1 text-xs text-gold-on-dark-badge backdrop-blur-sm">
            Louisiana's chess community since 1915
          </div>
        )}
        <h1 className="mt-2 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Play. Compete. Connect.</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-white/80">
          Tournaments, scholastic programs, and clubs across the Pelican State.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg" className={cn(!today && ACTION_SIZE, goldButtonClass)}>
            <Link to="/tournaments">Find a tournament</Link>
          </Button>
          {/* Under the new look the header and the footer carry Join LCA, so the hero's second way in is the clubs (decision 119). */}
          <Button asChild size="lg" variant="outline" className={cn(!today && ACTION_SIZE, 'border-white/40 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20 hover:text-white')}>
            {today ? <Link to="/membership">Join LCA</Link> : <Link to="/clubs">Find a club</Link>}
          </Button>
        </div>
        <div className="mt-5 flex gap-6">
          {(today ? HERO_FACTS : HERO_FACTS_NEW).map((s) => (
            <div key={s.l} className="text-center">
              <div className="text-lg font-bold text-white">{s.n}</div>
              <div className="text-xs text-white/60">{s.l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * How many rows each preview column shows.
 *
 * These columns used to render the WHOLE list into a 340px scroll box — 25
 * clubs and every upcoming tournament, about 1,500px of content each. Two
 * problems came out of that. The page scroll was swallowed: a visitor
 * scrolling down the homepage with the cursor anywhere over the band scrolled
 * a nested list instead of the page, and had to get through ~1,200px of it
 * before the page moved at all. And the content past the fold was
 * undiscoverable anyway, which is what the "View all" links are for.
 *
 * Five rows is roughly what the 340px window showed, so the band looks almost
 * unchanged — it just stops fighting the page.
 */
const PREVIEW_COUNT = 5

/** The page: the new homepage once newHome is on (with the new look), else today's page below. */
export function HomePage() {
  return FEATURES.newHome && FEATURES.newLook ? <NewHome /> : <TodaysHomePage />
}

function TodaysHomePage() {
  usePageMeta('home')
  const auth = useAuth()
  const { user } = auth
  const [tournaments, setTournaments] = useState<UnifiedTournament[]>([])
  const [clubs, setClubs] = useState<ApiClubListItem[]>([])
  const [loadingTournaments, setLoadingTournaments] = useState(true)
  const [loadingClubs, setLoadingClubs] = useState(true)

  // The featured banner favours an LCA event people can register for on this
  // site; failing that, the next Louisiana event of any kind.
  const nextTournament =
    tournaments.find((t) => t.source === 'lca' && t.registration_status === 'open') ??
    tournaments.find((t) => t.state === 'LA')

  useEffect(() => {
    getClearinghouse(true, 'home')
      .then((d) => setTournaments(louisianaFirst((d.tournaments ?? []).filter((t) => t.status !== 'completed'))))
      .catch(() => setTournaments([]))
      .finally(() => setLoadingTournaments(false))
    // Shuffled here (was on ClubsPage) — this preview column is
    // advertisement-only, so a fresh random order per visit is a nice touch.
    // The actual Clubs page sorts A–Z so people can find a specific club.
    getClubs().then((data) => setClubs(shuffleArray(data))).catch(() => setClubs([])).finally(() => setLoadingClubs(false))
  }, [])

  return (
    <div>
      <HomeHero />
      <HomeSearchBand />

      {nextTournament && (
        <div className="flex items-center justify-between border-b border-lca-gold/30 bg-lca-gold/10 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-2 text-sm">
            <Calendar className="size-3.5 shrink-0 text-gold-ink" />
            <span className="text-muted-foreground">
              <span className="font-medium text-foreground">{nextTournament.name}</span>
              {' · '}{formatEventDate(nextTournament.start_date)}
              {' · '}{nextTournament.city ?? ''}
            </span>
          </div>
          <Button asChild size="sm" className={cn('shrink-0', ACTION_SIZE, goldButtonClass)}>
            {nextTournament.source === 'clearinghouse' ? (
              <a href={nextTournament.link ?? undefined} target="_blank" rel="noopener noreferrer">
                Register now
              </a>
            ) : (
              <Link to={`/tournaments/${nextTournament.id}`}>
                {nextTournament.registration_status === 'open' ? 'Register now' : 'View details'}
              </Link>
            )}
          </Button>
        </div>
      )}

      {/* Three columns from 1024 pixels, two on a tablet with the clubs across under them, one on a phone; every row in the one style (decision 119). */}
      <div className="grid grid-cols-1 border-b border-border md:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col border-b border-border md:border-r lg:border-b-0">
          <div className={PREVIEW_HEAD}>
            <div className="flex items-center gap-2">
              <Trophy className="size-3.5 text-gold-ink" />
              <span className="text-[13px] font-semibold text-foreground">Tournaments</span>
            </div>
            <Link to="/tournaments" className="flex items-center gap-0.5 text-xs text-ink hover:underline">
              View all <ArrowRight className="size-3" />
            </Link>
          </div>
          <div>
            {loadingTournaments ? (
              <div className="px-4 py-6 text-xs text-muted-foreground">Loading…</div>
            ) : tournaments.length === 0 ? (
              <div className="px-4 py-6 text-xs text-muted-foreground">No upcoming tournaments.</div>
            ) : (
              tournaments.slice(0, PREVIEW_COUNT).map((t) => {
                const cardContent = (
                  <>
                    <p className="line-clamp-2 text-[13px] font-medium text-foreground">{t.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatEventDate(t.start_date)}{t.city ? ` · ${t.city}` : ''}
                      {t.state && t.state !== 'LA' ? `, ${t.state}` : ''}
                      {registrationSummary(t) ? ` · ${registrationSummary(t)}` : t.registration_status === 'open' ? ' · Registration open' : ''}
                    </p>
                  </>
                )

                return t.source === 'clearinghouse' ? (
                  <a key={`${t.source}-${t.id}`} href={t.link ?? undefined} target="_blank" rel="noopener noreferrer" className={PREVIEW_ROW}>
                    {cardContent}
                  </a>
                ) : (
                  <Link key={`${t.source}-${t.id}`} to={`/tournaments/${t.id}`} className={PREVIEW_ROW}>
                    {cardContent}
                  </Link>
                )
              })
            )}
          </div>
        </div>

        <div className="flex flex-col border-b border-border lg:border-b-0 lg:border-r">
          <FacebookFeed variant="compact" limit={5} />
        </div>

        <div className="flex flex-col md:col-span-2 lg:col-span-1">
          <div className={PREVIEW_HEAD}>
            <div className="flex items-center gap-2">
              <Building2 className="size-3.5 text-gold-ink" />
              <span className="text-[13px] font-semibold text-foreground">Clubs</span>
            </div>
            <Link to="/clubs" className="flex items-center gap-0.5 text-xs text-ink hover:underline">
              Find yours <ArrowRight className="size-3" />
            </Link>
          </div>
          <div>
            {loadingClubs ? (
              <div className="px-4 py-6 text-xs text-muted-foreground">Loading…</div>
            ) : clubs.length === 0 ? (
              <div className="px-4 py-6 text-xs text-muted-foreground">No clubs listed yet.</div>
            ) : (
              clubs.slice(0, PREVIEW_COUNT).map((club) => (
                <Link key={club.id} to={`/clubs/${club.id}`} className={PREVIEW_ROW}>
                  <p className="line-clamp-2 text-[13px] font-medium text-foreground">{club.name}</p>
                  <p className="text-[11px] text-muted-foreground">{club.city}, LA{club.meeting_schedule ? ` · ${club.meeting_schedule}` : ''}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* The Instagram section, while the instagram switch is on; it hides itself when there are no posts to show. */}
      {FEATURES.instagram && <InstagramFeed limit={6} />}

      {/* For a visitor signed out, and for someone signed in once their record says they hold no membership or it has expired; never for an active member, nor while the record loads (decision 119). */}
      {(!user || joinSlotOf(auth) !== null) && (
      <div className="border-t-[3px] border-lca-gold bg-brand-navy px-6 py-10 text-center text-white">
        <div className="mx-auto max-w-lg">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-lca-gold">
            <Trophy className="size-6 text-brand-navy" />
          </div>
          <h2 className="text-2xl font-bold sm:text-3xl">Become an LCA member</h2>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            Support chess in Louisiana and unlock member benefits including entry to LCA-run tournaments across the state and your official membership profile.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {/* The header and the footer say Join LCA, so this band names what it opens (decision 119). */}
            <Button asChild size="lg" className={cn(ACTION_SIZE, goldButtonClass)}>
              <Link to="/membership">See membership options</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className={cn(ACTION_SIZE, 'border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white')}>
              <Link to="/about">Learn more</Link>
            </Button>
          </div>
        </div>
      </div>
      )}
    </div>
  )
}