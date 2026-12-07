// src/areas/admin/mail/SentTab.tsx
//
// The Email page's Sent tab (ws16-mail-page-plan-v2.md, option A): every send, newest first, with Stop on a newsletter
// or an advertisement that is sending, then the Not delivered list while mailTools is on. One who sends everything
// sees every send, from GET /api/admin/campaigns; the Media manager seat's holder sees the newsletter's and the
// advertisements' alone, from GET /api/admin/mail/newsletter, as the server lets them (decision 109). Each send's
// state is said in words with its own mark, never by colour alone.
import { useCallback, useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, XCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { NotDeliveredPanel } from '@/areas/admin/components/NotDeliveredPanel'
import { getCampaigns, getNewsletter, stopNewsletter } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { formatDate, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { sentRows, type ListSend, type MailSender, type SentRow } from './mailTabs'

const STATE: Record<SentRow['status'], { words: string; icon: typeof Clock; className: string }> = {
  sending: { words: 'Sending', icon: Clock, className: 'bg-info-100 text-info-800' },
  completed: { words: 'Sent', icon: CheckCircle2, className: 'bg-ok-100 text-ok' },
  failed: { words: 'Failed', icon: XCircle, className: 'bg-bad-100 text-bad-700' },
  // A letter to chosen people given a time (migration 0090): waiting, or held by the worker.
  scheduled: { words: 'Scheduled', icon: Clock, className: 'bg-info-100 text-info-800' },
  held: { words: 'Not sent', icon: XCircle, className: 'bg-bad-100 text-bad-700' },
}

/** The day with its weekday and year, and the time, in Louisiana, as the site writes a stored time. */
function whenWords(createdAt: string): string {
  return `${formatDate(createdAt, { stored: 'utc', year: true })} at ${formatTime(createdAt, { stored: 'utc' })}`
}

/** The counts of one send, in words. */
function countWords(row: SentRow): string {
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

/** The sends the person may see: every send for one who sends everything, the newsletter's and advertisements' for the Media manager seat. */
async function readRows(sender: MailSender): Promise<SentRow[]> {
  const [newsletter, tournament, campaigns] = await Promise.all([
    getNewsletter('newsletter').then((answer) => answer.summary.recent as ListSend[]),
    FEATURES.mailTournaments
      ? getNewsletter('tournament').then((answer) => answer.summary.recent as ListSend[]).catch(() => [] as ListSend[])
      : Promise.resolve([] as ListSend[]),
    sender === 'everything' ? getCampaigns() : Promise.resolve(null),
  ])
  return sentRows(sender, { newsletter, tournament }, campaigns)
}

export function SentTab({ sender, mayCall }: { sender: MailSender; mayCall: boolean }) {
  const headingId = useId()
  const [rows, setRows] = useState<SentRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [stopping, setStopping] = useState<string | null>(null)
  const [said, setSaid] = useState('')

  const load = useCallback(async () => {
    try {
      setRows(await readRows(sender))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [sender])

  useEffect(() => {
    if (!mayCall) return
    let cancelled = false
    readRows(sender)
      .then((read) => { if (!cancelled) setRows(read) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [mayCall, sender])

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
      const now = await readRows(sender)
      setRows(now)
      if (!now.some((r) => r.id === row.id && r.status === 'sending' && r.stops === row.stops)) {
        setSaid(`"${row.subject}" is no longer sending. Nothing was stopped.`)
        return
      }
      const { stopped } = await stopNewsletter(row.stops)
      setSaid(`Stopped. ${stopped.toLocaleString('en-US')} ${stopped === 1 ? 'person was' : 'people were'} not sent it.`)
      await load()
    } catch (err) {
      setSaid(err instanceof Error && err.message ? err.message : 'It could not be stopped. Try again.')
    } finally {
      setStopping(null)
    }
  }

  return (
    <div className="space-y-10">
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="text-xl font-bold text-ink">Sent</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {sender === 'everything' ? 'Recent emails, newest first.' : 'Recent newsletters and tournament advertisements, newest first.'}
        </p>
        <p role="status" className="mt-3 text-sm text-ink empty:hidden">{said}</p>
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
              const state = STATE[row.status]
              const Icon = state.icon
              return (
                <li key={row.id} className="rounded-xl border bg-card p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-ink">{row.subject}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{whenWords(row.createdAt)}</p>
                      <p className="mt-0.5 text-sm text-ink">{countWords(row)}</p>
                    </div>
                    <span className={cn('inline-flex flex-none items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium', state.className)}>
                      <Icon className="size-3.5" aria-hidden="true" /> {state.words}
                    </span>
                  </div>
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
