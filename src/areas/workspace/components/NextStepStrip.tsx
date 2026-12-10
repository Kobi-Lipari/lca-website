// src/areas/workspace/components/NextStepStrip.tsx
//
// Above every stage: the steps of a round, numbered, and one big button at a
// time. Confirm the results (the button opens the round), pair the next round
// (which waits until every result is in, as the pairing endpoint holds), then
// the pairings are on the public page.
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { NextStep } from '../consoleState'

export function NextStepStrip({ step, busy, canPair, onAction }: {
  step: NextStep
  busy: boolean
  /** Whether the viewer may pair and enter results. */
  canPair: boolean
  onAction: () => void
}) {
  const at = step.key === 'results' ? 0 : step.key === 'pair' || step.key === 'checkin' ? 1 : -1
  const label = step.key === 'results' ? `${step.action} · ${step.detail}` : step.action
  const opensStage = step.key === 'results' || step.key === 'closeout'
  return (
    <section aria-label="Next step" className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
      <ol className="flex flex-1 flex-wrap gap-x-6 gap-y-2 text-sm">
        {['Confirm results', 'Pair the next round', 'Players see it'].map((text, i) => (
          <li key={text} aria-current={i === at ? 'step' : undefined} className={cn(i === at ? 'font-semibold text-ink' : 'text-ink-muted')}>
            <span className="mr-2 inline-flex size-6 items-center justify-center rounded-full border text-xs font-bold">{i + 1}</span>
            {text}
            {i === at && step.detail && step.key !== 'results' ? <span className="ml-2 font-mono text-xs">· {step.detail}</span> : null}
          </li>
        ))}
      </ol>
      {step.key !== 'done' && (
        <Button type="button" variant="gold" size="lg" className="min-h-12" disabled={busy || (!canPair && !opensStage)} onClick={onAction}>
          {busy ? 'Working…' : label}
        </Button>
      )}
    </section>
  )
}
