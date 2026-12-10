// src/areas/scanner/components/KitPage.tsx
//
// One US Letter page of the printed notation kit (WS15 part 8). On screen it
// is a card on the page's surface, as wide as the paper at most; printed it
// is the paper itself, in black ink, inside the half inch margin KitPageStyle
// sets. Every page after the first starts a new sheet of paper.

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** The paper and its margins, for any page that prints the kit's sheets. */
export function KitPageStyle() {
  return <style>{'@page { size: letter; margin: 0.5in; }'}</style>
}

export interface KitPageProps {
  /** The page's name for a screen reader, since several pages can sit on one screen. */
  label: string
  /** Starts a new sheet of paper when printed: every page but the first. */
  breakBefore?: boolean
  className?: string
  children: ReactNode
}

export function KitPage({ label, breakBefore = false, className, children }: KitPageProps) {
  return (
    <section
      data-slot="kit-page"
      aria-label={label}
      className={cn(
        'mx-auto w-full max-w-[8.5in] rounded-md border bg-card p-4 text-card-foreground shadow-sm sm:p-[0.5in]',
        'print:max-w-none print:rounded-none print:border-0 print:bg-transparent print:p-0 print:text-black print:shadow-none',
        breakBefore && 'mt-6 print:mt-0 print:break-before-page',
        className,
      )}
    >
      {children}
    </section>
  )
}
