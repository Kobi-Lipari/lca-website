// src/components/PageHero.tsx
//
// The shared Hybrid-2 page hero: navy panel, 3px gold bottom border,
// max-w-6xl container, gold eyebrow pill. Extracted from TournamentsPage,
// ClubsPage, and TournamentDetailPage so new pages (Scholastic, News,
// governance) assemble instead of re-implementing.
//
// Slots, each earned by an existing page:
//   backTo    — back-link above the title (TournamentDetailPage)
//   eyebrow   — gold pill; defaults to 'Louisiana Chess Association',
//               pass null to hide (detail-style pages use backTo instead)
//   badges    — pills rendered inline with the title (TournamentDetailPage)
//   meta      — icon meta row under the title (TournamentDetailPage)
//   aside     — right-hand column: stat grid (ClubsPage) or action button
//               (TournamentDetailPage); asideAlign picks sm:items-end vs start
//   children  — full-width bottom row separated by a white/10 border
//               (TournamentsPage filter bar)
//
// NOT for the HomePage slideshow hero — that one is intentionally bespoke.
//
// Inside HeritageLayout (src/contexts/heritage-layout.ts) the title takes the
// heritage look's display hook (data-heritage="display"), and under the new
// look the hero carries a small "Since 1909" mark over the title, a short
// gold line and the words, the one touch of history the softened look keeps
// in the hero (decision 119). Everywhere else the hero draws exactly what it
// drew before.

import type { ReactNode, Ref } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useHeritageHook, useHeritageOrnaments } from '@/contexts/heritage-layout'
import { HeroTrail, PageSeal, type TrailStep } from '@/components/PageSeal'
import { PageHeaderPhoto } from '@/components/PageHeaderPhoto'
import { LINE_ON_PHOTO } from '@/components/home/topStyle'
import type { HeaderPhotoPage } from '@/lib/pageHeaderPhotos'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

export interface PageHeroProps {
  title: ReactNode
  /** Opt-in gold chip. Omitted by default — it is retired everywhere except the homepage. */
  eyebrow?: string | null
  subtitle?: ReactNode
  backTo?: { to: string; label: string }
  /** The page's breadcrumbs, Home first and the page itself last (with no `to`). Read only with pageHeaderSeal on. */
  trail?: readonly TrailStep[]
  badges?: ReactNode
  meta?: ReactNode
  aside?: ReactNode
  asideAlign?: 'start' | 'end'
  size?: 'compact' | 'default'
  /** Line the hero up with a page body that runs 1480 pixels wide (the Clubs directory) instead of the usual 6xl column. */
  wide?: boolean
  /**
   * With the seal: the small plate at every width, a smaller title and tighter padding, for a page whose map must show
   * under the hero in a short window (the Clubs directory's phone layout, 200 percent zoom included).
   */
  dense?: boolean
  children?: ReactNode
  className?: string
  /** The page's h1, for a page that moves the focus to it once it has drawn. With one, the h1 takes the focus without a ring of its own. */
  headingRef?: Ref<HTMLHeadingElement>
  /** Cut a long title to three lines. The whole title stays in the page's text, so a screen reader still reads it; the caller shows it in full under the hero when it was cut. */
  clampTitle?: boolean
  /** With pageHeaderPhotos on: the page whose hall photo (src/lib/pageHeaderPhotos.ts) lies behind the header. With the switch off, or none named, the header is drawn as before. */
  photo?: HeaderPhotoPage
}

export function PageHero({
  title,
  eyebrow,
  subtitle,
  backTo,
  trail,
  badges,
  meta,
  aside,
  asideAlign = 'start',
  size = 'default',
  wide = false,
  dense = false,
  children,
  className,
  headingRef,
  clampTitle = false,
  photo,
}: PageHeroProps) {
  const hook = useHeritageHook()
  const since = useHeritageOrnaments()
  const seal = FEATURES.pageHeaderSeal
  // phoneHeaderCompact: below 640 px no plate and tighter padding; the words are shown whole. From 640 px nothing changes.
  // quietHeader: no plate at any width, the words from the column's own left edge, and less room above and below.
  const quiet = seal && FEATURES.quietHeader
  const compact = seal && (FEATURES.phoneHeaderCompact || quiet)
  const focusable = headingRef ? { ref: headingRef, tabIndex: -1 } : {}
  // With a photo behind it, the header holds its layers (relative and isolated, so their negative stacking stays inside it) and the line under the title takes Home's soft line color. It stands above the month headings and pinned table cells below (z 1 to 3), so its menus are not painted over.
  const withPhoto = FEATURES.pageHeaderPhotos && photo !== undefined
  const subtitleColor = withPhoto ? undefined : 'text-white/60'
  const subtitleStyle = withPhoto ? { color: LINE_ON_PHOTO } : undefined
  return (
    <section className={cn('border-b-[3px] border-lca-gold bg-brand-navy text-white', withPhoto && 'relative isolate z-[4]', className)}>
      {withPhoto && photo && <PageHeaderPhoto page={photo} />}
      <div
        className={cn(
          wide ? 'mx-auto max-w-[1480px] px-4 sm:px-6' : 'mx-auto max-w-6xl px-4 sm:px-6',
          seal
            ? compact
              ? cn('pt-3 sm:pt-8', dense ? 'sm:pt-4' : size === 'compact' && 'sm:pt-6')
              : dense ? 'pt-4' : size === 'compact' ? 'pt-6' : 'pt-8'
            : size === 'compact' ? 'pt-8' : 'pt-10',
          children
            ? 'pb-0'
            : seal
              ? compact
                ? cn('pb-3.5 sm:pb-8', dense ? 'sm:pb-4' : size === 'compact' && 'sm:pb-6')
                : dense ? 'pb-4' : size === 'compact' ? 'pb-6' : 'pb-8'
              : size === 'compact' ? 'pb-8' : 'pb-10',
          quiet && !dense && cn('sm:pt-5', !children && 'sm:pb-6'),
          // With nothing over the title on a phone (no back link, which brings its own 44 pixels), the title takes that room itself.
          compact && !dense && !backTo && !eyebrow && !(trail && trail.length > 1) && cn('pt-6 sm:pt-7', !children && 'pb-5'),
        )}
      >
        {backTo && !(seal && trail && trail.length > 1) && (
          <Link
            to={backTo.to}
            className="inline-flex items-center gap-1.5 text-sm text-white/55 transition-colors hover:text-lca-gold"
          >
            <ArrowLeft className="size-3.5" /> {backTo.label}
          </Link>
        )}

        {eyebrow && (
          <div
            className={cn(
              'inline-block rounded-full border border-lca-gold/50 bg-lca-gold/15 px-2.5 py-0.5 text-[10px] text-gold-on-dark-badge',
              backTo ? 'mt-4 block w-fit' : 'mb-1',
            )}
          >
            {eyebrow}
          </div>
        )}

        <div
          className={cn(
            seal
              ? cn(
                  'grid items-center gap-x-4 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-7',
                  quiet && 'sm:grid-cols-[minmax(0,1fr)_auto]',
                  compact ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-[auto_minmax(0,1fr)]',
                  (eyebrow || backTo) && 'mt-2',
                )
              : cn(
                  (backTo && !eyebrow) && 'mt-4',
                  aside && cn(
                    'flex flex-col gap-4 sm:flex-row sm:justify-between',
                    asideAlign === 'end' ? 'sm:items-end' : 'sm:items-start',
                  ),
                ),
          )}
        >
          {seal && !quiet && <div className={cn('self-center', compact && 'hidden sm:block')}><PageSeal small={dense} /></div>}
          {/* With the seal, the trail, the title and the words under it are one
              column beside the plate from 640 pixels, centred on it, so the
              column stands about as tall as the plate. On a phone the column
              steps aside (display: contents): the trail and the title sit beside
              the smaller plate and the words under them take the full width. */}
          <Column seal={seal} quiet={quiet}>
          <div className={cn('min-w-0', seal && 'sm:col-start-2')}>
            {seal && trail && trail.length > 1 && <HeroTrail trail={trail} className="-mt-2 mb-1" />}
            {since && (
              <p data-slot="since-1909" className={cn('mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]', withPhoto ? 'text-white/90' : 'text-white/70')}>
                <span aria-hidden="true" className="h-px w-6 bg-lca-gold" />
                Since 1909
              </p>
            )}
            {badges ? (
              <div className={cn(!seal && 'mb-2', 'flex flex-wrap items-center gap-2')}>
                <h1 {...focusable} data-heritage={hook('display')} className={cn('text-3xl font-bold tracking-tight sm:text-4xl', seal && 'break-words', seal && dense && 'text-2xl sm:text-3xl', headingRef && 'outline-none', clampTitle && 'line-clamp-3')}>{title}</h1>
                {badges}
              </div>
            ) : (
              <h1 {...focusable} data-heritage={hook('display')} className={cn('text-3xl font-bold tracking-tight sm:text-4xl', seal && 'break-words', seal && dense && 'text-2xl sm:text-3xl', headingRef && 'outline-none', clampTitle && 'line-clamp-3')}>{title}</h1>
            )}
            {!seal && subtitle && (
              <p className={cn('mt-2 max-w-xl text-sm leading-relaxed', subtitleColor)} style={subtitleStyle}>{subtitle}</p>
            )}
            {!seal && meta && (
              <div className="mt-2 flex flex-col gap-2 text-sm text-white/70 sm:flex-row sm:flex-wrap sm:gap-x-6">
                {meta}
              </div>
            )}
          </div>
          {seal && subtitle && (
            <p className={cn('col-span-full max-w-xl text-sm leading-relaxed', quiet && 'max-w-3xl', subtitleColor, 'sm:mt-2')} style={subtitleStyle}>{subtitle}</p>
          )}
          {seal && meta && (
            <div className={cn('col-span-full flex flex-col gap-2 text-sm text-white/70 sm:mt-3 sm:flex-row sm:flex-wrap sm:gap-x-6', withPhoto && 'text-white/90')}>
              {meta}
            </div>
          )}
          </Column>
          {aside && (
            <div className={cn('flex-shrink-0', seal && cn('col-span-full min-w-0 sm:col-span-1 sm:col-start-3 sm:row-start-1', quiet && 'sm:col-start-2', asideAlign === 'end' ? 'sm:self-end' : 'sm:self-start'))}>{aside}</div>
          )}
        </div>

        {children && (
          <div className="mt-4 border-t border-white/10 py-2">{children}</div>
        )}
      </div>
    </section>
  )
}

/** The column beside the seal (see above); with the switch off, no box at all, so the hero's markup stays what it was. */
function Column({ seal, quiet, children }: { seal: boolean; quiet: boolean; children: ReactNode }) {
  if (!seal) return <>{children}</>
  return <div className={cn('contents sm:col-start-2 sm:flex sm:min-w-0 sm:flex-col sm:justify-center sm:self-center', quiet && 'sm:col-start-1')}>{children}</div>
}
