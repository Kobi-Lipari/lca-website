// src/components/home/SideCard.tsx
//
// The frame every side card shares (build spec 5.4): a card with a 1px line, 10px corners,
// 18px of padding and a caps label first. The card's own heading is the h3 inside it.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

/** Fraunces for the headings the homepage sets in it; the heading font of the site stands in while the face is not loaded. */
export const HOME_HEADING = "font-[Fraunces,Georgia,serif] font-semibold leading-[1.1] tracking-[-0.01em]"

export function SideCard({ label, labelId, soft = false, className, children }: { label: string; labelId: string; soft?: boolean; className?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={labelId} data-side-card="" className={cn('rounded-[10px] border border-hairline p-[18px] text-ink', soft ? 'bg-surface-2' : 'bg-surface', className)}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">{label}</p>
      {children}
    </section>
  )
}

/** A card's heading: Geist 600 at 16px, the id its section is labelled by. */
export function SideCardTitle({ id, children }: { id: string; children: ReactNode }) {
  return <h3 id={id} className="mt-2 text-base leading-[1.3] font-semibold text-ink">{children}</h3>
}

/** The gold text link at the foot of a card, Geist 600 14px, its arrow a plain character. */
export function SideLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="mt-2.5 inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink hover:underline">{children}</Link>
}
