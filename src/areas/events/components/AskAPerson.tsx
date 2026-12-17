// src/areas/events/components/AskAPerson.tsx
//
// "Still unsure? Ask a person" and "Report a concern": one short form that
// opens a ticket for the Scholastic Director's seat. The page passes the
// sender (the board contact call); this file calls nothing itself. No
// personal email address is shown anywhere in it.
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { useFormSpamCheck } from '@/components/forms/FormSpamCheck'

export interface AskSend {
  name: string
  email: string
  subject: string
  body: string
  seatRef: string
  /** The spam check's token; present only when the site is built with a site key. */
  token?: string
}

export const SCHOLASTIC_SEAT = 'scholastic-director'

type Kind = 'question' | 'concern'

export function AskAPerson({ send, initialKind = 'question' }: { send: (m: AskSend) => Promise<unknown>; initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind>(initialKind)
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const [held, setHeld] = useState<string | null>(null)
  const spam = useFormSpamCheck()

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (spam.hold) {
      setHeld(spam.hold)
      setState('failed')
      return
    }
    setHeld(null)
    setState('sending')
    try {
      await send({
        name: String(f.get('name') ?? ''),
        email: String(f.get('email') ?? ''),
        subject: kind === 'concern' ? 'Scholastic: report a concern' : 'Scholastic: a question',
        body: String(f.get('body') ?? ''),
        seatRef: SCHOLASTIC_SEAT,
        ...(spam.token ? { token: spam.token } : {}),
      })
      setState('sent')
    } catch {
      spam.renew()
      setState('failed')
    }
  }

  if (state === 'sent') {
    return <p role="status" className="rounded-2xl border border-hairline bg-surface p-5 text-base text-ink">Thank you. A person will write back to the address you gave.</p>
  }
  const field = 'mt-1 block min-h-11 w-full rounded-lg border border-field bg-surface px-3 text-base text-ink'
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-hairline bg-surface p-5">
      <fieldset>
        <legend className="text-base font-semibold text-ink">What is this about?</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {([['question', 'A question'], ['concern', 'Report a concern']] as const).map(([v, label]) => (
            <label key={v} className="flex min-h-11 items-center gap-2 text-base text-ink">
              <input type="radio" name="kind" className="size-5 accent-[var(--ink)]" checked={kind === v} onChange={() => setKind(v)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-base font-semibold text-ink">Your name
        <input name="name" required autoComplete="name" className={field} />
      </label>
      <label className="block text-base font-semibold text-ink">Your email
        <input name="email" type="email" required autoComplete="email" className={field} />
      </label>
      <label className="block text-base font-semibold text-ink">Your message
        <textarea name="body" required rows={4} className={`${field} py-2`} />
      </label>
      {spam.widget}
      {state === 'failed' && <p role="alert" className="text-base font-semibold text-bad">{held ?? 'That did not send. Please try again in a moment.'}</p>}
      <Button type="submit" disabled={state === 'sending'} className="min-h-11">{state === 'sending' ? 'Sending' : 'Send'}</Button>
    </form>
  )
}
