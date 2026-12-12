// src/components/layout/PageHold.tsx
//
// The place a page keeps for the list it is still fetching. It is as tall as
// the window under the header, and while it is on the page the footer is not
// drawn (src/index.css, the rule for data-page-hold). Everything after it is
// therefore below the fold, and the footer comes with the content, so nothing
// a visitor can see moves when the list arrives, whether the list is taller
// or shorter than the window. src/App.tsx's own loading line does the same
// for a page's code; this is for a page's data, where the page itself draws
// the wait. --header-h is what the bar drawn writes (64 pixels, 56 on the
// phone); until it has measured itself the place stands at 64px.
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const HOLD_HEIGHT = 'min-h-[calc(100vh-var(--header-h,64px))]'

/** The mark alone, with no height of its own: the footer is left out for as long as it is on the page. For a part of a page that arrives late and is not at its end. */
export function HoldFooter() {
  return <span hidden data-page-hold="" />
}

export function PageHold({ children, as: Tag = 'div', className }: { children: ReactNode; as?: 'div' | 'section'; className?: string }) {
  return (
    <Tag data-page-hold="" className={cn(HOLD_HEIGHT, className)}>
      {children}
    </Tag>
  )
}
