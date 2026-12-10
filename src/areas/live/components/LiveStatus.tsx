// src/areas/live/components/LiveStatus.tsx
//
// "Updated 1 min ago" with a Refresh button. The words come from the time of
// the last answer and WS01's useNow, so they stay true while the page is open
// without being announced each time the clock moves. A screen reader hears
// one short note only when the page's data has changed (its version).
import { useState } from 'react'
import { useNow } from '@/hooks/useNow'
import { updatedWords } from '../updatedWords'

export function LiveStatus({ checkedAt, onRefresh, version }: { checkedAt: number | null; onRefresh: () => void; version?: string }) {
  const [now] = useNow(15_000)
  const [seen, setSeen] = useState(version)
  const [note, setNote] = useState('')
  // A new version after the first is a real change; adjusting state while rendering avoids an effect.
  if (version !== seen) {
    setSeen(version)
    if (seen !== undefined && version !== undefined) {
      setNote(`Pairings and results updated at ${new Date(now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })}`)
    }
  }
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground print:hidden" data-testid="live-status">
      <span>{updatedWords(checkedAt, now)}</span>
      <span role="status" className="sr-only">{note}</span>
      <button type="button" onClick={onRefresh} className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-foreground underline underline-offset-2">
        Refresh
      </button>
    </div>
  )
}
