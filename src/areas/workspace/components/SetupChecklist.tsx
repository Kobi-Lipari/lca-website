// src/areas/workspace/components/SetupChecklist.tsx
//
// The setup checklist, one step at a time: a band with the status in words and
// where the person is, the steps rail, the step in the middle (a ScrollPanel,
// so a long step scrolls inside it and the rail never leaves view) with a foot
// bar, and the preview. There is no jump list. The fields of a step are saved
// where they are saved today, on the manage page's tabs; a step names its tab
// and opens it. Publish waits, with its reason in words, for the required steps.
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { ScrollPanel } from '@/components/ScrollPanel'
import { Button } from '@/components/ui/button'
import { buildSetupSteps, publishBlockers, type SetupSource, type SetupStepId } from '../setupSteps'
import { SetupPreview } from './SetupPreview'
import { SetupStepsRail } from './SetupStepsRail'

export function SetupChecklist({ eventId, source, initialStep }: {
  eventId: string
  source: SetupSource
  initialStep?: SetupStepId
}) {
  const steps = buildSetupSteps(source)
  const [current, setCurrent] = useState<SetupStepId>(initialStep ?? steps.find((s) => s.status === 'To do')?.id ?? 'basics')
  const at = Math.max(0, steps.findIndex((s) => s.id === current))
  const step = steps[at]
  const blockers = publishBlockers(steps)
  const go = (i: number) => setCurrent(steps[Math.min(steps.length - 1, Math.max(0, i))].id)
  const manage = (tab: string | null) => `/admin/tournaments/${eventId}${tab ? `?tab=${tab}` : ''}`

  return (
    <div className="space-y-4">
      <header data-ground="dark" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-navy p-5 text-white">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-white/80">{source.published ? 'Published' : 'Draft'}</p>
          <h1 className="text-2xl font-bold">{source.name || 'Untitled event'}</h1>
          <p className="text-sm text-white/90">Step {step.number} of {steps.length} · {step.title}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/tournaments/${eventId}`} className="inline-flex min-h-11 items-center rounded-md border border-white/40 px-3 text-sm hover:underline">Preview public page</Link>
          <Button asChild variant="gold" className="min-h-11" disabled={blockers.length > 0}>
            <Link to={manage('registration')} aria-disabled={blockers.length > 0} onClick={(e) => { if (blockers.length > 0) e.preventDefault() }}>Publish</Link>
          </Button>
        </div>
        {blockers.length > 0 && <p className="basis-full text-sm text-white/90">Publish waits for: {blockers.join(', ')}.</p>}
      </header>
      <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)_16rem]">
        <SetupStepsRail steps={steps} current={current} onSelect={setCurrent} />
        <section aria-labelledby="step-h" className="rounded-xl border bg-card">
          <ScrollPanel label={`Step ${step.number}: ${step.title}`} className="p-4">
            <h2 id="step-h" className="text-lg font-bold text-ink">{step.number}. {step.title}</h2>
            <p className="mt-2 text-sm text-ink">{step.summary}</p>
            <p className="mt-1 text-sm text-ink-muted">Status: {step.status}.</p>
            {step.tab ? (
              <Button asChild variant="outline" className="mt-4 min-h-11">
                <Link to={manage(step.tab)}>Edit these fields</Link>
              </Button>
            ) : (
              <p className="mt-4 text-sm text-ink-muted">{step.id === 'directors' ? 'Directors are named from the event’s Directors list in Admin.' : 'Nothing to set here yet.'}</p>
            )}
          </ScrollPanel>
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-t px-4 py-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={at === 0} onClick={() => go(at - 1)}>Back</Button>
            <Button type="button" variant="gold" className="min-h-11" disabled={at === steps.length - 1} onClick={() => go(at + 1)}>Next step</Button>
          </div>
        </section>
        <SetupPreview source={source} step={step} />
      </div>
    </div>
  )
}
