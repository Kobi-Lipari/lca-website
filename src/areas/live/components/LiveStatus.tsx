// src/areas/live/components/LiveStatus.tsx
//
// "Updated 1 min ago" with a Refresh button. The words come from the time of
// the last answer and WS01's useNow, so they stay true while the page is open.
import { useNow } from '@/hooks/useNow'
import { updatedWords } from '../updatedWords'

export function LiveStatus({ checkedAt, onRefresh }: { checkedAt: number | null; onRefresh: () => void }) {
  const [now] = useNow(15_000)
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground print:hidden" data-testid="live-status">
      <span role="status">{updatedWords(checkedAt, now)}</span>
      <button type="button" onClick={onRefresh} className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-foreground underline underline-offset-2">
        Refresh
      </button>
    </div>
  )
}
