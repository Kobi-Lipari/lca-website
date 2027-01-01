import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, MessageSquare, RefreshCw, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/areas/admin/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  adminGetTicket,
  adminGetTickets,
  adminReplyToTicket,
  adminDeleteTicket,
  adminUpdateTicket,
  type ApiSupportTicket,
  type ApiSupportMessage,
} from '@/lib/api'
import { ADMIN_SCROLL, PHONE_FLOWS } from '@/lib/brand'
import { useViewOnly } from '@/hooks/useViewOnly'
import { showRow, useOpenInView } from '@/hooks/useOpenInView'
import { formatDate, formatTime } from '@/lib/format'
import { PageHelp } from '@/areas/admin/components/PageHelp'
import { isMailMessage } from '@domain/mail/helpReply'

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
  in_progress: 'In Progress',
  resolved: 'Resolved',
}

interface AdminApiSupportTicket extends ApiSupportTicket {
  name: string
  email: string
}

/** `embedded`: rendered as a section of the admin panel (no outer page padding). */
export function AdminSupportPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [tab, setTab] = useState<'new' | 'answered'>('new')
  const [tickets, setTickets] = useState<AdminApiSupportTicket[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedTicket, setSelectedTicket] = useState<{
    ticket: AdminApiSupportTicket
    messages: ApiSupportMessage[]
  } | null>(null)
  const [replyBody, setReplyBody] = useState('')
  const [sending, setSending] = useState(false)
  // What came of the last reply, kept with its ticket so it never shows under another.
  const [outcome, setOutcome] = useState<{ ticketId: string; error: string | null } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const viewOnly = useViewOnly()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [searchParams] = useSearchParams()
  const linkedTicketId = searchParams.get('ticket')
  // What came of marking a ticket answered with no email, kept with its ticket.
  const [marked, setMarked] = useState<{ ticketId: string; error: string | null } | null>(null)
  const [marking, setMarking] = useState(false)
  // On a phone the ticket opens under the whole list, so it is brought into view.
  const listBox = useRef<HTMLDivElement>(null)
  const detailBox = useRef<HTMLDivElement>(null)
  const subject = useRef<HTMLHeadingElement>(null)
  const [opens, setOpens] = useState(0)
  useOpenInView(selectedTicket?.ticket.id ?? null, opens, detailBox, subject)

  async function loadTickets() {
    setLoading(true)
    try {
      const data = await adminGetTickets()
      setTickets(data.tickets as AdminApiSupportTicket[])
    } catch {
      // Keep whatever is already on screen; a transient failure should not
      // blank the list out from under someone mid-read.
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    adminGetTickets()
      .then((data) => { if (!cancelled) setTickets(data.tickets as AdminApiSupportTicket[]) })
      // Keep whatever is already on screen; a transient failure should not
      // blank the list out from under someone mid-read.
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  // Links in staff emails open the ticket directly (?ticket=<id>).
  useEffect(() => {
    if (!linkedTicketId) return
    let cancelled = false
    adminGetTicket(linkedTicketId)
      .then((data) => {
        if (cancelled) return
        const t = data.ticket as AdminApiSupportTicket
        setSelectedTicket({ ticket: t, messages: data.messages })
        if (t.status !== 'open' && t.status !== 'new') setTab('answered')
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [linkedTicketId])

  async function openTicket(ticket: AdminApiSupportTicket) {
    const data = await adminGetTicket(ticket.id)
    setSelectedTicket({
      ticket: data.ticket as AdminApiSupportTicket,
      messages: data.messages,
    })
    setOpens((n) => n + 1)
    setReplyBody('')
    setOutcome(null)
  }

  /** For a matter handled some other way: it leaves New and Needs attention, and nobody is emailed. */
  async function handleMarkAnswered() {
    if (!selectedTicket) return
    const ticketId = selectedTicket.ticket.id
    setMarking(true)
    setMarked(null)
    try {
      await adminUpdateTicket(ticketId, 'resolved')
      setSelectedTicket((current) => current?.ticket.id === ticketId
        ? { ...current, ticket: { ...current.ticket, status: 'resolved' } }
        : current)
      setMarked({ ticketId, error: null })
      await loadTickets()
    } catch (err) {
      setMarked({ ticketId, error: err instanceof Error ? err.message : 'Please try again.' })
    } finally {
      setMarking(false)
    }
  }

  async function handleDelete() {
    if (!selectedTicket) return
    setConfirmDelete(false)
    setDeleteError(null)
    try {
      await adminDeleteTicket(selectedTicket.ticket.id)
      setSelectedTicket(null)
      await loadTickets()
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete the ticket')
    }
  }

  /** Reloads the open ticket, unless another has been opened since. */
  async function showTicket(ticketId: string) {
    const data = await adminGetTicket(ticketId)
    setSelectedTicket((current) => current?.ticket.id === ticketId
      ? { ticket: data.ticket as AdminApiSupportTicket, messages: data.messages }
      : current)
  }

  async function handleReply(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedTicket) return
    const ticketId = selectedTicket.ticket.id
    setSending(true)
    setOutcome(null)
    try {
      // The server marks the ticket as it saves the reply, so no status change is asked for here.
      await adminReplyToTicket(ticketId, replyBody)
    } catch (err) {
      // It may have been saved before the failure, so show the conversation as it now is.
      await showTicket(ticketId).catch(() => {})
      setOutcome({ ticketId, error: (err instanceof Error ? err.message : 'Could not send the reply').replace(/\.$/, '') })
      setSending(false)
      return
    }
    // Sent. The box empties now, so a reload that fails cannot lead to a second send.
    setReplyBody('')
    setOutcome({ ticketId, error: null })
    try {
      await showTicket(ticketId)
      await loadTickets()
    } catch {
      // Keep whatever is already on screen; the reply itself went.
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
  const displayTickets = tab === 'new' ? newTickets : answeredTickets

  return (
    <div className={embedded ? '' : 'mx-auto max-w-6xl px-4 sm:px-6 py-12'}>
      <div className={embedded ? 'mb-5 flex items-center justify-between gap-3' : 'flex items-center justify-between mb-8'}>
        <div>
          {embedded
            ? <h2 className="text-xl font-bold text-ink">Support tickets</h2>
            : <h1 className="text-3xl font-bold text-ink">Support Tickets</h1>}
          {embedded
            ? <PageHelp id="support" fallback={<p className="text-muted-foreground mt-1">Manage member support requests</p>} />
            : <p className="text-muted-foreground mt-1">Manage member support requests</p>}
        </div>
        <Button variant="outline" className="min-h-11" onClick={loadTickets}>
          <RefreshCw className="size-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div ref={listBox} tabIndex={-1} className="min-w-0">
          <div className="flex gap-2 mb-4">
            <button
              type="button"
              onClick={() => setTab('new')}
              aria-pressed={tab === 'new'}
              className={`min-h-11 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === 'new'
                  ? 'bg-brand-navy text-white underline underline-offset-4'
                  : 'bg-muted text-ink hover:bg-muted/80'
              }`}
            >
              New
              {newTickets.length > 0 && (
                <span className="ml-2 bg-lca-gold text-brand-navy text-xs px-1.5 py-0.5 rounded-full font-bold">
                  {newTickets.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('answered')}
              aria-pressed={tab === 'answered'}
              className={`min-h-11 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === 'answered'
                  ? 'bg-brand-navy text-white underline underline-offset-4'
                  : 'bg-muted text-ink hover:bg-muted/80'
              }`}
            >
              Answered
            </button>
          </div>

          {loading && (
            <p className="text-muted-foreground text-sm" role="status">
              Loading tickets…
            </p>
          )}

          {!loading && displayTickets.length === 0 && (
            <div className="rounded-lg border p-6 text-center text-muted-foreground">
              <MessageSquare className="size-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No {tab} tickets</p>
            </div>
          )}

          <div className={`${ADMIN_SCROLL} ${PHONE_FLOWS} space-y-2 pr-1`}>
            {displayTickets.map(ticket => (
              <button
                key={ticket.id}
                type="button"
                onClick={() => openTicket(ticket)}
                // The ticket open shows a thick edge as well as its colour, and says it is the one open.
                aria-current={selectedTicket?.ticket.id === ticket.id ? 'true' : undefined}
                className={`w-full text-left rounded-lg border p-4 transition-colors ${
                  selectedTicket?.ticket.id === ticket.id
                    ? 'border-l-4 border-ink'
                    : 'hover:bg-muted/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-ink truncate">
                      {ticket.subject}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">
                      {ticket.number ? `Ticket: ${ticket.number} · ` : ''}{ticket.name} · {ticket.email}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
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
                  {`${formatDate(ticket.updated_at, { stored: 'utc', year: true })}, ${formatTime(ticket.updated_at, { stored: 'utc' })}`} ·{' '}
                  {ticket.message_count} message
                  {ticket.message_count !== 1 ? 's' : ''}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div ref={detailBox} className="min-w-0 scroll-mt-20">
          {!selectedTicket && (
            <div className="rounded-lg border p-8 text-center text-muted-foreground h-full flex flex-col items-center justify-center">
              <MessageSquare className="size-10 mb-3 opacity-30" />
              <p>Select a ticket to view the conversation</p>
            </div>
          )}

          {selectedTicket && (
            <div className="rounded-lg border p-5">
              <button
                type="button"
                onClick={() => showRow(listBox.current?.querySelector<HTMLElement>('button[aria-current="true"]') ?? listBox.current)}
                className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-2 lg:hidden"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Back to the list
              </button>
              <div className="flex items-start justify-between gap-3 mb-4 pb-4 border-b">
                <div className="min-w-0 break-words">
                  <h3 ref={subject} tabIndex={-1} className="font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {selectedTicket.ticket.subject}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {selectedTicket.ticket.number ? `Ticket: ${selectedTicket.ticket.number} · ` : ''}{selectedTicket.ticket.name} · {selectedTicket.ticket.email}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`text-xs px-2 py-1 rounded-full font-medium ${
                      statusColors[selectedTicket.ticket.status] ?? ''
                    }`}
                  >
                    {statusLabels[selectedTicket.ticket.status] ?? selectedTicket.ticket.status}
                  </span>
                  {!viewOnly && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}
                      className="min-h-11 min-w-11 px-2 text-muted-foreground hover:text-destructive" aria-label={`Delete ticket: ${selectedTicket.ticket.subject}`}>
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
              {!viewOnly && selectedTicket.ticket.status !== 'resolved' && (
                <Button type="button" variant="outline" className="mb-3 min-h-11" disabled={marking} onClick={handleMarkAnswered}>
                  Mark answered without email
                </Button>
              )}
              {marked?.ticketId === selectedTicket.ticket.id && (marked.error
                ? <p role="alert" className="mb-3 text-sm text-destructive">Could not mark it answered. {marked.error}</p>
                : <p role="status" className="mb-3 text-sm text-ok">Marked answered. No email was sent.</p>)}
              {deleteError && <p className="mb-3 text-sm text-destructive">{deleteError}</p>}
              {confirmDelete && (
                <ConfirmDialog
                  message={`Permanently delete "${selectedTicket.ticket.subject}" from ${selectedTicket.ticket.name}? The whole conversation goes too. This can't be undone.`}
                  onConfirm={handleDelete}
                  onCancel={() => setConfirmDelete(false)}
                />
              )}

              <div className="space-y-3 mb-5 max-h-80 overflow-y-auto max-sm:max-h-none">
                {selectedTicket.messages.map(msg => (
                  <div
                    key={msg.id}
                    className={`rounded-lg p-3 ${
                      msg.sender_type === 'admin'
                        ? 'bg-ink/5 border border-ink/10'
                        : 'bg-muted'
                    }`}
                  >
                    <p className="text-xs font-medium text-ink mb-1">
                      {msg.sender_type === 'admin'
                        ? 'LCA Support'
                        : selectedTicket.ticket.name}{' '}
                      · {`${formatDate(msg.created_at, { stored: 'utc', year: true })}, ${formatTime(msg.created_at, { stored: 'utc' })}`}
                      {isMailMessage(msg.id) ? ' · Sent by email' : ''}
                    </p>
                    <p className="text-sm whitespace-pre-wrap">{msg.body}</p>
                  </div>
                ))}
              </div>

              {viewOnly ? (
                <p className="text-sm text-muted-foreground">You can read this message but not answer it.</p>
              ) : (
              <form onSubmit={handleReply} className="space-y-3">
                <Label htmlFor="adminReply">Reply to member</Label>
                <Textarea
                  id="adminReply"
                  rows={4}
                  value={replyBody}
                  onChange={e => setReplyBody(e.target.value)}
                  placeholder="Type your reply… This will be emailed to the member."
                  required
                />
                <Button
                  type="submit"
                  className="min-h-11 w-full bg-brand-navy hover:bg-brand-navy/90 dark:text-white"
                  disabled={sending}
                >
                  {sending ? 'Sending…' : 'Send reply & mark answered'}
                </Button>
                {outcome?.ticketId === selectedTicket.ticket.id && (outcome.error
                  ? <p role="alert" className="text-sm text-destructive">The reply may not have been sent. {outcome.error}. Check the messages above before sending again.</p>
                  : <p role="status" className="text-sm text-ok">Reply sent</p>)}
              </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}