// src/pages/ContactPage.tsx

import { useContext, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Mail, MapPin, MessageSquare, Users } from 'lucide-react'
import { holderNameOf } from '@/areas/governance/seatHolder'
import { roleLabel } from '@/areas/governance/roleLabel'
import { PageHero } from '@/components/PageHero'
import { AuthContext } from '@/contexts/auth-context'
import { needsProfile } from '@domain/members/pastMember'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useFormSpamCheck } from '@/components/forms/FormSpamCheck'
import { WhatNext } from '@/components/forms/WhatNext'
import { FEATURES } from '@/lib/features'
import { getBoardSeats, submitContact, type ApiBoardSeat } from '@/lib/api'
import { ApiError } from '@/lib/http'
import { MESSAGE_LIMITS } from '@domain/format/messageLimits'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { ACTION_SIZE } from '@/lib/brand'
import { ErrorSummary, FieldError, SendFailure } from '@/components/forms/formErrors'
import { FIELD_CLASS, PRIMARY_BUTTON, focusField, invalidProps, isEmailAddress, type FieldProblem } from '@/components/forms/formErrorRules'
import { clearDraft, cn, readDraft, writeDraft } from '@/lib/utils'
import { useContactEmail, useSiteNote } from '@/lib/siteSettings'
import { chromeOn, navLabel, type NavId } from '@/lib/nav'

/** What follows a seat's role in the "Send to" list: the person named on the Board page, or that the seat is open, by the Board page's own rule. */
function seatLabel(seat: ApiBoardSeat): string {
  const name = holderNameOf(seat)
  return name === null ? ' (seat open)' : ` · ${name}`
}

const LCA_EMAIL = 'info@louisianachess.org'

/** What the page says when a send fails and the server gave no reason of its own. */
const SEND_FAILED = 'That message didn\u2019t send. Check your connection and try again.'

/** The answers the contact endpoint gives in words meant for the sender: a field it refuses, the spam check, too many messages, forms paused. */
const SAID_BY_SERVER = new Set([400, 403, 429, 503])

/** Why a send failed, in words: the server's own when it refused the message, otherwise that it did not send. */
function sendFailureWords(err: unknown): string {
  return err instanceof ApiError && err.fromApi && SAID_BY_SERVER.has(err.status) && err.message.trim() !== '' ? err.message : SEND_FAILED
}

const count = (n: number) => n.toLocaleString('en-US')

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
  const asked = new URLSearchParams(search).get('subject') ?? ''
  // The Become a sponsor page's Contact links, which have no footer entry of their own.
  if (asked === 'sponsorship') return 'Sponsorship'
  const id = SUBJECTS.get(asked)
  return id ? navLabel(id) : null
}

/**
 * What happens to a message, beside the form with centeredForms on: functions/api/contact emails LCA and whoever holds
 * the role chosen, and a copy to the sender; a reply from Admin or the board is emailed to the address given.
 */
const NEXT_STEPS = [
  'LCA gets your message. If you chose a board role, the person who holds it gets it too.',
  'We email you a copy.',
  'When LCA replies, the reply comes to your email.',
] as const

export function ContactPage() {
  usePageMeta('contact')
  const { search } = useLocation()
  // Filled by the owner in Admin's Site settings; each is drawn only when it has words.
  const email = useContactEmail(LCA_EMAIL)
  const responseTime = useSiteNote('contactResponseTime')
  const mailingAddress = useSiteNote('contactAddress')
  // With the chrome on, a subject the address names fills the subject field
  // (the footer's List or update your club and Membership help); with it off
  // the page reads no subject from the address, as today.
  const chrome = chromeOn()
  const centered = FEATURES.centeredForms
  const asked = chrome ? subjectAsked(search) : null
  // A message half written before leaving the page comes back; what the address names still wins.
  const [form, setForm] = useState(() => {
    const kept = readDraft<{ name: string; email: string; subject: string; body: string; seatRef: string }>('contact')
    return {
      name: kept?.name ?? '',
      email: kept?.email ?? '',
      subject: asked ?? kept?.subject ?? '',
      body: kept?.body ?? '',
      seatRef: initialSeatRef() || (kept?.seatRef ?? ''),
    }
  })
  // Only what the person typed is kept, not what the address filled in.
  const typed = useRef(false)
  useEffect(() => {
    // A subject a link filled in, with no message under it, is not the person's words.
    const linked = !form.body && [...SUBJECTS.values()].some((id) => navLabel(id) === form.subject)
    if (typed.current) writeDraft('contact', linked ? { ...form, subject: '' } : form)
  }, [form])
  // A new address while the page stays, as a footer link pressed here, resets
  // the seat from its own ?to= and fills the subject when it names one, the
  // person's own words staying otherwise; adjusted while drawing.
  const [lastSearch, setLastSearch] = useState(search)
  if (chrome && search !== lastSearch) {
    setLastSearch(search)
    setForm((f) => ({ ...f, seatRef: new URLSearchParams(search).get('to') ?? '', ...(asked ? { subject: asked } : {}) }))
  }
  // Signed in, an empty name and email are filled from the account, once it has come; what was typed stays.
  const auth = useContext(AuthContext)
  const ownName = auth?.member && !needsProfile(auth.member) ? auth.member.full_name ?? '' : ''
  const ownEmail = auth?.user?.email ?? ''
  const [filled, setFilled] = useState('')
  if (filled !== `${ownName}\n${ownEmail}` && (ownName || ownEmail)) {
    setFilled(`${ownName}\n${ownEmail}`)
    setForm((f) => ({ ...f, name: f.name || ownName, email: f.email || ownEmail }))
  }
  const [seats, setSeats] = useState<ApiBoardSeat[]>([])
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  // What is wrong with the fields, in words, shown under each and in the summary; the focus goes to the first.
  const [problems, setProblems] = useState<FieldProblem[]>([])

  useEffect(() => {
    // A failed seat load isn't fatal: the form still sends as a general
    // inquiry, which is what an unrecognised ?to= does on the server anyway.
    getBoardSeats()
      // Officers, then the regional representatives, each in the board's own order.
      .then((list) => setSeats([...list].sort((a, b) => Number(a.category === 'regional_rep') - Number(b.category === 'regional_rep'))))
      .catch(() => setSeats([]))
  }, [])

  const selectedSeat = seats.find((s) => s.slug === form.seatRef)

  /** The values the page has always required, each with the words for when it is missing, in the order the form draws them. */
  function findProblems(): FieldProblem[] {
    const found: FieldProblem[] = []
    // Counted as the server counts them, with the ends trimmed, so a field of spaces alone, or one longer than the server
    // takes, is said here in words and nothing is sent.
    const name = form.name.trim()
    const subject = form.subject.trim()
    const body = form.body.trim()
    if (name === '') found.push({ field: 'name', words: 'Enter your name.' })
    else if (name.length > MESSAGE_LIMITS.name) found.push({ field: 'name', words: `Keep your name to ${count(MESSAGE_LIMITS.name)} characters or fewer.` })
    if (form.email === '') found.push({ field: 'email', words: 'Enter your email address.' })
    else if (!isEmailAddress(form.email) || form.email.trim().length > MESSAGE_LIMITS.email) found.push({ field: 'email', words: 'Enter an email address like name@example.com.' })
    if (subject === '') found.push({ field: 'subject', words: 'Enter a subject.' })
    else if (subject.length > MESSAGE_LIMITS.subject) found.push({ field: 'subject', words: `Keep the subject to ${count(MESSAGE_LIMITS.subject)} characters or fewer. It has ${count(subject.length)}.` })
    if (body === '') found.push({ field: 'body', words: 'Enter your message.' })
    else if (body.length > MESSAGE_LIMITS.body) found.push({ field: 'body', words: `Keep the message to ${count(MESSAGE_LIMITS.body)} characters or fewer. It has ${count(body.length)}.` })
    return found
  }

  /** A change to a field clears what was said about it. */
  function clearProblem(field: string) {
    setProblems((now) => (now.some((p) => p.field === field) ? now.filter((p) => p.field !== field) : now))
  }

  const spam = useFormSpamCheck()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const found = findProblems()
    setProblems(found)
    if (found.length > 0) {
      setError(null)
      focusField(found[0].field)
      return
    }
    if (spam.hold) {
      setStatus('error')
      setError(spam.hold)
      return
    }
    setStatus('sending')
    setError(null)
    try {
      await submitContact({ ...form, token: spam.token })
      setStatus('success')
      typed.current = false
      clearDraft('contact')
      setForm({ name: ownName, email: ownEmail, subject: '', body: '', seatRef: '' })
    } catch (err) {
      spam.renew()
      setStatus('error')
      setError(sendFailureWords(err))
    }
  }

  return (
    <div>
      <PageHero photo="contact"
        title={PAGES.contact.name}
        trail={pageTrail('contact')}
        subtitle={selectedSeat ? `Your message will go to the ${roleLabel(selectedSeat.role)}.` : 'Reach the board, or ask a general question.'}
      />

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        <div className={centered ? 'mx-auto grid max-w-[60rem] gap-10 lg:grid-cols-[minmax(0,1fr)_19rem]' : 'grid gap-10 lg:grid-cols-2'}>
          <div className={centered ? 'rounded-xl border border-hairline bg-card p-5 sm:p-8' : undefined}>
            <h2 className="mb-2 text-xl font-bold text-ink">Send a message</h2>
            {responseTime && <p className="mb-6 text-sm text-muted-foreground" data-testid="response-time">{responseTime}</p>}
            {!responseTime && <div className="mb-4" />}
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
              <form noValidate onSubmit={handleSubmit} className="space-y-4">
                <ErrorSummary problems={problems} />

                <div className="space-y-1.5">
                  <Label htmlFor="seatRef">Send to</Label>
                  <select
                    id="seatRef"
                    value={form.seatRef}
                    onChange={(e) => { typed.current = true; setForm((f) => ({ ...f, seatRef: e.target.value })) }}
                    className="flex min-h-11 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
                  >
                    <option value="">General inquiry</option>
                    {seats.map((seat) => (
                      <option key={seat.id} value={seat.slug}>
                        {roleLabel(seat.role)}
                        {seatLabel(seat)}
                      </option>
                    ))}
                  </select>
                  <p className="text-sm text-muted-foreground">
                    A message to a board role goes to the person who holds that role now. The next person in the role can read it too.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" className={FIELD_CLASS} value={form.name} onChange={(e) => { clearProblem('name'); typed.current = true; setForm((f) => ({ ...f, name: e.target.value })) }} {...invalidProps(problems, 'name')} />
                    <FieldError field="name" problems={problems} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" className={FIELD_CLASS} value={form.email} onChange={(e) => { clearProblem('email'); typed.current = true; setForm((f) => ({ ...f, email: e.target.value })) }} {...invalidProps(problems, 'email')} />
                    <FieldError field="email" problems={problems} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="subject">Subject</Label>
                  <Input id="subject" className={FIELD_CLASS} value={form.subject} onChange={(e) => { clearProblem('subject'); typed.current = true; setForm((f) => ({ ...f, subject: e.target.value })) }} {...invalidProps(problems, 'subject')} />
                  <FieldError field="subject" problems={problems} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="body">Message</Label>
                  <Textarea id="body" rows={6} value={form.body} onChange={(e) => { clearProblem('body'); typed.current = true; setForm((f) => ({ ...f, body: e.target.value })) }} {...invalidProps(problems, 'body')} className="aria-invalid:border-destructive" />
                  <FieldError field="body" problems={problems} />
                </div>
                <div>
                  {spam.widget}
                  {/* Above the send button, so a failure is in sight wherever the button is, and read out when it comes. */}
                  <SendFailure>{error}</SendFailure>
                  <Button type="submit" className={cn('w-full', ACTION_SIZE, PRIMARY_BUTTON)} disabled={status === 'sending'}>
                    {status === 'sending' ? 'Sending…' : 'Send message'}
                  </Button>
                </div>
              </form>
            )}
          </div>

          <div className="space-y-6">
            {centered && <WhatNext steps={NEXT_STEPS} />}
            <h2 className="text-xl font-bold text-ink">Contact information</h2>
            <div className="space-y-5 text-sm">
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 size-5 flex-shrink-0 text-gold-ink" />
                <div>
                  <p className="font-medium text-foreground">Email</p>
                  <a href={`mailto:${email}`} className="inline-flex min-h-11 items-center text-muted-foreground hover:underline">{email}</a>
                </div>
              </div>
              {mailingAddress && (
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 size-5 flex-shrink-0 text-gold-ink" />
                  <div>
                    <p className="font-medium text-foreground">Mailing address</p>
                    <p className="whitespace-pre-line text-muted-foreground">{mailingAddress}</p>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-3">
                <Users className="mt-0.5 size-5 flex-shrink-0 text-gold-ink" />
                <div>
                  <p className="font-medium text-foreground">Board and regions</p>
                  <p className="text-muted-foreground">
                    <Link to={FEATURES.newAbout ? '/about/board' : '/governance/board'} className="inline-flex min-h-11 items-center text-ink underline underline-offset-2 hover:no-underline">Contact a board member or regional representative</Link>
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MessageSquare className="mt-0.5 size-5 flex-shrink-0 text-gold-ink" />
                <div>
                  <p className="font-medium text-foreground">Website help</p>
                  <p className="text-muted-foreground">Problems with the website go to the same place. Use the form above, or the <a href="/support" className="text-ink underline underline-offset-2 hover:no-underline">Website help page</a>.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}