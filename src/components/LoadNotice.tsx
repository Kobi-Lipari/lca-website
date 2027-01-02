// src/components/LoadNotice.tsx
//
// What a page says while its answer is slow or when it did not come: plain words and Try again. Never a spinner
// without end, and never the machine's own error text.
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { SLOW_WORDS } from '@/hooks/useSlow'
import { cn } from '@/lib/utils'

export function LoadNotice({ words, onRetry, alert = false, className }: { words: string; onRetry: () => void; alert?: boolean; className?: string }) {
  return (
    <div role={alert ? 'alert' : 'status'} className={cn('flex flex-col items-center gap-3 rounded-lg border border-hairline bg-surface px-4 py-6 text-center', className)}>
      <p className="text-base text-ink">{words}</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>Try again</Button>
    </div>
  )
}

/** A tournament's page that is slow to answer: its title and the way back stay, over the slow notice. */
export function SlowPage({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div>
      <PageHero title={title} trail={[{ label: 'Home', to: '/' }, { label: 'Tournaments', to: '/tournaments' }, { label: title }]} />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12"><LoadNotice words={SLOW_WORDS} onRetry={onRetry} /></div>
    </div>
  )
}
