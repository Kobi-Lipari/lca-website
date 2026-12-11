// src/areas/membership/components/HouseholdLabel.tsx
//
// The navy label on the Family card that names it a membership for a
// household, white words on the brand navy in every look and in dark mode
// (householdLook.ts has the rest of the card's look).
import type { ComponentProps } from 'react'
import { Users } from 'lucide-react'
import { cn } from '@/lib/utils'

export function HouseholdLabel({ className, ...rest }: ComponentProps<'span'>) {
  return (
    <span
      {...rest}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-brand-navy px-2.5 py-0.5 text-xs font-medium text-on-navy',
        className,
      )}
    >
      <Users aria-hidden="true" className="size-3.5" />
      Household
    </span>
  )
}
