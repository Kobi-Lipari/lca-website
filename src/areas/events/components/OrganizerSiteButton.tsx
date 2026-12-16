// src/areas/events/components/OrganizerSiteButton.tsx
//
// The one button that sends a visitor to an outside organizer's own page to
// register. The preview beside the list and the event page both draw it, so the words, the outbound mark and the
// "opens in a new tab" note for screen readers are the same wherever it shows.
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** The words on the button. */
export const ORGANIZER_SITE_WORDS = "Register on the organizer's site"

export function OrganizerSiteButton({ href }: { href: string }) {
  return (
    <Button asChild className="min-h-11" data-slot="organizer-site-button">
      <a href={href} target="_blank" rel="noopener noreferrer">
        {ORGANIZER_SITE_WORDS} <ExternalLink className="size-4" aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </Button>
  )
}
