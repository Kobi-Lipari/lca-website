// src/pages/tournamentManage/CancelEventCard.tsx
//
// "Cancel event" on an event's Details tab (the cancelEvent switch): one
// step that marks the event cancelled, closes registration, emails every
// entrant with an address and then lists the entries whose fee was paid, so
// the people who make refunds know whom to refund. Nothing is deleted and no
// money moves. A cancelled event shows the same list, and can be restored.
// The rules and words are in domain/events/cancel.ts, shared with the server.
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cancelEvent, getEventCancel, restoreEvent } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { CANCEL_NOTE_MAX, moneyWords, type CancelAnswer, type CancelState, type RefundLine } from '@domain/events/cancel'

interface CancelEventCardProps {
  tournamentId: string
  eventName: string
  /** The event is completed: it cannot be cancelled. */
  finished: boolean
  /** When the event was cancelled, as the page's own read of the event has it, or null. */
  cancelledAt: string | null
  /** An LCA admin makes the refunds; anyone else is told who does. */
  canRefund: boolean
  /** Called after a cancel or a restore, so the page reads the event again. */
  onChanged: () => void | Promise<void>
  /** A view-only visitor, whom the server refuses the card's read: it is not asked, and the tab's fieldset holds every control. */
  viewOnly?: boolean
}

const METHOD_WORDS: Record<RefundLine['method'], string> = { card: 'Card', door: 'Cash or check' }

function RefundList({ state, canRefund }: { state: CancelState; canRefund: boolean }) {
  const { lines, totals } = state.refunds
  if (lines.length === 0) return <p className="text-sm text-muted-foreground">No entry fee was paid for this event, so there is nothing to refund.</p>
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-bold text-ink">Entry fees to refund ({lines.length})</h3>
      <p className="text-xs text-muted-foreground">
        {canRefund
          ? 'Nothing is refunded automatically. Refund card payments in the Stripe dashboard and cash or check by hand, then mark each entry refunded on the Registration tab.'
          : 'Nothing is refunded automatically. An LCA admin refunds card payments and marks them; return cash or check by hand.'}
      </p>
      <ul aria-label="Entry fees to refund" className="divide-y rounded-lg border">
        {lines.map((line) => (
          <li key={line.registrationId} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block break-words font-medium text-ink">{line.name}</span>
              <span className="block text-xs text-muted-foreground">
                {line.section} · {METHOD_WORDS[line.method]}{line.withdrawn ? ' · Withdrew earlier' : ''}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{line.amount === null ? 'Amount not recorded' : moneyWords(line.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink">
        By card: <strong>{moneyWords(totals.card)}</strong> · Cash or check: <strong>{moneyWords(totals.door)}</strong>
      </p>
      {canRefund && (
        <p className="text-sm">
          <Link className="inline-flex min-h-11 items-center font-medium underline underline-offset-4" to="/admin/payments">Card payments to check</Link>
        </p>
      )}
    </div>
  )
}

export function CancelEventCard({ tournamentId, eventName, finished, cancelledAt, canRefund, onChanged, viewOnly = false }: CancelEventCardProps) {
  const field = useId()
  const [state, setState] = useState<CancelState | null>(null)
  const [answer, setAnswer] = useState<CancelAnswer | null>(null)
  const [typed, setTyped] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (viewOnly) return
    let stale = false
    getEventCancel(tournamentId)
      .then((read) => { if (!stale) setState(read) })
      .catch((err) => { if (!stale) setProblem(err instanceof Error ? err.message : 'The cancellation details could not be read.') })
    return () => { stale = true }
  }, [tournamentId, viewOnly])

  const cancelled = state ? state.cancelledAt !== null : cancelledAt !== null
  const when = state?.cancelledAt ?? cancelledAt
  const nameMatches = typed.trim() === eventName.trim()
  const noteTooLong = note.trim().length > CANCEL_NOTE_MAX

  async function handleCancel() {
    if (!nameMatches || noteTooLong || busy) return
    setBusy(true)
    setProblem(null)
    try {
      const result = await cancelEvent(tournamentId, { confirmName: typed.trim(), ...(note.trim() ? { note: note.trim() } : {}) })
      setAnswer(result)
      setState(result)
      setTyped('')
      setNote('')
      await onChanged()
      heading.current?.focus()
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'The event could not be cancelled.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRestore() {
    if (busy) return
    if (!window.confirm(`Restore ${eventName}? It will no longer show as cancelled. Registration stays closed until you open it, and nobody is emailed.`)) return
    setBusy(true)
    setProblem(null)
    try {
      setState(await restoreEvent(tournamentId))
      setAnswer(null)
      await onChanged()
      heading.current?.focus()
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'The event could not be restored.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section data-slot="cancel-event" aria-labelledby={`${field}-h`} className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex items-center gap-2">
        <Ban className="size-5 text-ink" aria-hidden="true" />
        <h2 id={`${field}-h`} ref={heading} tabIndex={-1} className="text-lg font-bold text-ink outline-none">
          {cancelled ? 'This event is cancelled' : 'Cancel event'}
        </h2>
      </div>

      {problem && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-ink">{problem}</p>}

      {cancelled ? (
        <>
          <p className="text-sm text-ink">
            Cancelled{when ? ` on ${formatDate(when, { stored: 'utc', year: true })}` : ''}. Registration is closed, reminders are off and the
            public page says the event is cancelled. Nothing was deleted: every entry, payment, pairing and result is still here.
          </p>
          {answer && (
            <div role="status" className="space-y-1 rounded-lg border border-ok-200 bg-ok-50 px-3 py-2 text-sm text-ink">
              {answer.email && <p>The entrants were emailed. {answer.email.words}</p>}
              {!answer.email && !answer.emailProblem && <p>No entrant has an email address, so no email was sent.</p>}
            </div>
          )}
          {answer?.emailProblem && (
            <p role="alert" className="rounded-lg border border-lca-gold/40 bg-lca-gold/10 px-3 py-2 text-sm text-ink">
              The event is cancelled, but the email to the entrants did not start: {answer.emailProblem} Send it from the Email tab.
            </p>
          )}
          {state && state.noEmail.length > 0 && (
            <p className="text-sm text-ink">
              No email address, so tell them yourself: <strong>{state.noEmail.join(', ')}</strong>.
            </p>
          )}
          {state && <RefundList state={state} canRefund={canRefund} />}
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={handleRestore}>
            {busy ? 'Working…' : 'Restore event'}
          </Button>
        </>
      ) : finished ? (
        <p className="text-sm text-muted-foreground">This event is finished, so it cannot be cancelled.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            For an event that will not be played. In one step this closes registration, stops its reminders, marks the public page
            cancelled and emails the entrants. Nothing is deleted and no money moves: afterwards this card lists the entry fees to refund.
          </p>
          {state && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
              <li>{state.emailCount === 0 ? 'No entrant has an email address, so no email will be sent.' : `${state.emailCount} ${state.emailCount === 1 ? 'person' : 'people'} will be emailed.`}</li>
              {state.noEmail.length > 0 && <li>{state.noEmail.length} walk-in {state.noEmail.length === 1 ? 'player has' : 'players have'} no email address and must be told in person.</li>}
              <li>{state.refunds.lines.length === 0 ? 'No entry fee has been paid.' : `${state.refunds.lines.length} paid ${state.refunds.lines.length === 1 ? 'entry' : 'entries'} to refund by hand.`}</li>
            </ul>
          )}
          <div className="space-y-2">
            <Label htmlFor={`${field}-note`}>Note for the email (optional)</Label>
            <textarea
              id={`${field}-note`}
              className="min-h-[88px] w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
              value={note}
              aria-describedby={`${field}-note-help`}
              aria-invalid={noteTooLong || undefined}
              onChange={(e) => setNote(e.target.value)}
            />
            <p id={`${field}-note-help`} className={noteTooLong ? 'text-xs font-medium text-destructive' : 'text-xs text-muted-foreground'}>
              {noteTooLong
                ? `Keep the note to ${CANCEL_NOTE_MAX} characters or fewer. It is ${note.trim().length} now.`
                : 'Why it is cancelled, or what happens next. The email already says the event is cancelled and that the organizers will be in touch about fees paid.'}
            </p>
          </div>
          <div className="max-w-md space-y-2">
            <Label htmlFor={`${field}-name`}>
              Type <span className="font-semibold text-foreground">{eventName}</span> to confirm
            </Label>
            <Input id={`${field}-name`} className="min-h-11" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
          </div>
          <Button type="button" variant="destructive" className="min-h-11" disabled={busy || !nameMatches || noteTooLong} onClick={handleCancel}>
            {busy ? 'Cancelling…' : 'Cancel event and email entrants'}
          </Button>
        </>
      )}
    </section>
  )
}
