// src/components/PageSeal.tsx
//
// The two parts of the "Seal Left" page header (decision 127), shared by the
// page hero and the two event page heroes so every section page puts them in
// the same place:
//
//   PageSeal  — the official logo on a plate, left of the page title. The
//               picture has its own white ground edge to edge, so the plate is
//               that picture at 124 pixels (68 on a phone), in pixels so that
//               larger text leaves the title its room, with a gold ring and
//               a soft shadow around it; nothing is laid over the logo and it is
//               never recoloured (LcaLogo takes no class, filter or opacity).
//   HeroTrail — the breadcrumbs, set in the column beside the seal just above
//               the title, so the trail, the title and the words under it
//               together stand about as tall as the seal. From 640 pixels it
//               is the whole trail; on a phone one back link to the parent
//               page (the trail's second to last step). Links are 44 pixels tall.
//
// Both are drawn only while the pageHeaderSeal switch is on; the callers keep
// their own markup for the off path.

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { LcaLogo } from '@/components/LcaLogo'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

/** One step of a trail: a link, or (with no `to`) the page itself, which is last. */
export interface TrailStep {
  label: string
  to?: string
}

/**
 * The logo plate: 124 pixels from 640 pixels wide, 68 below, or 68 at every width when `small` (a dense hero over a
 * map-first page). Decoration beside the title, so its words are empty.
 */
export function PageSeal({ small = false }: { small?: boolean }) {
  return (
    <span
      data-slot="page-seal"
      className={cn('block size-[68px] flex-none rounded-xl shadow-lg ring-2 ring-lca-gold forced-colors:outline-2 forced-colors:outline-solid forced-colors:outline-[CanvasText] [&>img]:size-full', !small && 'sm:size-[124px]')}
    >
      <LcaLogo width={124} height={124} alt="" />
    </span>
  )
}

/** The breadcrumbs, and on a phone the back link to the step above the page. */
export function HeroTrail({ trail, className }: { trail: readonly TrailStep[]; className?: string }) {
  if (trail.length < 2) return null
  const parent = trail[trail.length - 2]
  return (
    <div data-slot="hero-trail" className={className}>
      {parent.to && (
        <Link
          to={parent.to}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/80 underline-offset-4 transition-colors hover:text-white hover:underline sm:hidden"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" /> {parent.label}
        </Link>
      )}
      <nav aria-label="Breadcrumb" className="hidden sm:block">
        <ol className="flex flex-wrap items-center gap-x-2 text-sm text-white/80">
          {trail.map((step, i) => (
            <li key={`${i}-${step.label}`} className="inline-flex items-center gap-1.5">
              {i > 0 && <ChevronRight className="size-3.5 text-white/50" aria-hidden="true" />}
              {step.to && i < trail.length - 1 ? (
                <Link to={step.to} className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 transition-colors hover:text-white hover:underline">{step.label}</Link>
              ) : (
                <span aria-current="page" className="font-semibold text-white">{step.label}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  )
}

/**
 * The seal beside whatever the caller's hero puts under it, for the two event
 * page heroes, which are not PageHero, with the trail at the top of the column
 * beside the seal. With the switch off it draws its children in the plain
 * min-w-0 box they had and no trail, so those heroes' markup stays what it was.
 */
export function WithSeal({ children, trail }: { children: ReactNode; trail?: readonly TrailStep[] }) {
  if (!FEATURES.pageHeaderSeal) return <div className="min-w-0">{children}</div>
  // quietHeader: the trail stays and the plate goes, as in PageHero.
  if (FEATURES.quietHeader) {
    return (
      <div className="min-w-0">
        {trail && <HeroTrail trail={trail} className="mb-1" />}
        {children}
      </div>
    )
  }
  return (
    <div className="flex min-w-0 items-center gap-4 sm:gap-7">
      <PageSeal />
      <div className="min-w-0 flex-1">
        {trail && <HeroTrail trail={trail} className="mb-1" />}
        {children}
      </div>
    </div>
  )
}
