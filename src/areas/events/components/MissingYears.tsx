// src/areas/events/components/MissingYears.tsx
//
// The "Missing years" card at the foot of the honor roll (WS14): a person who
// knows a champion the list lacks writes to the board, through the same
// POST /api/contact the contact page uses (a general message, which the board
// inbox holds). The form opens under a button, so the card keeps one height
// until it is asked for.
import { useId, useState, type FormEvent } from 'react'

import { submitContact } from '@/lib/api'
import { useFormSpamCheck } from '@/components/forms/FormSpamCheck'

const FIELD = 'h-11 w-full rounded-md border bg-background px-3 text-sm text-ink'

export function MissingYears() {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [body, setBody] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const [why, setWhy] = useState('The message did not go through. Try again in a moment.')

  const spam = useFormSpamCheck()

  async function send(event: FormEvent) {
    event.preventDefault()
    if (spam.hold) {
      setWhy(spam.hold)
      setState('failed')
      return
    }
    setState('sending')
    try {
      await submitContact({ name: name.trim(), email: email.trim(), subject: 'Missing champion years', body: body.trim(), source: 'missing-years', token: spam.token })
      setState('sent')
    } catch (e) {
      // The server's own words for a refusal, such as the hour's limit; a network failure gets ours.
      if (e instanceof Error && e.message) setWhy(e.message)
      spam.renew()
      setState('failed')
    }
  }

  return (
    <section aria-labelledby={`${id}-h`} className="mt-10 rounded-xl border bg-card p-4 sm:p-5">
      <h3 id={`${id}-h`} className="small-caps text-base font-bold text-ink">Missing years</h3>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Some years have no champion on record. If you know who held a title in one of them, write to the board.
      </p>
      {state === 'sent' ? (
        <p role="status" className="mt-3 text-sm font-medium text-ink">Thank you. The board has your message.</p>
      ) : (
        <>
          <button type="button" aria-expanded={open} aria-controls={`${id}-form`} onClick={() => setOpen((o) => !o)}
            className="mt-3 inline-flex min-h-11 items-center rounded-md border px-4 text-sm font-medium text-ink hover:border-ink/40">
            {open ? 'Close' : 'Tell the board'}
          </button>
          {open && (
            <form id={`${id}-form`} onSubmit={send} className="mt-3 grid max-w-xl gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-name`} className="text-sm font-medium text-ink">Your name</label>
                <input id={`${id}-name`} required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={FIELD} />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-email`} className="text-sm font-medium text-ink">Your email</label>
                <input id={`${id}-email`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={FIELD} />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-body`} className="text-sm font-medium text-ink">The year, the title and the champion</label>
                <textarea id={`${id}-body`} required rows={4} value={body} onChange={(e) => setBody(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm text-ink" />
              </div>
              {spam.widget}
              <div>
                <button type="submit" disabled={state === 'sending'}
                  className="inline-flex min-h-11 items-center rounded-md bg-brand-navy px-5 text-sm font-semibold text-white disabled:opacity-60">
                  {state === 'sending' ? 'Sending…' : 'Send to the board'}
                </button>
              </div>
              {state === 'failed' && <p role="alert" className="text-sm text-destructive">{why}</p>}
            </form>
          )}
        </>
      )}
    </section>
  )
}
