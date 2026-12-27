// src/components/LoadNotice.tsx
//
// What a page says while its answer is slow or when it did not come: plain words and Try again. Never a spinner
// without end, and never the machine's own error text.
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function LoadNotice({ words, onRetry, alert = false, className }: { words: string; onRetry: () => void; alert?: boolean; className?: string }) {
  return (
    <div role={alert ? 'alert' : 'status'} className={cn('flex flex-col items-center gap-3 rounded-lg border border-hairline bg-surface px-4 py-6 text-center', className)}>
      <p className="text-base text-ink">{words}</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>Try again</Button>
    </div>
  )
}
