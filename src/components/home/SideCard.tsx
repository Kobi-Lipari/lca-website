// src/components/home/SideCard.tsx
//
// The frame every side card shares (build spec 5.4): a card with a 1px line, 10px corners,
// 18px of padding and a caps label first. The card's own heading is the h3 inside it.
import type { ReactNode } from 'react'
import { lighterOn } from '@/components/home/lighterData'

/** Fraunces for the headings the homepage sets in it; the heading font of the site stands in while the face is not loaded. */
export const HOME_HEADING = "font-[family-name:var(--font-fraunces,Georgia,serif)] font-semibold leading-[1.1] tracking-[-0.01em]"

export function SideCard({ label, labelId, soft = false, children }: { label: string; labelId: string; soft?: boolean; children: ReactNode }) {
  const caps = <p className={`${lighterOn() ? 'text-xs' : 'text-[11px]'} font-semibold uppercase tracking-[0.1em] text-ink-muted`}>{label}</p>
  if (soft) {
    return <section aria-labelledby={labelId} data-side-card="" className="rounded-[10px] border border-hairline bg-surface-2 p-[18px] text-ink">{caps}{children}</section>
  }
  return <section aria-labelledby={labelId} data-side-card="" className="rounded-[10px] border border-hairline bg-surface p-[18px] text-ink">{caps}{children}</section>
}

/** A card's heading: Geist 600 at 16px, the id its section is labelled by. */
export function SideCardTitle({ id, children }: { id: string; children: ReactNode }) {
  return <h3 id={id} className="mt-2 text-base leading-[1.3] font-semibold text-ink">{children}</h3>
}
