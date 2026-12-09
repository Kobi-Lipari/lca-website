// src/components/PageHeroSeal.tsx
//
// PageHero with the pageHeaderSeal switch on (decision 127), "Seal Left": the
// official logo on a plate to the left of the page title, in the same place
// on every section page. The slots are PageHero's own: the trail (or the old
// back link) above, the gold pill, the badges beside the title, the subtitle,
// the meta row, the aside and the full width row of children. The hero stays
// navy (#1a2744, bg-brand-navy) in light and dark under the same 3 pixel gold
// edge. A phone puts the title beside the plate with the rest under both, and
// the aside on its own line; nothing overlaps.

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import type { HeritageHook } from '@/contexts/heritage-layout'
import { HeroTrail, PageSeal, type TrailStep } from '@/components/PageSeal'
import { cn } from '@/lib/utils'

export interface PageHeroSealProps {
  title: ReactNode
  eyebrow?: string | null
  subtitle?: ReactNode
  backTo?: { to: string; label: string }
  trail?: readonly TrailStep[]
  badges?: ReactNode
  meta?: ReactNode
  aside?: ReactNode
  asideAlign: 'start' | 'end'
  size: 'compact' | 'default'
  className?: string
  /** The heritage look's display hook for the title, when the page is inside HeritageLayout. */
  headingHook?: HeritageHook
  /** Whether the heritage look's "Since 1915" mark is drawn over the title. */
  since: boolean
  children?: ReactNode
}

export function PageHeroSeal({
  title, eyebrow, subtitle, backTo, trail, badges, meta, aside, asideAlign, size, className, headingHook, since, children,
}: PageHeroSealProps) {
  const heading = <h1 data-heritage={headingHook} className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
  return (
    <section data-slot="page-hero-seal" className={cn('border-b-[3px] border-lca-gold bg-brand-navy text-white', className)}>
      <div
        className={cn(
          'mx-auto max-w-6xl px-6',
          size === 'compact' ? 'pt-5' : 'pt-6',
          children ? 'pb-0' : size === 'compact' ? 'pb-8' : 'pb-10',
        )}
      >
        {trail && trail.length > 1 ? (
          <HeroTrail trail={trail} />
        ) : (
          backTo && (
            <Link
              to={backTo.to}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/70 transition-colors hover:text-lca-gold"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" /> {backTo.label}
            </Link>
          )
        )}

        {eyebrow && (
          <div className="mb-1 mt-2 block w-fit rounded-full border border-lca-gold/50 bg-lca-gold/15 px-2.5 py-0.5 text-[10px] text-gold-on-dark-badge">
            {eyebrow}
          </div>
        )}

        <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-7 sm:gap-y-1">
          <div className="sm:row-span-3 sm:self-center"><PageSeal /></div>
          <div className="min-w-0 sm:col-start-2">
            {since && (
              <p data-slot="since-1915" className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-white/70">
                <span aria-hidden="true" className="h-px w-6 bg-lca-gold" />
                Since 1915
              </p>
            )}
            {badges ? (
              <div className="flex flex-wrap items-center gap-2">
                {heading}
                {badges}
              </div>
            ) : (
              heading
            )}
          </div>
          {subtitle && (
            <p className="col-span-full max-w-xl text-sm leading-relaxed text-white/60 sm:col-span-1 sm:col-start-2">{subtitle}</p>
          )}
          {meta && (
            <div className="col-span-full flex flex-col gap-2 text-sm text-white/70 sm:col-span-1 sm:col-start-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
              {meta}
            </div>
          )}
          {aside && (
            <div className={cn('col-span-full min-w-0 sm:col-span-1 sm:col-start-3 sm:row-span-3 sm:row-start-1', asideAlign === 'end' ? 'sm:self-end' : 'sm:self-start')}>{aside}</div>
          )}
        </div>

        {children && <div className="mt-4 border-t border-white/10 py-2">{children}</div>}
      </div>
    </section>
  )
}
