// src/areas/live/components/ReportResultSheet.tsx
//
// Report your result (WS07, resultReports): the sheet on a player's "Your game" card. Three choices (I won, Draw,
// I lost) naming the opponent, the promise that the TD confirms every result, and one Send button. It takes the
// player's side and a send function and draws no data of its own; the card that mounts it owns the game.
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { ReportedResult } from '../../../../domain/contracts/resultReports'
import { REPORT_WORDS, resultFor, resultText } from '../reportWords'

type Outcome = 'won' | 'draw' | 'lost'

const CHOICES: { outcome: Outcome; label: string }[] = [
  { outcome: 'won', label: 'I won' },
  { outcome: 'draw', label: 'Draw ½-½' },
  { outcome: 'lost', label: 'I lost' },
]

export interface ReportResultSheetProps {
  /** The side the signed-in player has in this game. */
  side: 'white' | 'black'
  opponentName: string
  /** Sends the report; a rejection's message is shown to the player. */
  onSend: (result: ReportedResult) => Promise<void>
  onCancel?: () => void
}

export function ReportResultSheet({ side, opponentName, onSend, onCancel }: ReportResultSheetProps) {
  const headingId = useId()
  const errorId = useId()
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!outcome || busy) return
    setBusy(true)
    setError(null)
    try {
      await onSend(resultFor(side, outcome))
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : REPORT_WORDS.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={headingId} className="rounded-lg border border-border bg-card p-4 text-card-foreground">
      <h2 id={headingId} className="text-lg font-semibold text-ink">{REPORT_WORDS.heading}</h2>
      <form onSubmit={submit} className="mt-3 space-y-4" aria-describedby={error ? errorId : undefined}>
        <fieldset className="space-y-2">
          <legend className="text-sm text-muted-foreground">How did your game against {opponentName} end?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {CHOICES.map((choice) => (
              <label
                key={choice.outcome}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm has-checked:border-ring has-checked:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-focus"
              >
                <input
                  type="radio"
                  name="outcome"
                  value={choice.outcome}
                  checked={outcome === choice.outcome}
                  onChange={() => setOutcome(choice.outcome)}
                  className="size-4 accent-primary"
                />
                <span>{choice.label}</span>
                {outcome === choice.outcome ? <span className="sr-only">, reported as {resultText(resultFor(side, choice.outcome))}</span> : null}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-muted-foreground">{REPORT_WORDS.promise}</p>
        {error ? <p id={errorId} role="alert" className="text-sm text-destructive">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="min-h-11 px-4" disabled={!outcome || busy}>
            {busy ? REPORT_WORDS.sending : REPORT_WORDS.send}
          </Button>
          {onCancel ? <Button type="button" variant="outline" className="min-h-11 px-4" onClick={onCancel}>Cancel</Button> : null}
        </div>
      </form>
    </section>
  )
}
