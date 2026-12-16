// src/areas/admin/components/MeetingEmailPanel.tsx
//
// Admin → Annual meeting → "Email everyone to join". It makes the invitation (24 hours before the start by default) or
// the reminder (1 hour before) as the open letter of the LCA newsletter, through the newsletter's own calls (start,
// save, count, test, schedule); nothing here sends mail itself, and the scheduled-jobs worker sends it at its time as
// it sends any scheduled newsletter. Who may use it is the newsletter's rule (requireListMailer): an LCA admin, the
// President seat's holder and the Media manager seat's holder. It goes to the newsletter's own audience: every account
// with an active membership, except those who turned the newsletter off.
import { useEffect, useId, useState } from 'react'
import { Mail } from 'lucide-react'
import { canEmailMeeting, meetingEmail, startWords, type MeetingEmailKind } from '@domain/meeting/email'
import { centralInstant, timeRefusalWords } from '@domain/mail/sendLater'
import type { MeetingDetails } from '@domain/meeting/details'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  adminGetMeetingDetails, saveNewsletterIssue, scheduleNewsletterIssue, sendNewsletterIssue, sendNewsletterIssueTest, startNewsletterIssue,
  type ApiNewsletterIssueRefused,
} from '@/lib/api'

type Step =
  | { at: 'idle' }
  | { at: 'confirm-draft' }
  | { at: 'ready'; issueId: string; version: number; subject: string; count: number | null }
  | { at: 'confirm-schedule'; issueId: string; version: number; subject: string; count: number | null; day: string; time: string }
  | { at: 'scheduled'; words: string }

const KINDS: Record<MeetingEmailKind, string> = { invite: 'Invitation, 24 hours before', reminder: 'Reminder, 1 hour before' }

/** A refusal of the newsletter's, in the words it gave. */
const refusedWords = (r: ApiNewsletterIssueRefused) => r.error

/** Words for a call that threw: the server's own, or a plain line. */
const failedWords = (err: unknown) => (err instanceof Error && err.message ? err.message : 'That did not go through. Try again.')

export function MeetingEmailPanel() {
  const id = useId()
  const [details, setDetails] = useState<MeetingDetails | null>(null)
  const [kind, setKind] = useState<MeetingEmailKind>('invite')
  const [step, setStep] = useState<Step>({ at: 'idle' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [typed, setTyped] = useState<{ kind: MeetingEmailKind; value: string } | null>(null)

  // Read once when the panel is drawn; the section draws it again, with a new key, whenever the form above saves, so the letter is made from what is stored.
  useEffect(() => {
    let cancelled = false
    adminGetMeetingDetails().then(({ meeting }) => { if (!cancelled) setDetails(meeting as MeetingDetails) }).catch(() => { if (!cancelled) setDetails(null) })
    return () => { cancelled = true }
  }, [])

  const email = details ? meetingEmail(details, kind) : null

  // The time offered follows the kind chosen, until the person types another for that kind.
  const suggested = email?.suggested ? `${email.suggested.day}T${email.suggested.time}` : ''
  const when = typed && typed.kind === kind ? typed.value : suggested
  const setWhen = (value: string) => setTyped({ kind, value })

  async function run<T>(work: () => Promise<T>): Promise<T | null> {
    setBusy(true)
    setError(null)
    setNote(null)
    try { return await work() } catch (err) { setError(failedWords(err)); return null } finally { setBusy(false) }
  }

  async function makeDraft() {
    if (!email) return
    const made = await run(async () => {
      const started = await startNewsletterIssue({ from: 'blank', monthLabel: email.monthLabel })
      if ('refused' in started) return { refused: refusedWords(started.refused) }
      const letter = started.started.issue
      if (!letter) return { refused: 'The newsletter could not start a letter. Try again.' }
      const saved = await saveNewsletterIssue({
        id: letter.id, version: letter.version, monthLabel: email.monthLabel, subject: email.subject, preheader: email.preheader, bodyHtml: email.bodyHtml,
      })
      if ('refused' in saved) return { refused: refusedWords(saved.refused) }
      const count = await sendNewsletterIssue({ issueId: saved.saved.id, version: saved.saved.version, countOnly: true })
      return { id: saved.saved.id, version: saved.saved.version, count: 'count' in count ? count.count : null }
    })
    if (!made) return
    if ('refused' in made) { setError(made.refused ?? 'The newsletter did not take the letter.'); setStep({ at: 'idle' }); return }
    setStep({ at: 'ready', issueId: made.id, version: made.version, subject: email.subject, count: made.count })
  }

  async function sendTest() {
    if (step.at !== 'ready') return
    const sent = await run(() => sendNewsletterIssueTest({ issueId: step.issueId, version: step.version }))
    if (!sent) return
    if ('refused' in sent) setError(refusedWords(sent.refused))
    else setNote(`A test went to ${sent.sent.to || 'your address'}. Check it before you schedule the email.`)
  }

  function askToSchedule() {
    if (step.at !== 'ready') return
    const [day, time] = when.split('T')
    const check = centralInstant(day ?? '', time ?? '', Date.now())
    if (!check.ok) { setError(timeRefusalWords(check.refusal)); return }
    setError(null)
    setStep({ ...step, at: 'confirm-schedule', day, time })
  }

  async function schedule() {
    if (step.at !== 'confirm-schedule') return
    const done = await run(() => scheduleNewsletterIssue({ issueId: step.issueId, version: step.version, day: step.day, time: step.time }))
    if (!done) return
    if ('refused' in done) { setError(refusedWords(done.refused)); setStep({ at: 'idle' }); return }
    setStep({ at: 'scheduled', words: `Scheduled for ${startWords(`${step.day} ${step.time}`) ?? `${step.day} ${step.time}`}.` })
  }

  if (!details) return null
  const ready = canEmailMeeting(details)

  return (
    <section aria-labelledby={`${id}-title`} className="max-w-xl space-y-4 rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Mail className="size-5 text-ink" aria-hidden="true" />
        <h3 id={`${id}-title`} className="text-lg font-semibold text-ink">Email everyone to join</h3>
      </div>
      <p className="text-sm text-muted-foreground">
        Makes the meeting email as the newsletter&apos;s letter and sends it at the time you choose, to every member with an
        active membership who has not turned the newsletter off.
      </p>
      {!ready ? (
        <p className="text-sm text-ink">Save a start time and a Zoom link above first. The email is made from what is saved.</p>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-kind`}>Which email</Label>
            <select
              id={`${id}-kind`}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-base md:text-sm"
              value={kind}
              disabled={step.at !== 'idle'}
              onChange={(e) => { setKind(e.target.value as MeetingEmailKind); setError(null); setNote(null) }}
            >
              {(Object.keys(KINDS) as MeetingEmailKind[]).map((k) => <option key={k} value={k}>{KINDS[k]}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">
              The newsletter holds one waiting letter at a time, so make the reminder after the invitation has been sent.
            </p>
          </div>

          {step.at === 'idle' && (
            <Button type="button" className="min-h-11" onClick={() => setStep({ at: 'confirm-draft' })}>Email everyone to join</Button>
          )}

          {step.at === 'confirm-draft' && email && (
            <div className="space-y-3 rounded-lg border bg-muted/40 p-4" role="group" aria-label="Confirm the email">
              <p className="text-sm text-ink"><strong>Subject:</strong> {email.subject}</p>
              <p className="text-sm text-ink">
                This takes the place of any newsletter letter that is open on the Email page; that letter is kept in the set-aside
                letters. Nothing is sent yet: you will see how many people it goes to, and can send yourself a test, first.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" className="min-h-11" disabled={busy} onClick={makeDraft}>{busy ? 'Making it…' : 'Make the email'}</Button>
                <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setStep({ at: 'idle' })}>Cancel</Button>
              </div>
            </div>
          )}

          {(step.at === 'ready' || step.at === 'confirm-schedule') && (
            <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
              <p className="text-sm text-ink"><strong>Subject:</strong> {step.subject}</p>
              <p className="text-sm text-ink" data-testid="recipient-count">
                {step.count === null ? 'The number of people it goes to could not be counted.' : `It goes to ${step.count} ${step.count === 1 ? 'person' : 'people'}.`}
              </p>
              {step.at === 'ready' && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${id}-when`}>Send it at (Central time)</Label>
                    <Input id={`${id}-when`} className="min-h-11" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={sendTest}>Send me a test</Button>
                    <Button type="button" className="min-h-11" disabled={busy || !when} onClick={askToSchedule}>Schedule it</Button>
                  </div>
                </>
              )}
              {step.at === 'confirm-schedule' && (
                <div role="group" aria-label="Confirm the time" className="space-y-3">
                  <p className="text-sm text-ink">
                    Send to {step.count ?? 'everyone on the list'} {step.count === 1 ? 'person' : 'people'} on {startWords(`${step.day} ${step.time}`) ?? `${step.day} ${step.time}`}?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" className="min-h-11" disabled={busy} onClick={schedule}>{busy ? 'Scheduling…' : 'Yes, schedule it'}</Button>
                    <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setStep({ at: 'ready', issueId: step.issueId, version: step.version, subject: step.subject, count: step.count })}>Back</Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {step.at === 'scheduled' && <p role="status" className="text-sm text-ink">{step.words} You can change or stop it on the Email page.</p>}
        </>
      )}
      <div aria-live="polite">
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {note && <p role="status" className="text-sm text-ink">{note}</p>}
      </div>
    </section>
  )
}
