// src/areas/admin/mail/RequestsList.tsx
//
// The Email page's Requests tab, drawn while mailAsk and mailRequestsTab are both on (PR D of the one Email page,
// ws16-mail-page-plan-v2.md, option A). Each open club request to announce an event, oldest first, as
// GET /api/admin/mail/announce-requests lists it: the event, its days, the club, who asked and on which day, the
// subject, and where it stands. Two actions on each:
// - "Start the advertisement" starts LCA's tournament advertisement from the request, as POST .../issue/start with
//   from { requestId, version } already does, and opens it to be checked, changed, tested and sent. Nothing goes
//   out until an LCA sender presses Send there: that is the approval.
//   If another advertisement is open with words in it, the tab asks first, since a start sets that one aside.
// - "Decline" asks for one of the four fixed reasons, then closes the request. No email is sent: the club sees the
//   reason where it asked.
// A request already being written names who started it and opens the advertisement instead. The tab's count is the
// requests still waiting for a sender, as Your tools on My LCA counts them.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleAlert, Inbox, PencilLine } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { declineAnnounceRequest, getNewsletterIssue, getOpenAnnounceRequests, startNewsletterIssue } from '@/lib/api'
import { ApiError } from '@/lib/http'
import { holdsWords, monthNow } from '@/areas/admin/newsletter/useIssue'
import { DECLINE_REASONS, longDay, type DeclineReason } from '@domain/mail/announceRequests'
import type { ListedAnnounceRequest } from '@domain/contracts'
import { WRITE_NEWSLETTER_PATH, waitingCount } from './mailTabs'

const ADVERTISEMENT_PATH = `${WRITE_NEWSLETTER_PATH}?kind=tournament`

/** The server's words for a refusal a person can act on, else the tab's own sentence. */
function refusalWords(err: unknown, fallback: string): string {
  if (err instanceof ApiError && [400, 409, 413].includes(err.status) && err.message) return err.message
  return fallback
}

/** Whether the request moved on since the tab read it, so the list is read again. */
const moved = (err: unknown) => err instanceof ApiError && err.status === 409

/** The event's days in words, each with its weekday: one day, or the first and the last. */
function eventDays(request: ListedAnnounceRequest): string {
  if (!request.startDate) return ''
  const first = longDay(`${request.startDate} 12:00:00`)
  if (!request.endDate || request.endDate === request.startDate) return first
  return `${first} to ${longDay(`${request.endDate} 12:00:00`)}`
}

/** Where a request stands, in words. */
function standing(request: ListedAnnounceRequest): string {
  if (request.status === 'being_written') return request.startedBy ? `Being written by ${request.startedBy}.` : 'Being written.'
  return 'Waiting for an LCA sender.'
}

function Request({ request, onDone, onStale }: { request: ListedAnnounceRequest; onDone: (said: string) => void; onStale: () => void }) {
  const navigate = useNavigate()
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState<DeclineReason | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Set while another advertisement with words in it is open: who saved it last, or '' when no one is named.
  const [replacing, setReplacing] = useState<string | null>(null)
  const name = request.eventName ?? 'An event that is no longer listed'
  const declineButton = useRef<HTMLButtonElement>(null)
  const startButton = useRef<HTMLButtonElement>(null)
  const firstReason = useRef<HTMLInputElement>(null)
  const question = useRef<HTMLParagraphElement>(null)
  const wasDeclining = useRef(false)

  // Focus follows what opens and closes: the first reason when Decline opens them, Decline again on Keep it.
  useEffect(() => {
    if (declining) firstReason.current?.focus()
    else if (wasDeclining.current) declineButton.current?.focus()
    wasDeclining.current = declining
  }, [declining])

  // The question gets focus when it opens; Start gets it back when the open one is kept.
  const backToStart = useRef(false)
  useEffect(() => {
    if (replacing !== null) question.current?.focus()
    else if (backToStart.current) startButton.current?.focus()
    backToStart.current = false
  }, [replacing])

  async function begin() {
    const answer = await startNewsletterIssue({ from: { requestId: request.id, version: request.version }, monthLabel: monthNow() }, 'tournament')
    if ('refused' in answer) {
      setError(answer.refused.error || 'It could not be started. Try again.')
      onStale()
      return false
    }
    navigate(ADVERTISEMENT_PATH)
    return true
  }

  async function start(anyway: boolean) {
    setBusy(true)
    setError('')
    setReplacing(null)
    try {
      if (!anyway) {
        // A start sets aside an open advertisement that has words in it, so the tab asks first, as the advertisement's own page does.
        const open = await getNewsletterIssue('tournament')
        if (open.issue && holdsWords(open.issue, 'tournament', open.announcement?.event ?? null)) {
          setReplacing(open.lastSavedBy ?? '')
          setBusy(false)
          return
        }
      }
      if (!(await begin())) setBusy(false)
    } catch (err) {
      setError(refusalWords(err, 'It could not be started. Try again.'))
      if (moved(err)) onStale()
      setBusy(false)
    }
  }

  function keepOpenOne() {
    backToStart.current = true
    setReplacing(null)
  }

  async function decline() {
    if (!reason) return
    setBusy(true)
    setError('')
    try {
      await declineAnnounceRequest(request.id, reason)
      // Busy stays on: the card goes once the list is read again, so it cannot be declined twice.
      onDone(`Declined the request for ${name}. No email is sent. The club sees the reason where it asked.`)
    } catch (err) {
      setError(refusalWords(err, 'It could not be declined. Try again.'))
      if (moved(err)) onStale()
      setBusy(false)
    }
  }

  return (
    <li className="rounded-xl border bg-card p-4 shadow-sm">
      <h3 className="break-words text-lg font-bold text-ink">{name}</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {[eventDays(request), request.clubName].filter(Boolean).join('. ')}
      </p>
      <p className="mt-2 text-[15px] text-ink">
        Asked on {longDay(request.askedAt)}{request.askedBy ? ` by ${request.askedBy}` : ''}.
      </p>
      <p className="mt-1 break-words text-[15px] text-ink">Subject: {request.subject}</p>
      <p className="mt-1 flex items-center gap-1.5 text-[15px] text-ink">
        {request.status === 'being_written' ? <PencilLine className="size-4 flex-none" aria-hidden="true" /> : <Inbox className="size-4 flex-none" aria-hidden="true" />}
        {standing(request)}
      </p>
      {request.startFault && (
        <p className="mt-2 flex items-start gap-1.5 text-[15px] text-ink">
          <CircleAlert className="mt-0.5 size-4 flex-none text-destructive" aria-hidden="true" />
          <span><span className="font-semibold">Cannot be started now.</span> {request.startFault}</span>
        </p>
      )}
      <p role="status" className="mt-2 text-[15px] text-ink empty:hidden">{error}</p>

      {replacing !== null ? (
        <div className="mt-3 rounded-lg border p-3">
          <p ref={question} tabIndex={-1} className="text-[15px] text-ink outline-none">
            Another advertisement is open{replacing ? `, last saved by ${replacing}` : ''}. Starting this one sets it aside. Start this one anyway?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" className="min-h-11" disabled={busy} onClick={() => void start(true)}>
              {busy ? 'Starting...' : 'Start this one'}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={keepOpenOne}>
              Keep the open one
            </Button>
          </div>
        </div>
      ) : !declining ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {request.status === 'being_written' ? (
            <Button type="button" className="min-h-11" onClick={() => navigate(ADVERTISEMENT_PATH)}>
              Open the advertisement<span className="sr-only">: {name}</span>
            </Button>
          ) : (
            <Button ref={startButton} type="button" className="min-h-11" disabled={busy || request.startFault !== null} onClick={() => void start(false)}>
              {busy ? 'Starting...' : 'Start the advertisement'}<span className="sr-only">: {name}</span>
            </Button>
          )}
          <Button ref={declineButton} type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setDeclining(true)}>
            Decline<span className="sr-only">: {name}</span>
          </Button>
        </div>
      ) : (
        <fieldset className="mt-3 rounded-lg border p-3">
          <legend className="px-1 text-[15px] font-semibold text-ink">Why is it declined?</legend>
          <div className="mt-1 space-y-1">
            {DECLINE_REASONS.map((words, at) => (
              <label key={words} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink">
                <input
                  ref={at === 0 ? firstReason : undefined}
                  type="radio"
                  name={`reason-${request.id}`}
                  value={words}
                  checked={reason === words}
                  onChange={() => setReason(words)}
                  className="size-5 flex-none"
                />
                {words}
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" className="min-h-11" disabled={busy || reason === null} onClick={() => void decline()}>
              {busy ? 'Declining...' : 'Decline the request'}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => { setDeclining(false); setReason(null) }}>
              Keep it
            </Button>
          </div>
        </fieldset>
      )}
    </li>
  )
}

/** The open requests, oldest first, or what stands in their place while they load, fail or are none. */
export function RequestsList({ onCount }: { onCount?: (count: number) => void }) {
  const [requests, setRequests] = useState<ListedAnnounceRequest[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [said, setSaid] = useState('')
  const saidLine = useRef<HTMLParagraphElement>(null)
  // The count goes up through a ref, so a caller's new function never reads the list again.
  const countTo = useRef(onCount)
  useEffect(() => { countTo.current = onCount }, [onCount])

  const load = useCallback(async () => {
    try {
      const answer = await getOpenAnnounceRequests()
      setRequests(answer.requests)
      setFailed(false)
      countTo.current?.(waitingCount(answer.requests))
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    getOpenAnnounceRequests()
      .then((answer) => {
        if (cancelled) return
        setRequests(answer.requests)
        countTo.current?.(waitingCount(answer.requests))
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [])

  function declined(words: string) {
    setSaid(words)
    // The card goes, so focus moves to the line that says what was done.
    saidLine.current?.focus()
    void load()
  }

  return (
    <div>
      <p ref={saidLine} tabIndex={-1} role="status" className="mt-3 text-[15px] text-ink outline-none empty:hidden">{said}</p>
      {failed ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-[15px] text-ink">The requests could not be loaded.</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void load()}>Try again</Button>
        </div>
      ) : requests === null ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">Loading...</p>
      ) : requests.length === 0 ? (
        <div className="mt-4 flex items-start gap-3 rounded-xl border bg-card p-5">
          <Inbox className="mt-0.5 size-5 flex-none text-muted-foreground" aria-hidden="true" />
          <p className="text-[15px] text-ink">No club request is waiting.</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {requests.map((request) => (
            <Request key={`${request.id}-${request.version}`} request={request} onDone={declined} onStale={() => void load()} />
          ))}
        </ul>
      )}
    </div>
  )
}
