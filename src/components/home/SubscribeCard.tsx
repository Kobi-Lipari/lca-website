// src/components/home/SubscribeCard.tsx
//
// NEVER MISS ONE (build spec 5.4): the LCA calendar for a phone. The Subscribe button opens the site's own
// webcal feed (the address the Tournaments page's own "Subscribe to this list" uses), which Google, Apple and
// Outlook calendars keep up to date by themselves.
import { feedAddress } from '@/areas/events/components/discovery/eventsView'
import { SideCard, SideCardTitle } from '@/components/home/SideCard'

export function SubscribeCard({ host, labelId = 'side-subscribe' }: { host?: string; labelId?: string }) {
  const href = feedAddress('', host ?? (typeof window === 'undefined' ? 'louisianachess.org' : window.location.host))
  return (
    <SideCard label="Never miss one" labelId={labelId}>
      <SideCardTitle id={labelId}>Add the LCA calendar to your phone</SideCardTitle>
      <p className="mt-1 text-sm text-ink-muted">New events show up in Google, Apple or Outlook calendars by themselves.</p>
      <a href={href} className="mt-3 inline-flex min-h-11 items-center rounded-md border border-current px-4 text-sm font-semibold text-ink hover:bg-surface-2">Subscribe</a>
    </SideCard>
  )
}
