// src/components/announce/RequestStatusLine.tsx
//
// A request's state as one line of plain text (WS16 part 3, change F):
// "Asked on Sat, Jan 9, 2027", "Being written", "Being sent", "Sent to 412
// people on Sat, Jan 9, 2027", a sent announcement that reached no one in
// its own words, or the closed reason of a withdrawn or declined request,
// drawn as text. Nothing for no request. The words are
// requestStateWords's, in domain/mail/announceRequests.ts. Part of change
// F's contract with the clubs stream's change G. A status region, so a
// change of state is read aloud once.
import { requestStateWords, type RequestState } from '@domain/mail/announceRequests'
import { cn } from '@/lib/utils'

export interface RequestStatusLineProps {
  state: RequestState
  askedAt?: string | null
  sentCount?: number | null
  sentAt?: string | null
  closedReason?: string | null
  className?: string
}

export function RequestStatusLine({ state, askedAt, sentCount, sentAt, closedReason, className }: RequestStatusLineProps) {
  const words = requestStateWords({ state, askedAt, sentCount, sentAt, closedReason })
  return (
    <p role="status" className={cn('text-[15px] text-ink', className)}>
      {words ?? ''}
    </p>
  )
}
