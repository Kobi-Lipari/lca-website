// src/areas/live/components/UpdatedLine.tsx
//
// When the pairings on screen were last read, and Refresh, so a player in the hall can tell an old page from a new
// one without reloading the site. A refresh that fails keeps what is shown and says so.
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function UpdatedLine({ at, busy, failed, onRefresh }: { at: number; busy: boolean; failed: boolean; onRefresh: () => void }) {
  const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return (
    <div data-slot="updated-line" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 print:hidden">
      <p role="status" className="text-sm text-ink-muted">
        {failed ? `Could not refresh. Check your connection. Showing what was read at ${time}.` : `Updated at ${time}`}
      </p>
      <Button type="button" variant="outline" size="sm" className="min-h-11 px-3 text-sm" disabled={busy} onClick={onRefresh}>
        <RefreshCw aria-hidden="true" className={cn(busy && 'animate-spin motion-reduce:animate-none')} /> Refresh
      </Button>
    </div>
  )
}
