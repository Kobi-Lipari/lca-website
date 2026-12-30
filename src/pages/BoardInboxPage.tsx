// src/pages/BoardInboxPage.tsx
//
// Routed at /board/inbox behind ProtectedRoute. The API enforces seat access;
// this page renders its own empty state for signed-in members who hold none.
//
// For an admin every seat is readable, which makes the list long and flat —
// hence the filters and the "needs attention" grouping. The point of an admin
// seeing all of it is catching what nobody answered, not reading everything.
//
// On a phone the list and the open message are one column, so the message
// opens below the whole list. Opening one brings it into view and puts the
// keyboard on its subject, and "Back to the list" returns to the row it came
// from. On a wide screen the two sit side by side and nothing moves.
//
// A list that could not be loaded says so and offers another try; only a
// refusal from the server (not signed in, not allowed) reads as "no inbox".

import { Link } from 'react-router-dom'
import { PinnedNote } from '@/components/PinnedNote'
import { isMailMessage } from '@domain/mail/helpReply'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, ClipboardPaste, Inbox, MailOpen, Send, Trash2, UserX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'
import { GOLD_BUTTON as GOLD } from '@/lib/brand'
import {
  addBoardTicketNote,
  getBoardTicket,
  deleteBoardTicket,
  getBoardTickets,
  replyToBoardTicket,
  updateBoardTicketStatus,
  type ApiBoardTicket,
  type ApiTicketMessage,
} from '@/lib/api'
import { ApiError } from '@/lib/http'
import { needsSecondStep } from '@/areas/admin/secondStep'
import { showRow, useOpenInView } from '@/hooks/useOpenInView'
import { formatDate, formatTime } from '@/lib/format'

const STATUS_LABEL: Record<string, string> = {
  open: 'New',
  in_progress: 'In progress',
  resolved: 'Resolved',
}

function formatWhen(value: string): string {
  return `${formatDate(value, { stored: 'utc', year: true })}, ${formatTime(value, { stored: 'utc' })}`
}

function daysSince(value: string | null): number {
  if (!value) return 0
  const d = new Date(value.replace(' ', 'T') + 'Z')
  if (Number.isNaN(d.getTime())) return 0
  return Math.floor((Date.now() - d.getTime()) / 86_400_000)
}

/** Last real message came from the visitor — nobody has answered yet. */
function awaitingReply(t: ApiBoardTicket): boolean {
  return t.status !== 'resolved' && t.last_sender_type !== 'admin'
}

export function BoardInboxPage() {
  usePageTitle('Board inbox')

  const [tickets, setTickets] = useState<ApiBoardTicket[]>([])
  const [isAdmin, setIsAdmin] = useState(false)
  const [general, setGeneral] = useState(false)
  const [codeNeeded, setCodeNeeded] = useState(false)
  const [selected, setSelected] = useState<ApiBoardTicket | null>(null)
  const [messages, setMessages] = useState<ApiTicketMessage[]>([])
  const [mode, setMode] = useState<'reply' | 'note'>('reply')
  const [draft, setDraft] = useState('')
  const [occurredAt, setOccurredAt] = useState('')
  const [seatFilter, setSeatFilter] = useState('')
  const [onlyUnanswered, setOnlyUnanswered] = useState(false)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [denied, setDenied] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  // How many times the list has been asked for; Try again asks once more.
  const [attempt, setAttempt] = useState(0)
  const listBox = useRef<HTMLDivElement>(null)
  const detailBox = useRef<HTMLDivElement>(null)
  const subject = useRef<HTMLHeadingElement>(null)
  const openId = selected?.id ?? null

  const [opens, setOpens] = useState(0)
  useOpenInView(openId, opens, detailBox, subject)

  /** Back to the row the open message came from. */
  function backToList() {
    showRow(listBox.current?.querySelector<HTMLElement>('button[aria-current="true"]') ?? listBox.current)
  }
  const [deleting, setDeleting] = useState(false)

  async function loadList() {
    const data = await getBoardTickets()
    setTickets(data.tickets)
    setIsAdmin(!!data.isAdmin)
    setGeneral(!!data.general)
  }

  useEffect(() => {
    let cancelled = false
    getBoardTickets()
      .then((data) => {
        if (cancelled) return
        setTickets(data.tickets)
        setIsAdmin(!!data.isAdmin)
        setGeneral(!!data.general)
        // Links in notification emails open the message directly.
        const linked = new URLSearchParams(window.location.search).get('ticket')
        const match = linked ? data.tickets.find((t) => t.id === linked) : undefined
        if (match) void openTicket(match)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        // The server's own refusal is "no inbox"; anything else (no connection, a fault) is a list that did not load.
        if (needsSecondStep(err)) setCodeNeeded(true)
        else if (err instanceof ApiError && (err.status === 401 || err.status === 403)) setDenied(true)
        else setLoadFailed(true)
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [attempt])

  // Built from the tickets themselves rather than the seat list: a seat with
  // no messages needs no filter entry.
  const seatOptions = useMemo(() => {
    const map = new Map<string, string>()
    tickets.forEach((t) => map.set(t.seat_id ?? 'general', t.seat_role))
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [tickets])

  const visible = tickets.filter((t) => {
    if (seatFilter && (t.seat_id ?? 'general') !== seatFilter) return false
    if (onlyUnanswered && !awaitingReply(t)) return false
    return true
  })

  const unansweredCount = tickets.filter(awaitingReply).length
  const vacantCount = tickets.filter((t) => t.seat_holder_count === 0 && awaitingReply(t)).length

  async function openTicket(ticket: ApiBoardTicket) {
    setOpens((n) => n + 1)
    setSelected(ticket)
    setMessages([])
    setDraft('')
    setOccurredAt('')
    setMode('reply')
    setError(null)
    try {
      const data = await getBoardTicket(ticket.id)
      setMessages(data.messages)
    } catch {
      setError('Could not open that message.')
    }
  }

  async function handleSubmit() {
    if (!selected || !draft.trim()) return
    setSending(true)
    setError(null)
    try {
      if (mode === 'note') {
        // datetime-local gives "2026-08-25T14:30"; SQLite wants a space.
        await addBoardTicketNote(
          selected.id,
          draft.trim(),
          occurredAt ? occurredAt.replace('T', ' ') + ':00' : null,
        )
      } else {
        await replyToBoardTicket(selected.id, draft.trim())
      }
      const data = await getBoardTicket(selected.id)
      setMessages(data.messages)
      setDraft('')
      setOccurredAt('')
      await loadList()
    } catch {
      setError(
        mode === 'note'
          ? 'That note didn\u2019t save. Try again.'
          : 'That reply didn\u2019t send. Try again.',
      )
    } finally {
      setSending(false)
    }
  }

  async function handleDelete() {
    if (!selected) return
    // Irreversible and it takes the conversation with it, so the confirm
    // names the ticket rather than asking "are you sure?" about nothing.
    if (!confirm(
      `Permanently delete "${selected.subject}" from ${selected.name}?

` +
      'The message history goes too. This cannot be undone.',
    )) return

    setDeleting(true)
    try {
      await deleteBoardTicket(selected.id)
      setSelected(null)
      setMessages([])
      await loadList()
    } catch {
      setError('Could not delete that ticket.')
    } finally {
      setDeleting(false)
    }
  }

  async function handleResolve() {
    if (!selected) return
    const next = selected.status === 'resolved' ? 'in_progress' : 'resolved'
    try {
      await updateBoardTicketStatus(selected.id, next)
      setSelected({ ...selected, status: next })
      await loadList()
    } catch {
      setError('Could not change the status.')
    }
  }

  if (loading) {
    return <p className="mx-auto max-w-6xl px-6 py-10 text-sm text-muted-foreground">Loading…</p>
  }

  if (loadFailed) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-center">
        <h1 className="text-xl font-bold text-ink">The board inbox did not load</h1>
        <p role="alert" className="mt-2 text-sm text-muted-foreground">
          Nothing is lost. Check your connection, then try again.
        </p>
        <Button type="button" variant="outline" className="mt-4 min-h-11" onClick={() => { setLoadFailed(false); setLoading(true); setAttempt((n) => n + 1) }}>
          Try again
        </Button>
      </div>
    )
  }

  if (codeNeeded) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-center">
        <h1 className="text-xl font-bold text-ink">Your code is needed</h1>
        <p className="mt-2 text-sm text-muted-foreground">The board inbox needs a code from an authenticator app on your phone.</p>
        <Link to="/account/security" className="mt-2 inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4">Set up or enter your code</Link>
      </div>
    )
  }

  if (denied) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-center">
        <h1 className="text-xl font-bold text-ink">No board inbox</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This page is for members currently holding a board seat.
        </p>
      </div>
    )
  }

  return (
    <div>
      <section className="border-b-[3px] border-lca-gold bg-brand-navy">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <h1 className="text-2xl font-bold tracking-tight text-white">Board inbox</h1>
          <p className="mt-1 text-sm text-white/60">
            {isAdmin
              ? 'Every board seat, so nothing goes unanswered.'
              : general
                ? 'Messages sent to your seats and to the general inbox, including any received before you took the seat.'
                : 'Messages sent to the seats you hold, including any received before you took the seat.'}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-8">
        {error && (
          <PinnedNote>
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          </PinnedNote>
        )}

        {isAdmin && vacantCount > 0 && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-lca-gold/50 bg-lca-gold/10 px-4 py-3">
            <UserX className="mt-0.5 size-4 flex-shrink-0 text-gold-ink-badge" />
            <p className="text-sm text-gold-ink-badge">
              {vacantCount} unanswered {vacantCount === 1 ? 'message is' : 'messages are'} on
              {vacantCount === 1 ? ' a seat' : ' seats'} nobody currently holds. Only
              admins can see {vacantCount === 1 ? 'it' : 'them'}. Link a member in
              Admin → Board seats, or answer here.
            </p>
          </div>
        )}

        {tickets.length === 0 ? (
          <div className="rounded-xl border bg-card p-10 text-center">
            <Inbox className="mx-auto size-6 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium text-ink">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Messages sent through the board page will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by seat"
                value={seatFilter}
                onChange={(e) => setSeatFilter(e.target.value)}
                className="min-h-11 rounded-md border bg-background px-2 text-sm"
              >
                <option value="">All seats ({tickets.length})</option>
                {seatOptions.map(([id, role]) => (
                  <option key={id} value={id}>
                    {role} ({tickets.filter((t) => (t.seat_id ?? 'general') === id).length})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setOnlyUnanswered((v) => !v)}
                aria-pressed={onlyUnanswered}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                  onlyUnanswered
                    ? 'border-brand-navy bg-brand-navy text-white underline underline-offset-4'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Awaiting reply ({unansweredCount})
              </button>
            </div>

            {/* One column that may shrink (grid-cols-1), or a long subject, which is cut with an ellipsis, held the column
                at its full width and pushed the page sideways on a phone. */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
              <div ref={listBox} tabIndex={-1} className="min-w-0 space-y-2">
                {visible.length === 0 && (
                  <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
                    Nothing matches that filter.
                  </p>
                )}
                {visible.map((t) => {
                  const waiting = awaitingReply(t)
                  const age = daysSince(t.last_activity_at ?? t.created_at)
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openTicket(t)}
                      // The ticket open shows a thick edge as well as its colour, and says it is the one open.
                      aria-current={selected?.id === t.id ? 'true' : undefined}
                      className={cn(
                        'w-full rounded-lg border p-3 text-left transition-colors hover:bg-muted/40',
                        selected?.id === t.id ? 'border-l-4 border-lca-gold border-l-ink bg-lca-gold/8' : 'bg-card',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] font-semibold uppercase tracking-wide text-ink">
                          {t.seat_role}
                        </span>
                        <span className="flex-shrink-0 text-[10px] text-muted-foreground">
                          {STATUS_LABEL[t.status] ?? t.status}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-ink">
                        {t.subject}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{t.number ? `Ticket: ${t.number} · ` : ''}{t.name}</p>
                      {(waiting || t.seat_holder_count === 0) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {waiting && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10px] font-medium text-ink">
                              <AlertTriangle className="size-2.5 text-destructive" aria-hidden="true" />
                              No reply{age > 0 ? ` · ${age}d` : ''}
                            </span>
                          )}
                          {t.seat_holder_count === 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              <UserX className="size-2.5" /> Seat unfilled
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>

              <div ref={detailBox} className="min-w-0 scroll-mt-20">
                {selected ? (
                  <div className="rounded-xl border bg-card p-5 shadow-sm">
                    <button
                      type="button"
                      onClick={backToList}
                      className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-2 lg:hidden"
                    >
                      <ArrowLeft className="size-4" aria-hidden="true" />
                      Back to the list
                    </button>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink">
                          {selected.seat_role}
                        </p>
                        <h2 ref={subject} tabIndex={-1} className="mt-0.5 break-words font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {selected.subject}
                        </h2>
                        <p className="mt-0.5 break-words text-xs text-muted-foreground">
                          {selected.number ? `Ticket: ${selected.number} · ` : ''}{selected.name} · {selected.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
{selected.can_reply !== false && (
                        <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={handleResolve}>
                          <MailOpen className="mr-1.5 size-3.5" />
                          {selected.status === 'resolved' ? 'Reopen' : 'Mark resolved'}
                        </Button>
                        )}
{selected.can_delete !== false && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11 text-bad hover:bg-bad-50"
                          disabled={deleting}
                          onClick={handleDelete}
                          aria-label="Delete this ticket"
                        >
                          <Trash2 className="mr-1.5 size-3.5" />
                          {deleting ? 'Deleting…' : 'Delete'}
                        </Button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4 py-4">
                      {messages.map((m) =>
                        m.is_note ? (
                          <div
                            key={m.id}
                            className="rounded-lg border border-dashed border-lca-gold/50 bg-lca-gold/5 p-3"
                          >
                            <p className="text-[11px] font-medium text-gold-ink-badge">
                              Logged by {m.logged_by_name ?? 'a board member'}
                              {' · '}
                              {formatWhen(m.occurred_at ?? m.created_at)}
                            </p>
                            <p className="mt-1 whitespace-pre-line text-sm text-foreground">{m.body}</p>
                          </div>
                        ) : (
                          <div key={m.id} className={m.sender_type === 'admin' ? 'pl-6' : ''}>
                            <p className="text-[11px] text-muted-foreground">
                              {m.sender_type === 'admin' ? 'LCA' : selected.name} · {formatWhen(m.created_at)}{isMailMessage(m.id) ? ' · Sent by email' : ''}
                            </p>
                            <p className="mt-1 whitespace-pre-line text-sm text-foreground">{m.body}</p>
                          </div>
                        ),
                      )}
                    </div>

                    {selected.can_reply === false ? (
                      <p className="border-t pt-4 text-sm text-muted-foreground">You can read this message but not answer it.</p>
                    ) : (
                    <div className="border-t pt-4">
                      <div className="mb-3 inline-flex rounded-lg border p-0.5">
                        <button
                          type="button"
                          onClick={() => setMode('reply')}
                          aria-pressed={mode === 'reply'}
                          className={cn(
                            'inline-flex min-h-11 items-center rounded-md px-3 py-1 text-xs font-medium',
                            mode === 'reply' ? 'bg-brand-navy text-white underline underline-offset-4' : 'text-muted-foreground',
                          )}
                        >
                          Reply
                        </button>
                        <button
                          type="button"
                          onClick={() => setMode('note')}
                          aria-pressed={mode === 'note'}
                          className={cn(
                            'inline-flex min-h-11 items-center rounded-md px-3 py-1 text-xs font-medium',
                            mode === 'note' ? 'bg-brand-navy text-white underline underline-offset-4' : 'text-muted-foreground',
                          )}
                        >
                          Log an email
                        </button>
                      </div>

                      {mode === 'note' && (
                        <div className="mb-3">
                          <label className="text-xs text-muted-foreground" htmlFor="occurredAt">
                            When was it sent? (optional)
                          </label>
                          <Input
                            id="occurredAt"
                            type="datetime-local"
                            className="mt-1 h-11 max-w-[240px] text-sm"
                            value={occurredAt}
                            onChange={(e) => setOccurredAt(e.target.value)}
                          />
                        </div>
                      )}

                      <Textarea
                        rows={mode === 'note' ? 6 : 4}
                        placeholder={
                          mode === 'note'
                            ? 'Paste the email exchange here…'
                            : 'Write a reply…'
                        }
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                      <Button
                        type="button"
                        className={cn('mt-3 min-h-11', GOLD)}
                        disabled={sending || !draft.trim()}
                        onClick={handleSubmit}
                      >
                        {mode === 'note' ? (
                          <ClipboardPaste className="mr-1.5 size-3.5" />
                        ) : (
                          <Send className="mr-1.5 size-3.5" />
                        )}
                        {sending
                          ? 'Saving…'
                          : mode === 'note'
                            ? 'Save to record'
                            : 'Send reply'}
                      </Button>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {mode === 'note'
                          ? 'Nothing is emailed. This only adds to the record, for a conversation that already happened elsewhere.'
                          : 'They\u2019ll get this by email and can reply from there.'}
                      </p>
                    </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
                    Pick a message to read it.
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}