// src/components/CancelledTag.tsx
//
// The tag a list draws for a cancelled event: the word, with the closed tag's mark and colours.
import { StatusBadge } from '@/components/StatusBadge'
import { CANCELLED_WORD } from '@domain/events/cancelled'

export function CancelledTag({ className }: { className?: string }) {
  return <StatusBadge status="closed" on="light" className={className}>{CANCELLED_WORD}</StatusBadge>
}
