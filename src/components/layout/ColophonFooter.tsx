// src/components/layout/ColophonFooter.tsx
//
// The colophon footer of the home page's design (build spec 5.10, behind
// footerColophon), which Footer.tsx draws in the place of the new footer
// (SiteFooter.tsx). It is a file of its own so the navy footer's own rules
// (its ground, its colours, its ring) stay that footer's alone. The facts of
// its italic line are the footer's TRUST_FACTS (src/components/layout/mastheadParts.ts,
// which both read).
import { lazy, useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { AppearanceControl } from '@/components/AppearanceControl'
import { LcaLogo } from '@/components/LcaLogo'
import { FooterLegalRow } from '@/components/OrgDetails'
import { OnDemand } from '@/components/layout/OnDemand'
import { useOnDemandPart } from '@/components/layout/headerParts'
import { TRUST_FACTS, colophonLinks } from '@/components/layout/mastheadParts'
import { useTabletScreen, useWideScreen } from '@/hooks/useWideScreen'
import { navEntry } from '@/lib/nav'
import { cn } from '@/lib/utils'

/** The donation dialog, fetched the first time Donate is pressed. */
const DonateDialog = lazy(() => import('@/components/DonateButton').then((m) => ({ default: m.DonateDialog })))

/**
 * The colophon footer (build spec 5.10, behind footerColophon), which
 * Footer.tsx draws in the place of the footer above: centered on the page's
 * own ground under a 3 pixel double rule, the logo with the name in Fraunces,
 * the italic line made of the same trust facts the footer above shows
 * (TRUST_FACTS), one row of links, and the
 * Appearance choice as a line. The links come from src/lib/nav.ts by id
 * (mastheadParts.ts); Donate opens the donation dialog until the Give page
 * exists, as the footer's does. Its colours are the spec's Heritage tokens
 * (src/styles/homeHeritage.css), and the phone's dock keeps its room under it
 * as under the footer above (src/index.css).
 */
export function ColophonFooter() {
  const wide = useWideScreen()
  const tablet = useTabletScreen()
  const phone = !(wide || tablet)
  const appearanceLabel = useId()
  const donation = useOnDemandPart()
  const donateFrom = useRef<HTMLElement | null>(null)
  const donate = navEntry('donate')
  const links = colophonLinks()
  // The facts in the order the spec reads them: the community line first, then the affiliate.
  const line = [TRUST_FACTS[1], TRUST_FACTS[0]].join(' · ')
  const linkClass = 'inline-flex min-h-11 items-center rounded-md px-1 underline-offset-4 hover:underline focus-visible:underline'

  return (
    <footer
      data-slot="site-footer"
      data-variant="colophon"
      data-home-heritage=""
      data-ring-ground="light"
      className={cn('border-t-[3px] border-(--hh-ink) text-center [border-top-style:double] print:hidden', phone ? 'px-[18px] py-7' : tablet ? 'px-7 py-[34px]' : 'px-10 py-11')}
    >
      {donate.href === null && donation.drawn && (
        <OnDemand
          notice="The donation form could not be loaded. Reload the page to try again."
          onFailed={() => donation.setOpen(false)}
          returnFocus={() => donateFrom.current}
          tries={donation.tries}
        >
          <DonateDialog open={donation.open} onOpenChange={donation.setOpen} returnFocus={() => donateFrom.current} />
        </OnDemand>
      )}
      <div className="mx-auto max-w-[1120px]">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <LcaLogo width={44} height={44} alt="" />
          <span className="hh-head text-2xl leading-[1.1] tracking-[-0.01em]">The Louisiana Chess Association</span>
        </div>
        <p data-slot="trust-line" className="mt-2.5 text-base italic text-(--hh-mute)">
          {line}
        </p>
        <nav aria-label="Footer" className="mt-4 flex flex-wrap items-center justify-center gap-x-5 text-sm font-medium">
          {links.map((link) =>
            link.href === null ? (
              <button
                key={link.id}
                type="button"
                onClick={(event) => {
                  donateFrom.current = event.currentTarget
                  donation.show()
                }}
                className={linkClass}
              >
                {link.label}
              </button>
            ) : (
              <Link key={link.id} to={link.href} className={linkClass}>
                {link.label}
              </Link>
            ),
          )}
        </nav>
        <AppearanceControl labelId={appearanceLabel} on="light" line className="mt-3" />
        <FooterLegalRow tone="light" className="mt-3 items-center" />
      </div>
    </footer>
  )
}

/**
 * The navy family's colophon (navyFamily, option 1B of the header and footer
 * options): the cream strip at the top of the one footer every page draws,
 * with the full-colour logo over the association's name in Fraunces and the
 * italic line of the trust facts, the same line the colophon above reads.
 * SiteFooter.tsx draws it above its navy columns, inside its own footer, so
 * the page keeps one footer. It is written here, beside the colophon, as the
 * logo's places are (D1: the full-colour logo in the footer). Its ground is
 * the Heritage scope's second paper, set on the element itself, since the
 * scope's own rule paints its first.
 */
export function FamilyColophon() {
  const wide = useWideScreen()
  const tablet = useTabletScreen()
  const phone = !(wide || tablet)
  const line = [TRUST_FACTS[1], TRUST_FACTS[0]].join(' · ')
  return (
    <div
      data-slot="footer-colophon"
      data-home-heritage=""
      data-ring-ground="light"
      style={{ background: 'var(--hh-bg2)' }}
      className={cn('text-center', phone ? 'px-[18px] py-7' : 'px-8 py-9')}
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2.5">
        <LcaLogo width={56} height={56} alt="" />
        <p className="hh-head text-[22px] leading-[1.15] tracking-[-0.01em]">The Louisiana Chess Association</p>
        <p data-slot="colophon-line" className="text-[15px] italic text-(--hh-mute)">
          {line}
        </p>
      </div>
    </div>
  )
}
