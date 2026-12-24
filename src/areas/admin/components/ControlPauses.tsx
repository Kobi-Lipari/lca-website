// src/areas/admin/components/ControlPauses.tsx
//
// The Pauses card of Site health's Controls tab (controlRoom, sitePauses): each pause with how it stands. An LCA admin
// signed in with the second sign-in step gets a button on each, which opens a confirm step: what will stop, what a
// visitor will be told, and a reason, which is required to pause. Nothing changes until the confirm button is pressed,
// and the server writes the change and its line in the log together. Everyone else reads, with no button.
import { useId, useState } from 'react'
import { PauseCircle, PlayCircle } from 'lucide-react'

import { pauseTarget } from '@/areas/admin/siteHealthSummary'
import { adminChangeSiteSetting, adminSavePageNote } from '@/areas/admin/siteSettingsApi'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { formatDate, formatTime } from '@domain/format'
import { cn } from '@/lib/utils'
import type { ControlPauseShape } from '@domain/contracts'

/** Why the person cannot change a pause, in words, or null when they can. */
export type CannotChange = string | null

export const LOOK_ONLY_WORDS = 'Only an admin can change a pause.'
export const SECOND_STEP_WORDS = 'Sign in with your second sign-in step to change a pause.'

interface Props {
  pauses: ControlPauseShape[]
  cannotChange: CannotChange
  /** Called after a change is saved, so the page reads again. */
  onChanged: () => void
}

/** "Payments" from "Pause online payments": the part, for a sentence. */
const partOf = (pause: ControlPauseShape): string => pause.label.replace(/^Pause /, '')

export function ControlPauses({ pauses, cannotChange, onChanged }: Props) {
  const [asking, setAsking] = useState<ControlPauseShape | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const reasonId = useId()
  // The pause whose words for visitors are being changed, and the words as typed.
  const [wording, setWording] = useState<ControlPauseShape | null>(null)
  const [words, setWords] = useState('')
  const wordsId = useId()

  const closeWords = () => {
    if (busy) return
    setWording(null)
    setFailure(null)
  }

  async function saveWords() {
    if (!wording) return
    setBusy(true)
    try {
      await adminSavePageNote(`pauseWords.${wording.name}`, words.trim())
      setWording(null)
      setFailure(null)
      onChanged()
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'That could not be saved. Nothing was changed.')
    } finally {
      setBusy(false)
    }
  }

  const close = () => {
    if (busy) return
    setAsking(null)
    setReason('')
    setFailure(null)
  }

  async function confirm() {
    if (!asking) return
    setBusy(true)
    try {
      await adminChangeSiteSetting({ name: asking.name, value: asking.paused ? 'off' : 'on', reason: reason.trim() || undefined })
      setAsking(null)
      setReason('')
      setFailure(null)
      onChanged()
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'That could not be saved. Nothing was changed.')
    } finally {
      setBusy(false)
    }
  }

  const pausing = asking !== null && !asking.paused

  return (
    <section aria-labelledby="control-pauses-h" className="rounded-lg border bg-card p-4">
      <h2 id="control-pauses-h" className="text-base font-bold text-ink">Pauses</h2>
      <p className="text-sm text-ink-muted">Stop one part of the site without touching the rest. Every change needs a confirm and goes in the log.</p>
      {cannotChange && <p className="mt-2 rounded-md bg-muted px-3 py-2 text-sm text-ink">{cannotChange}</p>}
      <ul className="mt-1 divide-y divide-hairline">
        {pauses.map((pause) => (
          <li key={pause.name} id={pauseTarget(pause.name)} tabIndex={-1} className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 py-3 outline-none focus-visible:ring-3 focus-visible:ring-focus">
            <div className="min-w-0 flex-1 basis-64">
              <p className="text-sm font-semibold text-ink">{pause.label}</p>
              <p className="text-sm text-ink-muted">{pause.help}</p>
              {pause.visitorWords && <p className="text-sm text-ink-muted">Visitors are told{pause.ownWords ? ' (your own words)' : ''}: “{pause.visitorWords}”</p>}
              {pause.changedAt && <p className="text-sm text-ink-muted">Last changed {formatDate(pause.changedAt, { stored: 'utc' })} · {formatTime(pause.changedAt, { stored: 'utc' })}</p>}
            </div>
            <div className="flex items-center gap-2">
              <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium', pause.paused ? 'bg-warn-100 text-warn-800' : 'bg-ok-100 text-ok-800')}>
                {pause.paused ? <PauseCircle className="size-3.5" aria-hidden="true" /> : <PlayCircle className="size-3.5" aria-hidden="true" />}
                {pause.paused ? 'Paused' : 'Running'}
              </span>
              {!cannotChange && pause.visitorWords && (
                <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={() => { setWords(pause.ownWords ? pause.visitorWords ?? '' : ''); setWording(pause) }}>
                  Change the message<span className="sr-only">: {partOf(pause)}</span>
                </Button>
              )}
              {!cannotChange && (
                <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => setAsking(pause)}>
                  {pause.paused ? 'Turn back on' : 'Pause'}<span className="sr-only">: {partOf(pause)}</span>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={asking !== null} onOpenChange={(open) => { if (!open) close() }}>
        <DialogContent>
          {asking && (
            <>
              <DialogHeader>
                <DialogTitle>{pausing ? `${asking.label}?` : `Turn ${partOf(asking)} back on?`}</DialogTitle>
                <DialogDescription>{pausing ? asking.help : 'It runs again for everyone right away.'}</DialogDescription>
              </DialogHeader>
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
                <li>It takes effect right away.</li>
                <li>Your name, the time and your reason go in the log.</li>
                {pausing && asking.visitorWords && <li>Visitors are told: “{asking.visitorWords}”</li>}
              </ul>
              <div className="space-y-2">
                <label htmlFor={reasonId} className="text-sm font-semibold">{pausing ? 'Reason (required)' : 'Reason (optional)'}</label>
                <Textarea id={reasonId} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} rows={3} />
              </div>
              {failure && <p role="alert" className="text-sm text-bad-800">{failure}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={close}>Cancel</Button>
                <Button type="button" variant={pausing ? 'destructive' : 'default'} className="min-h-11" disabled={busy || (pausing && reason.trim() === '')} onClick={() => void confirm()}>
                  {pausing ? 'Pause it' : 'Turn it back on'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={wording !== null} onOpenChange={(open) => { if (!open) closeWords() }}>
        <DialogContent>
          {wording && (
            <>
              <DialogHeader>
                <DialogTitle>What visitors are told: {partOf(wording)}</DialogTitle>
                <DialogDescription>Shown while this part is paused. Plain words only. Leave it empty to use the standard words.</DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <label htmlFor={wordsId} className="text-sm font-semibold">Your words (240 characters at most)</label>
                <Textarea id={wordsId} value={words} maxLength={240} onChange={(e) => setWords(e.target.value)} rows={3} />
              </div>
              <p className="text-sm text-ink-muted">Your name, the time and the change go in the log.</p>
              {failure && <p role="alert" className="text-sm text-bad-800">{failure}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={closeWords}>Cancel</Button>
                <Button type="button" className="min-h-11" disabled={busy} onClick={() => void saveWords()}>Save the message</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
