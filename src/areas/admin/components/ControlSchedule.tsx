// src/areas/admin/components/ControlSchedule.tsx
//
// The "Scheduled changes" card of Site health's Controls tab (controlRoom, scheduledChanges): the changes set to happen
// later, and a form to set one: which switch or pause, what it becomes, the day and time in Central time, and why. An
// LCA admin signed in with the second sign-in step gets the form and a Cancel on each waiting change; both open a
// confirm step, and nothing is saved until its button is pressed. The server keeps the change, makes it at its time
// and writes the log. Everyone else reads, with no form and no button.
import { useId, useState } from 'react'

import { adminCancelScheduledChange, adminChangeSiteSetting } from '@/areas/admin/siteSettingsApi'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { SchedulableShape, ScheduledChangeShape } from '@domain/contracts'
import type { AdminSiteSettingRequest } from '@domain/contracts/siteSettings'

const FIELD = 'min-h-11 w-full rounded-md border border-field bg-card px-3 text-sm text-ink'

interface Props {
  scheduled: ScheduledChangeShape[]
  schedulable: SchedulableShape[]
  /** Why the person cannot set or cancel a change, in words, or null when they can. */
  cannotChange: string | null
  /** Called after a save or a cancel, so the page reads again. */
  onChanged: () => void
}

export function ControlSchedule({ scheduled, schedulable, cannotChange, onChanged }: Props) {
  const [name, setName] = useState(schedulable[0]?.name ?? '')
  const [value, setValue] = useState('off')
  const [day, setDay] = useState('')
  const [time, setTime] = useState('')
  const [reason, setReason] = useState('')
  const [asking, setAsking] = useState<'save' | ScheduledChangeShape | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const ids = { name: useId(), value: useId(), day: useId(), time: useId(), reason: useId() }

  const chosen = schedulable.find((s) => s.name === name)
  const valueWords = chosen?.values.find((v) => v.value === value)?.words ?? value
  const ready = !!chosen && chosen.values.some((v) => v.value === value) && day !== '' && time !== '' && reason.trim() !== ''

  const close = () => {
    if (busy) return
    setAsking(null)
    setFailure(null)
  }

  async function confirm() {
    if (!asking) return
    setBusy(true)
    try {
      if (asking === 'save') {
        await adminChangeSiteSetting({ name, value, reason: reason.trim(), day, time } as AdminSiteSettingRequest)
        setDay('')
        setTime('')
        setReason('')
      } else {
        await adminCancelScheduledChange(asking.name)
      }
      setAsking(null)
      setFailure(null)
      onChanged()
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'That could not be saved. Nothing was changed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="control-schedule-h" className="rounded-lg border bg-card p-4">
      <h2 id="control-schedule-h" className="text-base font-bold text-ink">Scheduled changes</h2>
      <p className="text-sm text-ink-muted">Set a switch or a pause to change by itself at a day and time. Times are Central time.</p>
      {cannotChange && <p className="mt-2 rounded-md bg-muted px-3 py-2 text-sm text-ink">{cannotChange}</p>}
      {scheduled.length === 0 && <p className="mt-2 text-sm text-ink-muted">No change is waiting.</p>}
      <ul className="mt-1 divide-y divide-hairline">
        {scheduled.map((change) => (
          <li key={change.name} id={`control-schedule-${change.name}`} tabIndex={-1} className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 py-3 outline-none focus-visible:ring-3 focus-visible:ring-focus">
            <div className="min-w-0 flex-1 basis-64">
              <p className="text-sm font-semibold text-ink">{change.label}: {change.to}</p>
              <p className="text-sm text-ink-muted">{change.when}, Central time</p>
            </div>
            {!cannotChange && (
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => setAsking(change)}>
                Cancel<span className="sr-only"> the change to {change.label}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>

      {!cannotChange && schedulable.length > 0 && (
        <form className="mt-3 grid gap-3 border-t border-hairline pt-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (ready) setAsking('save') }}>
          <h3 className="text-sm font-bold text-ink sm:col-span-2">Schedule a change</h3>
          <div>
            <label htmlFor={ids.name} className="text-sm font-semibold text-ink">Switch or pause</label>
            <select id={ids.name} className={FIELD} value={name} onChange={(e) => setName(e.target.value)}>
              {schedulable.map((s) => <option key={s.name} value={s.name}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={ids.value} className="text-sm font-semibold text-ink">Change it to</label>
            <select id={ids.value} className={FIELD} value={value} onChange={(e) => setValue(e.target.value)}>
              {(chosen?.values ?? []).map((v) => <option key={v.value} value={v.value}>{v.words}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={ids.day} className="text-sm font-semibold text-ink">Day</label>
            <Input id={ids.day} type="date" className="min-h-11" value={day} onChange={(e) => setDay(e.target.value)} />
          </div>
          <div>
            <label htmlFor={ids.time} className="text-sm font-semibold text-ink">Time (Central)</label>
            <Input id={ids.time} type="time" className="min-h-11" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={ids.reason} className="text-sm font-semibold text-ink">Reason (required)</label>
            <Textarea id={ids.reason} value={reason} maxLength={300} rows={2} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" className="min-h-11" disabled={!ready}>Schedule it</Button>
          </div>
        </form>
      )}

      <Dialog open={asking !== null} onOpenChange={(open) => { if (!open) close() }}>
        <DialogContent>
          {asking && (
            <>
              <DialogHeader>
                <DialogTitle>{asking === 'save' ? 'Schedule this change?' : 'Cancel this scheduled change?'}</DialogTitle>
                <DialogDescription>
                  {asking === 'save'
                    ? `${chosen?.label ?? name} becomes ${valueWords} on ${day} at ${time}, Central time.`
                    : `${asking.label} would have become ${asking.to} on ${asking.when}. It will stay as it is.`}
                </DialogDescription>
              </DialogHeader>
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
                {asking === 'save' && <li>It happens by itself at that time. You can cancel it here until then.</li>}
                <li>Your name, the time and {asking === 'save' ? 'your reason' : 'the cancel'} go in the log.</li>
              </ul>
              {failure && <p role="alert" className="text-sm text-bad-800">{failure}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={close}>{asking === 'save' ? 'Cancel' : 'Keep it'}</Button>
                <Button type="button" className="min-h-11" disabled={busy} onClick={() => void confirm()}>{asking === 'save' ? 'Schedule it' : 'Cancel the change'}</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
