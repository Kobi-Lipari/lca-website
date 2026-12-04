// src/areas/admin/mail/RequestsList.tsx
//
// The Email page's Requests tab, drawn while mailAsk and mailRequestsTab are both on (PR D of the one Email page,
// ws16-mail-page-plan-v2.md, option A). Each open club request to announce an event, oldest first, as
// GET /api/admin/mail/announce-requests lists it: the event, its days, the club, who asked and on which day, the
// subject, and where it stands. Two actions on each:
// - "Start the advertisement" starts LCA's tournament advertisement from the request, as POST .../issue/start with
//   from { requestId, version } already does, and opens it to be checked, changed, tested and sent. Nothing goes
//   out until an LCA sender presses Send there: that is the approval.
// - "Decline" asks for one of the four fixed reasons, then closes the request. The asker is told why.
// A request already being written names who started it and opens the advertisement instead.
import { useCallback, useEffect, useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleAlert, Inbox, PencilLine } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { declineAnnounceRequest, getOpenAnnounceRequests, startNewsletterIssue } from '@/lib/api'
import { monthNow } from '@/areas/admin/newsletter/useIssue'
import { DECLINE_REASONS, longDay, type DeclineReason } from '@domain/mail/announceRequests'
import type { ListedAnnounceRequest } from '@domain/contracts'
import { WRITE_NEWSLETTER_PATH } from './mailTabs'

const ADVERTISEMENT_PATH = `${WRITE_NEWSLETTER_PATH}?kind=tournament`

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

function Request({ request, onDone }: { request: ListedAnnounceRequest; onDone: (said: string) => void }) {
  const navigate = useNavigate()
  const legendId = useId()
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState<DeclineReason | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const name = request.eventName ?? 'An event that is no longer listed'

  async function start() {
    setBusy(true)
    setError('')
    try {
      const answer = await startNewsletterIssue({ from: { requestId: request.id, version: request.version }, monthLabel: monthNow() }, 'tournament')
      if ('refused' in answer) {
        setError(answer.refused.error || 'It could not be started. Try again.')
        return
      }
      navigate(ADVERTISEMENT_PATH)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'It could not be started. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function decline() {
    if (!reason) return
    setBusy(true)
    setError('')
    try {
      await declineAnnounceRequest(request.id, reason)
      onDone(`Declined the request for ${name}. The asker is told why.`)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'It could not be declined. Try again.')
    } finally {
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

      {!declining ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {request.status === 'being_written' ? (
            <Button type="button" className="min-h-11" onClick={() => navigate(ADVERTISEMENT_PATH)}>
              Open the advertisement<span className="sr-only">: {name}</span>
            </Button>
          ) : (
            <Button type="button" className="min-h-11" disabled={busy || request.startFault !== null} onClick={() => void start()}>
              {busy ? 'Starting...' : 'Start the advertisement'}<span className="sr-only">: {name}</span>
            </Button>
          )}
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setDeclining(true)}>
            Decline<span className="sr-only">: {name}</span>
          </Button>
        </div>
      ) : (
        <fieldset className="mt-3 rounded-lg border p-3" aria-describedby={legendId}>
          <legend id={legendId} className="px-1 text-[15px] font-semibold text-ink">Why is it declined?</legend>
          <div className="mt-1 space-y-1">
            {DECLINE_REASONS.map((words) => (
              <label key={words} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink">
                <input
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

  const load = useCallback(async () => {
    try {
      const answer = await getOpenAnnounceRequests()
      setRequests(answer.requests)
      setFailed(false)
      onCount?.(answer.requests.length)
    } catch {
      setFailed(true)
    }
  }, [onCount])

  useEffect(() => {
    let cancelled = false
    getOpenAnnounceRequests()
      .then((answer) => {
        if (cancelled) return
        setRequests(answer.requests)
        onCount?.(answer.requests.length)
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [onCount])

  return (
    <div>
      <p role="status" className="mt-3 text-[15px] text-ink empty:hidden">{said}</p>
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
            <Request key={`${request.id}-${request.version}`} request={request} onDone={(words) => { setSaid(words); void load() }} />
          ))}
        </ul>
      )}
    </div>
  )
}
