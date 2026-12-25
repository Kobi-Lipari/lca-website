// src/areas/admin/mail/SentTab.tsx
//
// The Email page's Sent tab (ws16-mail-page-plan-v2.md, option A): every send, newest first, with Stop on a newsletter
// or an advertisement that is sending, then the Not delivered list while mailTools is on. The rows are what GET
// /api/admin/campaigns answers: every send for one who sends everything, and for the Media manager seat's holder what
// the server lets them see (decision 110: the newsletter's and the advertisements' sends and their own letters to chosen
// people). While the server still refuses the seat that call, the seat sees the newsletter's and the advertisements'
// sends from GET /api/admin/mail/newsletter, as before. Each send's state is said in words with its own mark, never by
// colour alone.
//
// A letter to chosen people given a time (S1) is a row of its own: "Scheduled", with the clock, its "Scheduled for
// Tuesday, December 15, 2026 at 7:00 PM" line, and "Change the time" and "Stop it" (ScheduleActions.tsx); or "Not
// sent", with why in the server's words.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, CircleAlert, CircleHelp, Clock, XCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { NotDeliveredPanel } from '@/areas/admin/components/NotDeliveredPanel'
import { getCampaigns, getNewsletter, stopNewsletter } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { serverWords } from '@/lib/serverWords'
import { formatDate, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { scheduledForWords } from '@domain/mail/sendLater'
import { sentRows, type CampaignSend, type ListSend, type MailSender, type SentRow } from './mailTabs'
import { ScheduleActions } from './ScheduleActions'

const STATE: Record<SentRow['status'], { words: string; icon: typeof Clock; className: string }> = {
  sending: { words: 'Sending', icon: Clock, className: 'bg-info-100 text-info-800' },
  completed: { words: 'Sent', icon: CheckCircle2, className: 'bg-ok-100 text-ok' },
  failed: { words: 'Failed', icon: XCircle, className: 'bg-bad-100 text-bad-700' },
  // A letter to chosen people given a time (migration 0090): waiting, or held by the worker. "Not sent" has a mark of
  // its own, so it is told apart from "Failed" by more than its words' color.
  scheduled: { words: 'Scheduled', icon: Clock, className: 'bg-info-100 text-info-800' },
  held: { words: 'Not sent', icon: CircleAlert, className: 'bg-bad-100 text-bad-700' },
}

/** A state the page does not know, as a newer server might give: said plainly, in a neutral look, never as sending. */
const UNKNOWN_STATE = { words: 'State not known', icon: CircleHelp, className: 'bg-muted text-ink' }

/** The day with its weekday and year, and the time, in Louisiana, as the site writes a stored time. */
function whenWords(createdAt: string): string {
  return `${formatDate(createdAt, { stored: 'utc', year: true })} at ${formatTime(createdAt, { stored: 'utc' })}`
}

/** The counts of one send, in words; a letter not sent yet, who it is to go to. */
function countWords(row: SentRow): string {
  if (row.kind === 'schedule') return `To ${row.total.toLocaleString('en-US')} ${row.total === 1 ? 'person' : 'people'}.`
  const reached = `${row.sent.toLocaleString('en-US')} of ${row.total.toLocaleString('en-US')} sent`
  return row.failed > 0 ? `${reached}. ${row.failed.toLocaleString('en-US')} could not be sent.` : `${reached}.`
}

/** The question Stop asks first, naming the send it stops. */
function stopQuestion(row: SentRow): string {
  const what = row.stops === 'tournament' ? 'the tournament advertisement' : 'the newsletter'
  return `Stop ${what} "${row.subject}"? People not reached yet will not get it.`
}

/** How often the tab reads the sends again while one is sending, as Group email does. */
const POLL_MS = 3000

/**
 * The sends the person may see: what GET /api/admin/campaigns answers them. For the Media manager seat, whom the server
 * refused that call before decision 110's change, a refusal leaves the newsletter's and the advertisements' sends.
 */
async function readRows(sender: MailSender): Promise<{ rows: SentRow[]; fromServer: boolean }> {
  const [newsletter, tournament, campaigns] = await Promise.all([
    getNewsletter('newsletter').then((answer) => answer.summary.recent as ListSend[]),
    FEATURES.mailTournaments
      ? getNewsletter('tournament').then((answer) => answer.summary.recent as ListSend[]).catch(() => [] as ListSend[])
      : Promise.resolve([] as ListSend[]),
    (sender === 'everything' ? getCampaigns() : getCampaigns().catch(() => null)) as Promise<CampaignSend[] | null>,
  ])
  return { rows: sentRows({ newsletter, tournament }, campaigns), fromServer: campaigns !== null }
}

export function SentTab({ sender, mayCall }: { sender: MailSender; mayCall: boolean }) {
  const headingId = useId()
  const [rows, setRows] = useState<SentRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  /** True once a list has been read and drawn. */
  const drawn = useRef(false)
  const [stopping, setStopping] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  // Whether the rows are the server's answer of every send the person may see, or the lists alone (the seat, refused).
  const [fromServer, setFromServer] = useState(false)
  const saidLine = useRef<HTMLParagraphElement>(null)
  // Each stop of a waiting letter moves the focus to the line that says so, once that line is drawn with its words.
  const [stopsSaid, setStopsSaid] = useState(0)
  useEffect(() => {
    if (stopsSaid > 0) saidLine.current?.focus()
  }, [stopsSaid])
  const keep = useCallback((read: { rows: SentRow[]; fromServer: boolean }) => {
    setRows(read.rows)
    setFromServer(read.fromServer)
    drawn.current = true
  }, [])

  const load = useCallback(async () => {
    try {
      keep(await readRows(sender))
      setFailed(false)
    } catch {
      // A read that fails while a list is already drawn (one of the reads made every few seconds during a send)
      // keeps the list: the next read mends it. Only a page with nothing to show says it could not be loaded.
      setFailed(!drawn.current)
    }
  }, [sender, keep])

  useEffect(() => {
    if (!mayCall) return
    let cancelled = false
    readRows(sender)
      .then((read) => { if (!cancelled) keep(read) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [mayCall, sender, keep])

  // While a send is going out, its counts and its state are read again every few seconds.
  const anySending = rows?.some((row) => row.status === 'sending') ?? false
  useEffect(() => {
    if (!mayCall || !anySending) return
    const timer = setInterval(() => { void load() }, POLL_MS)
    return () => clearInterval(timer)
  }, [mayCall, anySending, load])

  async function stop(row: SentRow) {
    if (!row.stops || !window.confirm(stopQuestion(row))) return
    setStopping(row.id)
    setSaid('')
    try {
      // Stop stops whatever is sending on the row's list, so the list is read first: if this row is no longer the one
      // sending, nothing is stopped.
      const read = await readRows(sender)
      keep(read)
      const now = read.rows
      if (!now.some((r) => r.id === row.id && r.status === 'sending' && r.stops === row.stops)) {
        setSaid(`"${row.subject}" is no longer sending. Nothing was stopped.`)
        return
      }
      const { stopped } = await stopNewsletter(row.stops)
      setSaid(`Stopped. ${stopped.toLocaleString('en-US')} ${stopped === 1 ? 'person was' : 'people were'} not sent it.`)
      await load()
    } catch (err) {
      setSaid(serverWords(err, 'It could not be stopped. Try again.'))
    } finally {
      setStopping(null)
    }
  }

  return (
    <div className="space-y-10">
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="text-xl font-bold text-ink">Sent</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {sender === 'everything'
            ? 'Recent emails, newest first.'
            : fromServer
              ? 'Recent newsletters, tournament advertisements and your letters to chosen people, newest first.'
              : 'Recent newsletters and tournament advertisements, newest first.'}
        </p>
        <p ref={saidLine} tabIndex={-1} role="status" className="mt-3 text-sm text-ink outline-none empty:hidden">{said}</p>
        {!mayCall ? (
          <p className="mt-4 text-sm text-ink">
            <Link to="/account/security" className="inline-flex min-h-11 items-center font-medium underline outline-none focus-visible:ring-3 focus-visible:ring-focus">Set up two-factor sign-in</Link> to see what was sent.
          </p>
        ) : failed ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink">The list could not be loaded.</p>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => void load()}>Try again</Button>
          </div>
        ) : rows === null ? (
          <p role="status" className="mt-4 text-sm text-muted-foreground">Loading...</p>
        ) : rows.length === 0 ? (
          <p className="mt-4 text-sm text-ink">Nothing has been sent yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {rows.map((row) => {
              const state = STATE[row.status] ?? UNKNOWN_STATE
              const Icon = state.icon
              const waiting = row.kind === 'schedule' && row.status === 'scheduled'
              return (
                <li key={`${row.kind}-${row.id}`} className="rounded-xl border bg-card p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-ink">{row.subject}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{whenWords(row.createdAt)}</p>
                      <p className="mt-0.5 text-sm text-ink">{countWords(row)}</p>
                      {waiting && row.sendAt && (
                        <p className="mt-1 flex items-start gap-1.5 text-sm font-semibold text-ink" data-slot="scheduled-for">
                          <Clock className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />
                          <span>{scheduledForWords(row.sendAt) ?? 'Scheduled'}</span>
                        </p>
                      )}
                      {row.status === 'held' && row.heldReason && <p className="mt-1 text-sm text-ink" data-slot="held-reason">{row.heldReason}</p>}
                    </div>
                    <span className={cn('inline-flex flex-none items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium', state.className)}>
                      <Icon className="size-3.5" aria-hidden="true" /> {state.words}
                    </span>
                  </div>
                  {waiting && row.sendAt && (
                    <div className="mt-3">
                      <ScheduleActions
                        scheduleId={row.id}
                        subject={row.subject}
                        sendAt={row.sendAt}
                        onChanged={() => {
                          setSaid(`The time of "${row.subject}" was changed.`)
                          void load()
                        }}
                        onStopped={(words) => {
                          setSaid(`"${row.subject}": ${words}`)
                          // The row and its buttons go once the list is read again, so the focus goes to the words
                          // that say what happened.
                          setStopsSaid((n) => n + 1)
                          void load()
                        }}
                      />
                    </div>
                  )}
                  {row.status === 'sending' && row.stops && (
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-3 min-h-11"
                      disabled={stopping !== null}
                      onClick={() => void stop(row)}
                    >
                      {stopping === row.id ? 'Stopping...' : 'Stop sending'}
                      <span className="sr-only">: {row.subject}</span>
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {FEATURES.mailTools && mayCall && <NotDeliveredPanel />}
    </div>
  )
}
