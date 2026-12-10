// src/areas/eventday/EventDayCard.tsx
//
// The member's event-day card (WS13, behind eventDayCard): for each event the
// signed-in person is in (or, as a parent, their children are), where it
// stands in the shared event-mode words, and each player's line of the day.
// Round, board, colour and result show as the endpoint sends them (WS07 fills
// them in); until then the card says what the entry is and what comes next,
// and never a guess. The stamp "Updated 11:04 AM" is the time the answer on
// screen was read, and when the last ask failed it says so in words:
// "No connection. Showing what we had at 11:04 AM." Nothing moves when it
// does: the stamp's line is always drawn. A director's or an admin's item
// shows the event line and its links, never a player's data.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import type { EventModeResponse } from '@domain/contracts/eventMode'
import { formatTime } from '@/lib/format'
import { dayCard } from './eventDayModel'
import type { EventDayState } from './useEventDay'

export function EventDayCards({ state, onRetry }: { state: EventDayState; onRetry: () => void }) {
  if (state.kind === 'loading') {
    return (
      <p role="status" className="min-h-[7rem] text-sm text-ink-muted">
        Checking today’s events…
      </p>
    )
  }
  if (state.kind === 'failed') {
    return (
      <div role="alert" className="min-h-[7rem] rounded-xl border border-bad-200 bg-bad-50 p-4 text-bad-900">
        <p className="font-semibold">Couldn’t check today’s events</p>
        <p className="mt-1 text-sm">Check your connection and try again.</p>
        <button type="button" onClick={onRetry} className="mt-3 inline-flex min-h-11 items-center rounded-md border border-bad-900 px-4 text-sm font-semibold">
          Try again
        </button>
      </div>
    )
  }
  if (state.kind === 'none') {
    return <p className="text-ink-muted">You’re not in an event right now. When you are, today’s round, board and result show here.</p>
  }
  return <Cards data={state.data} asOf={state.asOf} stale={state.stale} />
}

function Cards({ data, asOf, stale }: { data: EventModeResponse; asOf: number; stale: boolean }) {
  const stamp = formatTime(new Date(asOf))
  // The status line is spoken once when it changes, and never on every poll.
  const spoken = `${stale ? 'No connection. Showing what we had at ' : 'Updated '}${stamp}${stale ? '.' : ''}`
  const [announce, setAnnounce] = useState('')
  const first = useRef(true)
  const keys = data.items.map((i) => i.key).join('|')
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    // Set on the next tick, so the effect itself sets no state.
    const id = window.setTimeout(() => setAnnounce('Today’s events changed.'), 0)
    return () => window.clearTimeout(id)
  }, [keys])

  return (
    <div className="grid gap-4">
      <p className="min-h-5 text-sm font-medium text-ink-muted" data-stale={stale ? 'true' : undefined}>
        {spoken}
      </p>
      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>
      <ul className="grid gap-4">
        {data.items.map((item) => {
          const card = dayCard(item)
          return (
            <li key={card.key} className="rounded-2xl border-2 border-line-on-navy bg-brand-navy p-5 text-on-navy shadow-md" data-live={card.live ? 'true' : undefined}>
              <h3 className="break-words text-xl font-extrabold leading-snug">{card.name}</h3>
              <p className="mt-1 text-base font-semibold text-on-navy">{card.line}</p>
              {card.rows.length > 0 && (
                <ul className="mt-4 grid gap-3">
                  {card.rows.map((row) => (
                    <li key={row.memberId} className="rounded-lg border border-line-on-navy p-3">
                      <p className="text-lg font-bold">{row.who}</p>
                      {row.facts.length > 0 && <p className="mt-1 text-base">{row.facts.join(' · ')}</p>}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
                {card.links.map((l) => (
                  <Link key={l.to} to={l.to} className="inline-flex min-h-11 items-center text-base font-semibold text-on-navy underline underline-offset-4">
                    {l.label}
                  </Link>
                ))}
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
