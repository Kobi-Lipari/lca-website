// src/pages/ContactPage.tsx

import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Mail, MessageSquare } from 'lucide-react'
import { holderNameOf } from '@/areas/governance/seatHolder'
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { getBoardSeats, submitContact, type ApiBoardSeat } from '@/lib/api'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ACTION_SIZE, GOLD_BUTTON } from '@/lib/brand'
import { cn } from '@/lib/utils'
import { chromeOn, navLabel, type NavId } from '@/lib/nav'

/** What follows a seat's role in the "Send to" list: the person named on the Board page, or that the seat is open, by the Board page's own rule. */
function seatLabel(seat: ApiBoardSeat): string {
  const name = holderNameOf(seat)
  return name === null ? ' (seat open)' : ` · ${name}`
}

const LCA_EMAIL = 'LouisianaChess@gmail.com'

/** ?to= read once from window.location as the page first draws (?subject= comes through the router); with the chrome on a new address resets the seat from its own ?to=, empty when it has none, and fills the subject when it names one, the person's own words staying through one that names none. */
function initialSeatRef(): string {
  if (typeof window === 'undefined') return ''
  return new URLSearchParams(window.location.search).get('to') ?? ''
}

/**
 * The subjects the new footer's two contact links name with ?subject= (WS02
 * step 8), each the entry whose label fills the subject field: List or
 * update your club, and Membership help.
 */
const SUBJECTS: ReadonlyMap<string, NavId> = new Map([
  ['club', 'listClub'],
  ['membership', 'membershipHelp'],
])

/** The subject an address names with ?subject=, as its entry's label, or null for none and for any other value. */
function subjectAsked(search: string): string | null {
  const id = SUBJECTS.get(new URLSearchParams(search).get('subject') ?? '')
  return id ? navLabel(id) : null
}

export function ContactPage() {
  usePageTitle('Contact')
  const { search } = useLocation()
  // With the chrome on, a subject the address names fills the subject field
  // (the footer's List or update your club and Membership help); with it off
  // the page reads no subject from the address, as today.
  const chrome = chromeOn()
  const asked = chrome ? subjectAsked(search) : null
  const [form, setForm] = useState({
    name: '',
    email: '',
    subject: asked ?? '',
    body: '',
    seatRef: initialSeatRef(),
  })
  // A new address while the page stays, as a footer link pressed here, resets
  // the seat from its own ?to= and fills the subject when it names one, the
  // person's own words staying otherwise; adjusted while drawing.
  const [lastSearch, setLastSearch] = useState(search)
  if (chrome && search !== lastSearch) {
    setLastSearch(search)
    setForm((f) => ({ ...f, seatRef: new URLSearchParams(search).get('to') ?? '', ...(asked ? { subject: asked } : {}) }))
  }
  const [seats, setSeats] = useState<ApiBoardSeat[]>([])
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // A failed seat load isn't fatal: the form still sends as a general
    // inquiry, which is what an unrecognised ?to= does on the server anyway.
    getBoardSeats()
      .then(setSeats)
      .catch(() => setSeats([]))
  }, [])

  const selectedSeat = seats.find((s) => s.slug === form.seatRef)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('sending')
    setError(null)
    try {
      await submitContact(form)
      setStatus('success')
      setForm({ name: '', email: '', subject: '', body: '', seatRef: '' })
    } catch {
      setStatus('error')
      setError('That message didn\u2019t send. Check your connection and try again.')
    }
  }

  return (
    <div>
      <PageHero
        title="Contact us"
        trail={[{ label: 'Home', to: '/' }, { label: 'Contact' }]}
        subtitle={selectedSeat ? `Your message will go to the ${selectedSeat.role}.` : 'Reach the board, or ask a general question.'}
      />

      <section className="mx-auto max-w-6xl px-6 py-10">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="mb-6 text-xl font-bold text-ink">Send a message</h2>
            {status === 'success' ? (
              <div className="rounded-xl border border-ok-200 bg-ok-50 p-6 text-center">
                <p className="font-semibold text-ok">Message sent</p>
                <p className="mt-1 text-sm text-ok-700">
                  We emailed you a copy. You can follow it in the{' '}
                  <a href="/support" className="underline">support area</a>.
                </p>
                <Button className={cn('mt-4', ACTION_SIZE)} variant="outline" onClick={() => setStatus('idle')}>Send another message</Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

                <div className="space-y-1.5">
                  <Label htmlFor="seatRef">Send to</Label>
                  <select
                    id="seatRef"
                    value={form.seatRef}
                    onChange={(e) => setForm((f) => ({ ...f, seatRef: e.target.value }))}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">General inquiry</option>
                    {seats.map((seat) => (
                      <option key={seat.id} value={seat.slug}>
                        {seat.role}
                        {seatLabel(seat)}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    Board messages reach the person holding that role, and stay on file for whoever holds it next.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label htmlFor="name">Name</Label><Input id="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required /></div>
                  <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required /></div>
                </div>
                <div className="space-y-1.5"><Label htmlFor="subject">Subject</Label><Input id="subject" value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} required /></div>
                <div className="space-y-1.5"><Label htmlFor="body">Message</Label><Textarea id="body" rows={6} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} required /></div>
                <Button type="submit" className={cn('w-full', ACTION_SIZE, GOLD_BUTTON)} disabled={status === 'sending'}>
                  {status === 'sending' ? 'Sending…' : 'Send message'}
                </Button>
              </form>
            )}
          </div>

          <div className="space-y-6">
            <h2 className="text-xl font-bold text-ink">Contact information</h2>
            <div className="space-y-5 text-sm">
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 size-5 flex-shrink-0 text-gold-ink" />
                <div>
                  <p className="font-medium text-foreground">Email</p>
                  <a href={`mailto:${LCA_EMAIL}`} className="text-muted-foreground hover:underline">{LCA_EMAIL}</a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MessageSquare className="mt-0.5 size-5 flex-shrink-0 text-gold-ink" />
                <div>
                  <p className="font-medium text-foreground">Technical support</p>
                  <p className="text-muted-foreground">Site problems go to the same place: use the form above, or the <a href="/support" className="text-ink underline underline-offset-2 hover:no-underline">support ticket system</a>.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}