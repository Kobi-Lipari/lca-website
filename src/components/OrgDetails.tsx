// src/components/OrgDetails.tsx
//
// What Admin's Site settings hold under "Organization details" (legal name, status line, mailing address, contact
// email, phone), drawn where the public site shows them: the footer's legal row (FooterLegalRow) and a block on
// Contact, Run a tournament and Support (OrgDetailsBlock). Only a part that is filled in is drawn; with nothing
// entered the block draws nothing at all, and the legal row keeps its copyright line and its links alone. No
// placeholder ever stands in for a missing detail.
//
// Every line is at least 14 pixels and every link is a 44 pixel target.
import { Link } from 'react-router-dom'
import { FEATURES } from '@/lib/features'
import { useOrgDetails } from '@/lib/siteSettings'
import { orgName } from '@domain/settings/orgDetails'
import { cn } from '@/lib/utils'

/** The three legal pages in the order the footer links them. */
export const LEGAL_LINKS = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Accessibility', href: '/accessibility' },
] as const

const TARGET = 'inline-flex min-h-11 items-center underline underline-offset-4 hover:no-underline focus-visible:no-underline'

/**
 * The block of details on Contact, Run a tournament and Support: the name, status line, address, email and phone that
 * are filled in. Draws nothing while none is.
 */
export function OrgDetailsBlock({ className }: { className?: string }) {
  const details = useOrgDetails()
  if (!details) return null
  return (
    <section aria-label="About the association" data-slot="org-details" className={cn('space-y-1 text-base text-ink', className)}>
      {details.legalName && <p className="font-semibold">{details.legalName}</p>}
      {details.statusLine && <p>{details.statusLine}</p>}
      {details.mailingAddress && <p className="whitespace-pre-line">{details.mailingAddress}</p>}
      {details.contactEmail && (
        <p><a href={`mailto:${details.contactEmail}`} className={cn(TARGET, 'font-semibold')}>{details.contactEmail}</a></p>
      )}
      {details.phone && (
        <p><a href={`tel:${details.phone.replace(/[^\d+]/g, '')}`} className={cn(TARGET, 'font-semibold')}>{details.phone}</a></p>
      )}
    </section>
  )
}

/**
 * The footer's legal row: the copyright line with the year and the organization's name, then, with legalPages on, links
 * to Privacy, Terms and Accessibility, then whichever of the status line, mailing address and contact email are filled.
 * `rights` adds "All rights reserved." to the line, as today's footer has always said it. `tone` is the ground it sits
 * on: the navy footers' white words, or the colophon's own ink.
 */
export function FooterLegalRow({ rights = false, tone = 'navy', className }: { rights?: boolean; tone?: 'navy' | 'light'; className?: string }) {
  const details = useOrgDetails()
  const year = new Date().getFullYear()
  const name = orgName(details)
  const link = tone === 'navy' ? 'text-white' : 'text-(--hh-ink)'
  const words = tone === 'navy' ? 'text-white/80' : 'text-(--hh-mute)'
  return (
    <div data-slot="footer-legal" className={cn('flex flex-col gap-1 text-sm leading-normal', words, className)}>
      <p>© {year} {name}{name.endsWith('.') ? '' : '.'}{rights ? ' All rights reserved.' : ''}</p>
      {FEATURES.legalPages && (
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5">
          {LEGAL_LINKS.map((l) => (
            <Link key={l.href} to={l.href} className={cn(TARGET, link)}>{l.label}</Link>
          ))}
        </nav>
      )}
      {details?.statusLine && <p>{details.statusLine}</p>}
      {details?.mailingAddress && <p className="whitespace-pre-line">{details.mailingAddress}</p>}
      {details?.contactEmail && (
        <p><a href={`mailto:${details.contactEmail}`} className={cn(TARGET, link)}>{details.contactEmail}</a></p>
      )}
    </div>
  )
}

/**
 * Today's footer's copyright line exactly as it has always been (a paragraph of 14 pixel white words with the year, the
 * name and "All rights reserved."), until there is something more to say: legal links with legalPages on, or any
 * organization detail filled in. Then it is the full legal row.
 */
export function TodaysLegalRow() {
  const details = useOrgDetails()
  if (!details && !FEATURES.legalPages) {
    return <p className="text-sm text-white/50">© {new Date().getFullYear()} Louisiana Chess Association. All rights reserved.</p>
  }
  return <FooterLegalRow rights />
}
