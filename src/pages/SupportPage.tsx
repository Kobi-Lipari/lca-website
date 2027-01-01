// src/pages/SupportPage.tsx
import { isMailMessage } from '@domain/mail/helpReply'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, MessageSquare, Plus } from 'lucide-react'
import { PageHero } from '@/components/PageHero'
import { SupportAnswers } from '@/areas/support/components/SupportAnswers'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useFormSpamCheck } from '@/components/forms/FormSpamCheck'
import { useAuth } from '@/contexts/auth-context'
import { useOpenInView, useReturnToRow } from '@/hooks/useOpenInView'
import { ACTION_SIZE } from '@/lib/brand'
import { clearDraft, cn, readDraft, writeDraft } from '@/lib/utils'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'; import { FEATURES } from '@/lib/features'; import { navEntry } from '@/lib/nav'
import { formatDate, formatTime } from '@/lib/format'
import {
  createSupportTicket,
  getMyTickets,
  getTicket,
  replyToTicket,
  type ApiSupportTicket, type ApiSupportMessage,
} from '@/lib/api'
import { LoadingList } from '@/components/layout/LoadingRows'

const statusColors: Record<string, string> = {
  open: 'bg-info-100 text-info-800',
  new: 'bg-info-100 text-info-800',
  answered: 'bg-ok-100 text-ok',
  in_progress: 'bg-warn-yellow-100 text-warn-yellow-800',
  resolved: 'bg-quiet-100 text-quiet-600',
}

const statusLabels: Record<string, string> = {
  open: 'New',
  new: 'New',
  answered: 'Answered',
  in_progress: 'In progress',
  resolved: 'Resolved',
}

export function SupportPage() {
  usePageMeta('support')
  const { user, member } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  // A ticket half written before leaving comes back with its form open. Kept for the person it was written by.
  const draftName = `ticket_${user?.id ?? 'guest'}`
  const [kept] = useState(() => readDraft<{ name: string; email: string; subject: string; body: string }>(draftName))
  const [view, setView] = useState<'list' | 'new' | 'ticket'>(kept?.subject || kept?.body ? 'new' : 'list')
  const [tickets, setTickets] = useState<ApiSupportTicket[]>([])
  const [selectedTicket, setSelectedTicket] = useState<{
    ticket: ApiSupportTicket
    messages: ApiSupportMessage[]
  } | null>(null)
  // Which user's tickets are on screen. loading was a separate flag set at
  // the top of an effect; this says the same thing without the extra write,
  // and it stays correct if the signed-in user changes.
  const [ticketsFor, setTicketsFor] = useState<string | null>(null)
  const [ticketError, setTicketError] = useState<string | null>(null)
  const [replyBody, setReplyBody] = useState('')
  const [sending, setSending] = useState(false)
  const spam = useFormSpamCheck()
  // Words for a ticket that was not opened while the spam check is on; with it off the form is silent, as it always was.
  const [createError, setCreateError] = useState<string | null>(null)
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'sending' | 'success'>('idle')

  const loading = !!user && ticketsFor !== user.id

  // The ticket takes the list's place, so the screen is taken to its top, and Back returns to its row.
  const pageBox = useRef<HTMLDivElement>(null)
  const subject = useRef<HTMLHeadingElement>(null)
  const [opens, setOpens] = useState(0)
  useOpenInView(view === 'ticket' ? selectedTicket?.ticket.id ?? null : null, opens, pageBox, subject)
  const returnToRow = useReturnToRow(view === 'list' && !loading, pageBox)

  const suggestedName =
    member?.full_name ?? (user?.user_metadata?.full_name as string | undefined) ?? ''
  const accountEmail = user?.email ?? ''

  const [form, setForm] = useState({
    name: kept?.name || (member?.full_name ?? user?.user_metadata?.full_name ?? ''),
    email: user?.email ?? kept?.email ?? '',
    subject: kept?.subject ?? '',
    body: kept?.body ?? '',
  })
  useEffect(() => {
    if (form.subject || form.body) writeDraft(draftName, form)
  }, [form, draftName])

  // Fill the form once the profile arrives. A name already typed wins; the
  // email always tracks the account, since that is what replies go to.
  const [lastIdentity, setLastIdentity] = useState(suggestedName + '|' + accountEmail)
  if (user && suggestedName + '|' + accountEmail !== lastIdentity) {
    setLastIdentity(suggestedName + '|' + accountEmail)
    setForm(f => ({ ...f, name: f.name || suggestedName, email: accountEmail }))
  }

  useEffect(() => {
    if (!user) return
    const uid = user.id
    let cancelled = false
    getMyTickets()
      .then(d => { if (!cancelled) setTickets(d.tickets) })
      .catch(() => {})
      .finally(() => { if (!cancelled) setTicketsFor(uid) })
    return () => { cancelled = true }
  }, [user])

  // Deep links: /support?ticket=<id> opens a ticket directly (used by the
  // dashboard's ticket list); /support?new=1 opens the new-ticket form.
  const searchKey = searchParams.toString()
  const [lastSearchKey, setLastSearchKey] = useState<string | null>(null)
  if (searchKey !== lastSearchKey) {
    setLastSearchKey(searchKey)
    if (!searchParams.get('ticket') && searchParams.get('new')) {
      setView('new')
      setSubmitStatus('idle')
    }
  }

  useEffect(() => {
    const ticketId = searchParams.get('ticket')
    if (!ticketId || !user) return
    let cancelled = false
    getTicket(ticketId)
      .then((data) => {
        if (cancelled) return
        // Cleared here rather than before the fetch: an earlier failure stays
        // on screen until there is something to replace it with.
        setTicketError(null)
        setSelectedTicket(data)
        setReplyBody(readDraft<{ body: string }>(`reply_${data.ticket.id}`)?.body ?? '')
        setView('ticket')
      })
      .catch((err) => {
        if (cancelled) return
        // Never fail silently: surface why the ticket didn't open.
        setTicketError(err instanceof Error ? err.message : 'Could not open this ticket.')
        setView('list')
      })
    return () => { cancelled = true }
  }, [searchParams, user])

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault()
    if (spam.hold) {
      setCreateError(spam.hold)
      return
    }
    setCreateError(null)
    setSending(true)
    try {
      await createSupportTicket({ ...form, token: spam.token })
      setSubmitStatus('success')
      clearDraft(draftName)
      setForm(f => ({ ...f, subject: '', body: '' }))
      if (user) {
        const data = await getMyTickets()
        setTickets(data.tickets)
      }
    } catch {
      // Keep the current list rather than blanking it on a transient failure.
      if (spam.enabled) {
        spam.renew()
        setCreateError('That ticket was not opened. Check your connection, then send it again.')
      }
    } finally {
      setSending(false)
    }
  }

  /** Opens a ticket with any reply half written to it. */
  function showTicket(data: { ticket: ApiSupportTicket; messages: ApiSupportMessage[] }) {
    setSelectedTicket(data)
    setReplyBody(readDraft<{ body: string }>(`reply_${data.ticket.id}`)?.body ?? '')
    setView('ticket')
    setOpens((n) => n + 1)
  }

  async function openTicketById(ticketId: string) {
    setTicketError(null)
    try {
      const data = await getTicket(ticketId)
      showTicket(data)
    } catch (err) {
      // Never fail silently: surface why the ticket didn't open.
      setTicketError(
        err instanceof Error ? err.message : 'Could not open this ticket.',
      )
      setView('list')
    }
  }

  async function openTicket(ticket: ApiSupportTicket) {
    await openTicketById(ticket.id)
  }

  function backToList() {
    if (view === 'ticket' && selectedTicket) returnToRow(selectedTicket.ticket.id)
    setView('list')
    setTicketError(null)
    if (searchParams.get('ticket') || searchParams.get('new')) {
      setSearchParams({}, { replace: true })
    }
  }

  async function handleReply(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedTicket) return
    setSending(true)
    setTicketError(null)
    try {
      await replyToTicket(selectedTicket.ticket.id, replyBody)
      const data = await getTicket(selectedTicket.ticket.id)
      setSelectedTicket(data)
      setReplyBody('')
      clearDraft(`reply_${selectedTicket.ticket.id}`)
    } catch (err) {
      setTicketError(
        err instanceof Error ? err.message : 'Failed to send reply.',
      )
    } finally {
      setSending(false)
    }
  }

  const newTickets = tickets.filter(t =>
    t.status === 'open' || t.status === 'new'
  )
  const answeredTickets = tickets.filter(t =>
    t.status === 'answered' || t.status === 'in_progress' || t.status === 'resolved'
  )

  return (
    <div>
      <PageHero photo="support" title={PAGES.support.name} trail={pageTrail('support')} subtitle="Get help from the LCA team with your account, a membership or the website." />

      {/* One column of reading width under the hero, its left edge on the hero's (decision 119). */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
      <div ref={pageBox} className="max-w-3xl scroll-mt-20">
      {/* Common answers first, for anyone, so a visitor gets help before being asked to log in. The ticket stays for the signed-in. */}
      {view === 'list' && <SupportAnswers />}

      {/* While becomeSponsor is on, a way in for someone who came here to ask about sponsoring. */}
      {view === 'list' && FEATURES.becomeSponsor && (
        <p className="mb-6 text-base text-muted-foreground" data-slot="support-sponsor">
          Want to sponsor chess in Louisiana? <Link to={navEntry('becomeSponsor').href ?? '/sponsor'} className="font-semibold text-ink underline underline-offset-4 hover:no-underline">Become a sponsor</Link>.
        </p>
      )}

      {(view !== 'list' || user) && (
        <div className="mb-6 flex items-center justify-between gap-4">
          {view === 'list' ? (
            <h2 className="text-xl font-bold text-ink">Your tickets</h2>
          ) : (
            <Button variant="outline" className={ACTION_SIZE} onClick={backToList}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to tickets
            </Button>
          )}
          {view === 'list' && (
            <Button
              variant="do"
              className={ACTION_SIZE}
              onClick={() => { setView('new'); setSubmitStatus('idle') }}
            >
              <Plus className="size-4" aria-hidden="true" />
              New ticket
            </Button>
          )}
        </div>
      )}

      {ticketError && view === 'list' && (
        <p className="mb-6 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {ticketError}
        </p>
      )}

      {view === 'list' && (
        <div className="space-y-8">
          {!user && (
            <div className="flex items-start gap-4 rounded-xl border bg-card p-6 shadow-sm">
              <MessageSquare className="mt-0.5 size-6 shrink-0 text-gold-ink" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-semibold text-ink">Still stuck? Log in to see your tickets</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Logged in, you can follow each ticket and read our replies here.
                  You can also write to us as a guest, and we will reply by email.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Button asChild variant="do" className={ACTION_SIZE}>
                    <Link to="/login">Log in</Link>
                  </Button>
                  <Button
                    variant="outline"
                    className={ACTION_SIZE}
                    onClick={() => { setView('new'); setSubmitStatus('idle') }}
                  >
                    Continue as guest
                  </Button>
                </div>
              </div>
            </div>
          )}

          {user && loading && (
            <LoadingList words="Loading tickets…"><p className="text-muted-foreground" role="status">Loading tickets…</p></LoadingList>
          )}

          {user && !loading && tickets.length === 0 && (
            <div className="rounded-xl border bg-card p-6 text-muted-foreground">
              <p className="font-medium text-ink">No support tickets yet.</p>
              <p className="mt-1 text-sm">
                Choose <strong>New ticket</strong> to get help from the LCA team.
              </p>
            </div>
          )}

          {user && !loading && newTickets.length > 0 && (
            <div>
              <h3 className="mb-3 text-base font-semibold text-ink">
                Waiting for a reply
              </h3>
              <div className="space-y-3">
                {newTickets.map(ticket => (
                  <TicketRow
                    key={ticket.id}
                    ticket={ticket}
                    onClick={() => openTicket(ticket)}
                  />
                ))}
              </div>
            </div>
          )}

          {user && !loading && answeredTickets.length > 0 && (
            <div>
              <h3 className="mb-3 text-base font-semibold text-ink">
                Answered
              </h3>
              <div className="space-y-3">
                {answeredTickets.map(ticket => (
                  <TicketRow
                    key={ticket.id}
                    ticket={ticket}
                    onClick={() => openTicket(ticket)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {view === 'new' && (
        <div className="max-w-xl">
          {submitStatus === 'success' ? (
            <div className="rounded-xl bg-ok-50 border border-ok-200 p-6">
              <p className="text-ok font-medium text-lg">
                Ticket created
              </p>
              <p className="text-ok-700 text-sm mt-1">
                We'll respond as soon as possible.
              </p>
              {!user && (
                <p className="text-sm text-ok-700 mt-2">
                  <Link to="/login" className="underline font-medium">
                    Log in
                  </Link>{' '}
                  to follow this ticket and read replies on the site.
                  A confirmation has been sent to your email.
                </p>
              )}
              {user && (
                <Button
                  className={cn('mt-4', ACTION_SIZE)}
                  variant="outline"
                  onClick={backToList}
                >
                  View my tickets
                </Button>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateTicket} className="space-y-4 rounded-xl border bg-card p-6 shadow-sm">
              <h2 className="text-xl font-bold text-ink">New ticket</h2>
              {!user && (
                <div className="rounded-lg bg-info-50 border border-info-200 p-4 text-sm text-info-800">
                  <Link to="/login" className="font-medium underline">
                    Log in
                  </Link>{' '}
                  to follow this ticket and read replies on the site.
                  Otherwise we can reply only by email.
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  required
                />
                {user && form.email !== user.email && (
                  <p className="text-xs text-warn-yellow-700 bg-warn-yellow-50 border border-warn-yellow-200 rounded px-3 py-2">
                    This is different from your account email ({user.email}).
                    Replies will be sent to {form.email}.
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="subject">Subject</Label>
                <Input
                  id="subject"
                  value={form.subject}
                  onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="body">Describe your issue</Label>
                <Textarea
                  id="body"
                  rows={6}
                  value={form.body}
                  onChange={e => setForm(f => ({ ...f, body: e.target.value }))}
                  required
                />
              </div>
              {spam.widget}
              {createError && <p role="alert" className="text-sm font-semibold text-destructive">{createError}</p>}
              <Button
                type="submit"
                variant="do"
                className={cn('w-full', ACTION_SIZE)}
                disabled={sending}
              >
                {sending ? 'Creating ticket…' : 'Create ticket'}
              </Button>
            </form>
          )}
        </div>
      )}

      {view === 'ticket' && selectedTicket && (
        <div>
          <div className="flex items-center gap-3 mb-6">
            <h2 ref={subject} tabIndex={-1} className="text-xl font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {selectedTicket.ticket.subject}
            </h2>
            <span
              className={`text-xs px-2 py-1 rounded-full font-medium ${statusColors[selectedTicket.ticket.status] ?? ''}`}
            >
              {statusLabels[selectedTicket.ticket.status] ?? selectedTicket.ticket.status}
            </span>
          </div>

          <div className="space-y-4 mb-8">
            {selectedTicket.messages.map(msg => (
              <div
                key={msg.id}
                className={`rounded-lg p-4 ${
                  msg.sender_type === 'admin'
                    ? 'bg-ink/5 border border-ink/10'
                    : 'bg-muted'
                }`}
              >
                <p className="text-xs font-medium text-muted-foreground mb-2">
                  {msg.sender_type === 'admin' ? 'LCA Support' : 'You'} ·{' '}
                  {`${formatDate(msg.created_at, { stored: 'utc', year: true })}, ${formatTime(msg.created_at, { stored: 'utc' })}`}
                  {isMailMessage(msg.id) ? ' · Sent by email' : ''}
                </p>
                <p className="text-sm whitespace-pre-wrap">{msg.body}</p>
              </div>
            ))}
          </div>

          <form onSubmit={handleReply} className="space-y-3">
            {ticketError && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {ticketError}
              </p>
            )}
            <Label htmlFor="reply">Add a reply</Label>
            <Textarea
              id="reply"
              rows={4}
              value={replyBody}
              onChange={e => {
                setReplyBody(e.target.value)
                writeDraft(`reply_${selectedTicket.ticket.id}`, { body: e.target.value })
              }}
              placeholder="Type your reply…"
              required
            />
            <Button
              type="submit"
              variant="do"
              className={ACTION_SIZE}
              disabled={sending}
            >
              {sending ? 'Sending…' : 'Send reply'}
            </Button>
          </form>
        </div>
      )}
      </div>
      </div>
    </div>
  )
}

function TicketRow({
  ticket,
  onClick,
}: {
  ticket: ApiSupportTicket
  onClick: () => void
}) {
  return (
    <button
      data-row={ticket.id}
      onClick={onClick}
      className="w-full text-left rounded-xl border bg-card p-4 hover:bg-muted/50 transition-colors"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-ink">
            {ticket.subject}
          </p>
          <p className="text-sm text-muted-foreground mt-0.5 line-clamp-1">
            {ticket.last_message}
          </p>
        </div>
        <span
          className={`text-xs px-2 py-1 rounded-full font-medium shrink-0 ${
            statusColors[ticket.status] ?? ''
          }`}
        >
          {statusLabels[ticket.status] ?? ticket.status}
        </span>
      </div>
      <p className="text-xs text-muted-foreground mt-2">
        {formatDate(ticket.updated_at, { stored: 'utc', year: true })} ·{' '}
        {ticket.message_count} message{ticket.message_count !== 1 ? 's' : ''}
      </p>
    </button>
  )
}
