// src/pages/PracticePage.tsx
// TEST COPY, NOT FOR MERGE. The buttons that load, reset and clear the made-up
// events and give the signed-in person a part in them, with the pages to open.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { authHeaders } from '@/lib/http'

interface State {
  events: { id: string; name: string; date: string; endDate: string; players: number }[]
  today: string
  parts: { player: boolean; parent: boolean; director: boolean } | null
}
const KEEP = 'practice.key'
const readKey = () => {
  const fromLink = window.location.hash.slice(1)
  try {
    if (fromLink) window.localStorage.setItem(KEEP, fromLink)
    return fromLink || window.localStorage.getItem(KEEP) || ''
  } catch { return fromLink }
}
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const PARTS = [
  { part: 'player', name: 'Player', gives: 'Newt Unrated’s seat in the event under way, with a game in round 3.' },
  { part: 'parent', name: 'Parent', gives: 'Dot and Pip as your children, playing in Scholastic.' },
  { part: 'director', name: 'Director', gives: 'The director’s side of all three events.' },
] as const
const PAGES: [string, string][] = [
  ['/tournaments', 'Tournaments list'],
  ['/tournaments/practice-winter-open', 'Event under way'],
  ['/tournaments/practice-winter-open/pairings', 'Pairings and results'],
  ['/tournaments/practice-winter-open/standings', 'Standings'],
  ['/tournaments/practice-winter-open/tv', 'Hall TV'],
  ['/tournaments/practice-family-day/register', 'Family sign-up'],
  ['/tournaments/practice-fall-quick/standings', 'Finished event'],
  ['/dashboard/card', 'My card (event-day card)'],
  ['/admin/tournaments/practice-winter-open', 'Director: run the event under way'],
]

export function PracticePage() {
  const { user } = useAuth()
  const [key] = useState(readKey)
  const [state, setState] = useState<State | null>(null)
  const [busy, setBusy] = useState(true)
  const [said, setSaid] = useState('')
  const [payments, setPayments] = useState('')

  const call = useCallback(async (body?: object): Promise<State> => {
    const answer = await fetch('/api/practice', {
      method: body ? 'POST' : 'GET',
      headers: { ...(await authHeaders()), 'X-Practice-Key': key },
      body: body ? JSON.stringify(body) : undefined,
    })
    const read = (await answer.json().catch(() => ({ error: 'The copy did not answer. Try again.' }))) as State & { error?: string }
    if (!answer.ok) throw new Error(read.error ?? 'That did not work. Try again.')
    return read
  }, [key])
  const doSteps = useCallback(async (steps: (object | undefined)[], done: string) => {
    setBusy(true)
    setSaid(done ? 'Working…' : '')
    try {
      for (const step of steps) setState(await call(step))
      setSaid(done)
    } catch (e) {
      setSaid((e as Error).message)
    } finally { setBusy(false) }
  }, [call])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void doSteps([undefined], '') }, [doSteps, user?.id])
  useEffect(() => {
    void fetch('/api/test-copy').then((r) => r.json() as Promise<{ payments: string }>).then((r) => setPayments(r.payments)).catch(() => undefined)
  }, [])

  const now = state?.events.find((e) => e.id === 'practice-winter-open')
  const stale = now && state && !(now.date < state.today && state.today < now.endDate)
  return (
    <div className="mx-auto max-w-xl space-y-8 px-4 py-8">
      <h1 className="text-2xl font-semibold">Practice events</h1>
      <p role="status" className="min-h-6 font-medium">{said}</p>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">1. The events</h2>
        {state && state.events.length === 0 && <p>None loaded.</p>}
        <ul className="space-y-1">
          {state?.events.map((e) => <li key={e.id}>{e.name}: {day(e.date)}{e.endDate !== e.date && ` to ${day(e.endDate)}`}, {e.players} entered</li>)}
        </ul>
        {stale && <p className="font-medium">These were loaded for another day. Press Load or reset.</p>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy} onClick={() => void doSteps([{ step: 'clear' }, { step: 'load' }, { step: 'roles' }], 'Loaded. All three events are as new.')}>Load or reset</Button>
          <Button variant="outline" disabled={busy} onClick={() => void doSteps([{ step: 'clear' }], 'Cleared. No made-up event is left.')}>Clear</Button>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">2. Your part</h2>
        {!user && <p><Link className="underline" to="/login">Sign in</Link> with your usual account, then come back to this page.</p>}
        {user && PARTS.map(({ part, name, gives }) => {
          const on = state?.parts?.[part] ?? false
          return (
            <div key={part} className="flex items-center justify-between gap-4">
              <p><span className="font-medium">{name}{on && ' (yours now)'}</span><br />{gives}</p>
              <Button variant={on ? 'outline' : 'default'} disabled={busy || !state?.events.length} aria-label={`${on ? 'Give back' : 'Take'} the ${name.toLowerCase()} part`} onClick={() => void doSteps([{ part, on: !on }], on ? `${name} given back.` : `You are the ${name.toLowerCase()} now.`)}>{on ? 'Give back' : 'Take'}</Button>
            </div>
          )
        })}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">3. Pages to open</h2>
        <ul className="space-y-2">{PAGES.map(([to, name]) => <li key={to}><a className="underline" href={to}>{name}</a></li>)}</ul>
        <p>{payments === 'test' ? 'Test payments are on. Use card 4242 4242 4242 4242.' : payments === 'off' ? 'Test payments are off until a Stripe test key is added.' : ''}</p>
      </section>
    </div>
  )
}
export default PracticePage
