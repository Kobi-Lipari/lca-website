// src/areas/workspace/components/ConsoleAttentionList.tsx
//
// The console's "Needs your attention" list: results entered on this device
// that the server did not take. A conflict (the board holds a different result
// than the one the director saw) asks which to keep; a refusal says why and
// offers to try again or take the change back. Nothing here goes away on its
// own: the next save does not clear it.
import { formatTime } from '@domain/format'
import type { OutboxEntry } from '../consoleOutbox'

const BUTTON = 'inline-flex min-h-11 items-center rounded-md border border-ink bg-background px-3 text-sm font-semibold text-ink hover:bg-muted'

export function ConsoleAttentionList({ entries, onResolve, onRetry, onDismiss }: {
  entries: readonly OutboxEntry[]
  onResolve: (key: string, choice: 'kept_server' | 'used_mine') => void
  onRetry: (key: string) => void
  onDismiss: (key: string) => void
}) {
  if (entries.length === 0) return null
  return (
    <section aria-labelledby="attention-h" className="rounded-xl border border-warn-300 bg-warn-50 p-4 text-warn-950">
      <h2 id="attention-h" className="text-base font-bold">Needs your attention</h2>
      <ul className="mt-2 space-y-3">
        {entries.map((e) => {
          const at = formatTime(new Date(e.createdAt).toISOString())
          return (
            <li key={e.key} className="space-y-2 text-sm">
              {e.state === 'conflict' ? (
                <>
                  <p>
                    {e.label}: you entered <strong>{e.result}</strong> on this device at {at}, and the server now has <strong>{e.serverResult}</strong>{e.serverEnteredBy ? ` (entered by ${e.serverEnteredBy}${e.serverEnteredAt ? ` at ${formatTime(e.serverEnteredAt)}` : ''})` : ''}.
                    Nothing was changed.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={BUTTON} onClick={() => onResolve(e.key, 'kept_server')}>Keep server ({e.serverResult})</button>
                    <button type="button" className={BUTTON} onClick={() => onResolve(e.key, 'used_mine')}>Use mine ({e.result})</button>
                  </div>
                </>
              ) : (
                <>
                  <p>{e.label} was not saved: {e.message}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={BUTTON} onClick={() => onRetry(e.key)}>Try again</button>
                    <button type="button" className={BUTTON} onClick={() => onDismiss(e.key)}>Take it back</button>
                  </div>
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
