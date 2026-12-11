// src/areas/workspace/components/ConsoleBackupPanel.tsx
//
// "Download my event file": the roster, pairings, results and the outbox as one
// file, the standings as a CSV, and a note of the copy the console kept when the
// last round closed.
import { formatTime } from '@domain/format'

const BUTTON = 'inline-flex min-h-11 items-center rounded-md border border-ink bg-background px-3 text-sm font-semibold text-ink hover:bg-muted'

export function ConsoleBackupPanel({ onFile, onCsv, kept, onKept }: {
  onFile: () => void
  onCsv: () => void
  /** The file kept when a round closed: which round and when. */
  kept: { round: number; savedAt: string } | null
  onKept: () => void
}) {
  return (
    <section aria-labelledby="backup-h" className="rounded-xl border bg-card p-4">
      <h2 id="backup-h" className="text-base font-bold text-ink">Your event file</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Everything on this screen in one file: the players, pairings, results and anything still waiting to upload, with the standings inside. Keep a copy off this device.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={BUTTON} onClick={onFile}>Download my event file</button>
        <button type="button" className={BUTTON} onClick={onCsv}>Standings (CSV)</button>
        {kept && (
          <button type="button" className={BUTTON} onClick={onKept}>
            Saved after round {kept.round} closed, {formatTime(kept.savedAt)}: download again
          </button>
        )}
      </div>
    </section>
  )
}
