// src/areas/workspace/components/ConsoleReadyPanel.tsx
//
// "Get ready for offline": the button, and what it found. Ready says when and
// for how many players; anything missing is listed in words, each with what to
// do about it.
import { formatTime } from '@domain/format'
import { cn } from '@/lib/utils'
import { isReady, type Readiness } from '../prepareOffline'

const BUTTON = 'inline-flex min-h-11 items-center rounded-md border border-ink bg-background px-3 text-sm font-semibold text-ink hover:bg-muted disabled:opacity-60'

export function ConsoleReadyPanel({ readiness, running, onRun, onUpdate }: {
  readiness: Readiness | null
  running: boolean
  onRun: () => void
  /** Offered only when a newer version of the offline app waits, nothing waits to upload and no event is live. */
  onUpdate?: () => void
}) {
  const ready = readiness ? isReady(readiness) : false
  return (
    <section aria-labelledby="ready-h" className="rounded-xl border bg-card p-4">
      <h2 id="ready-h" className="text-base font-bold text-ink">Get ready for offline</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Do this the day before, with a signal. It keeps the players, pairings, results, standings and print pages on this device and checks that this page can be reloaded with no signal.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={BUTTON} onClick={onRun} disabled={running}>{running ? 'Getting ready…' : readiness ? 'Check again' : 'Get ready for offline'}</button>
        <p role="status" className="text-sm font-medium text-ink">
          {running ? 'Saving everything to this device…'
            : !readiness ? 'Not done yet on this device.'
            : ready ? `Ready, saved ${formatTime(readiness.savedAt)}, ${readiness.players} player${readiness.players === 1 ? '' : 's'}`
            : `Not ready: ${readiness.items.filter((i) => !i.ok && !i.optional).length} thing${readiness.items.filter((i) => !i.ok && !i.optional).length === 1 ? '' : 's'} missing`}
        </p>
      </div>
      {onUpdate && !running && (
        <div className="mt-2">
          <p className="text-sm text-ink-muted">A newer version of the site is ready on this device. Nothing is live and nothing waits to upload, so it is safe to switch now.</p>
          <button type="button" className={`${BUTTON} mt-1`} onClick={onUpdate}>Update now</button>
        </div>
      )}
      {readiness && !running && (
        <ul className="mt-2 space-y-1 text-sm">
          {readiness.items.map((i) => (
            <li key={i.key} className={cn(i.ok ? 'text-ink' : i.optional ? 'text-ink-muted' : 'text-bad-800')}>
              <span aria-hidden="true">{i.ok ? '✓' : i.optional ? '–' : '✗'}</span> {i.label}{i.ok ? '' : `: ${i.missing}`}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
