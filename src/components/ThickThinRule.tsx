// src/components/ThickThinRule.tsx
//
// The heritage pages' section divider. Since decision 119 softened the look
// it is one thin line of brand gold, 1px, on a light ground and on a navy
// band alike; the double navy rule it was is gone. The name and the props
// stay, so the pages that draw it are unchanged: `on` names the ground, and
// `edge` (which once put the thick line above or below) no longer changes
// the drawing. It is decoration, hidden from screen readers.

import { cn } from '@/lib/utils'

export interface ThickThinRuleProps {
  /** The ground it is drawn on: a light ground or a navy band. The line is brand gold on both. */
  on?: 'light' | 'navy'
  /** Kept for the pages that pass it; the thin line is the same at a section's start and its end. */
  edge?: 'open' | 'close'
  className?: string
}

export function ThickThinRule({ className }: ThickThinRuleProps) {
  return (
    <div
      aria-hidden="true"
      data-slot="thick-thin-rule"
      className={cn('h-px w-full bg-lca-gold', className)}
    />
  )
}
