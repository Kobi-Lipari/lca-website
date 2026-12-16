// src/areas/admin/components/NotDeliveredPanel.tsx
//
// Group email → Not delivered (decision 107), drawn only while mailTools is on: every address mail no longer goes to
// since the cutover to Amazon SES, whole, with why and when, for the LCA admins, the president and the media manager,
// whom the server alone lets read it. A bounce or an LCA admin's stop can be cleared, after a confirm step, so mail
// goes to the address again; a spam report stays. Beside Clear, the bounce rate Amazon watches, from what the site
// records, and one plain line that clearing a dead address raises it.
import { useEffect, useId, useRef, useState } from 'react'
import { Ban, MailX, RotateCcw, ShieldAlert, TriangleAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { adminClearNotDelivered, adminGetNotDelivered } from '@/areas/admin/api'
import { cn } from '@/lib/utils'
import { AMAZON_PAUSE_PERCENT, AMAZON_REVIEW_PERCENT, storedTimeWords } from '@domain/mail/notDelivered'
import type { NotDeliveredAddress, NotDeliveredResponse } from '@domain/contracts'

/** Why an address is on the list, in words, with its icon, so the reason never rests on colour. */
const REASONS: Record<NotDeliveredAddress['reason'], { words: string; icon: typeof MailX; className: string }> = {
  bounce: { words: 'Bounced', icon: MailX, className: 'bg-bad-100 text-bad-800' },
  admin: { words: 'Stopped by an LCA admin', icon: Ban, className: 'bg-muted text-muted-foreground' },
  complaint: { words: 'Marked as spam', icon: ShieldAlert, className: 'bg-info-100 text-info-800' },
}

/** Amazon's word for a permanent bounce, in plain words. */
function bounceWords(detail: string | null): string {
  if (detail === 'NoEmail') return 'The address does not exist.'
  if (detail === 'Suppressed' || detail === 'OnAccountSuppressionList') return 'Amazon already knew this address bounces.'
  return 'The receiving mail server refused it.'
}

const TALL = 'min-h-11'

/** Where the focus goes after a clear: the status line, not a row. */
const STATUS = 'status-line'

export function NotDeliveredPanel() {
  const headingId = useId()
  const [answer, setAnswer] = useState<NotDeliveredResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const questionRef = useRef<HTMLParagraphElement>(null)
  const statusRef = useRef<HTMLParagraphElement>(null)
  // Each row's Clear button, so the focus goes back to it when the question closes; and where the focus goes next.
  const clearRefs = useRef(new Map<string, HTMLButtonElement>())
  const focusNext = useRef<string | null>(null)

  async function load() {
    try {
      setAnswer(await adminGetNotDelivered())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The list could not be loaded. Try again in a moment.')
    }
  }

  useEffect(() => {
    adminGetNotDelivered()
      .then(setAnswer)
      .catch((err) => setError(err instanceof Error ? err.message : 'The list could not be loaded. Try again in a moment.'))
  }, [])

  useEffect(() => {
    if (asking) questionRef.current?.focus()
  }, [asking])

  // After each drawing: move the focus where a closed question or a clear left it to go, once.
  useEffect(() => {
    const next = focusNext.current
    if (next === null) return
    focusNext.current = null
    if (next === STATUS) statusRef.current?.focus()
    else clearRefs.current.get(next)?.focus()
  })

  function keep(key: string) {
    focusNext.current = key
    setAsking(null)
  }

  async function clear(address: string) {
    setClearing(true)
    setError(null)
    try {
      await adminClearNotDelivered(address)
      setDone(`${address} was cleared. Mail goes to it again.`)
      focusNext.current = STATUS
      setAsking(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The address could not be cleared. Try again in a moment.')
      focusNext.current = asking
      setAsking(null)
    } finally {
      setClearing(false)
    }
  }

  const since = answer ? storedTimeWords(answer.since) : null
  const rate = answer?.bounceRate
  const high = rate?.percent != null && rate.percent >= AMAZON_REVIEW_PERCENT

  return (
    <section aria-labelledby={headingId} className="mt-10 rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <MailX className="size-5 text-ink" aria-hidden="true" />
        <h2 id={headingId} className="text-xl font-bold text-ink">Not delivered</h2>
      </div>
      <p className="max-w-3xl text-sm text-muted-foreground">
        Addresses that bounced or that an LCA admin stopped{since ? `, since ${since}` : ''}: no mail goes to them. A
        bounce means the mailbox does not exist or will not take mail. A spam report means the person marked a message as
        spam: the list it came from stops, and so do lists other than the LCA newsletter and LCA tournament email. It
        stays, and the person can turn those lists back on from their email choices.
      </p>

      {rate && (
        <div className={cn('mt-4 rounded-lg border px-4 py-3 text-sm text-ink', high ? 'border-bad-800 bg-bad-100' : 'bg-muted/30')}>
          <p className="font-semibold">
            {high && <TriangleAlert className="mr-1.5 inline size-4 align-[-3px] text-bad-800" aria-hidden="true" />}
            Bounce rate Amazon watches: {rate.percent === null ? 'none yet' : `${rate.percent.toLocaleString('en-US')}%`}
            {high && <span> (above {AMAZON_REVIEW_PERCENT}%)</span>}
          </p>
          <p className="mt-1">
            {rate.bounces.toLocaleString('en-US')} {rate.bounces === 1 ? 'bounce' : 'bounces'} in {rate.sent.toLocaleString('en-US')} {rate.sent === 1 ? 'message' : 'messages'} sent to lists and groups{since ? ` since ${since}` : ''}.
            Amazon reviews sending above {AMAZON_REVIEW_PERCENT}% and may pause it above {AMAZON_PAUSE_PERCENT}%.
          </p>
          <p className="mt-1">Clearing an address that is still dead sends mail to it again, and each bounce raises this rate.</p>
        </div>
      )}

      <p ref={statusRef} tabIndex={-1} role="status" className={cn('text-sm text-ink outline-none', done && 'mt-4')}>{done ?? ''}</p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {answer === null && !error ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">Loading...</p>
      ) : answer && answer.addresses.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed px-6 py-8 text-center text-sm text-muted-foreground">
          Every address is getting mail. Nothing has bounced or been marked as spam{since ? ` since ${since}` : ''}.
        </p>
      ) : answer ? (
        <>
          <ul className="mt-4 divide-y rounded-xl border">
            {answer.addresses.map((row) => {
              const reason = REASONS[row.reason]
              const Icon = reason.icon
              const key = `${row.reason}:${row.address}`
              const when = storedTimeWords(row.at)
              return (
                <li key={key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="break-all font-medium text-ink">{row.address}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium', reason.className)}>
                        <Icon className="size-3" aria-hidden="true" /> {reason.words}
                      </span>
                      {when && <span>{when}</span>}
                    </p>
                    {row.reason === 'bounce' && <p className="mt-1 text-xs text-muted-foreground">{bounceWords(row.detail)}</p>}
                  </div>
                  {row.clearable && asking !== key && (
                    <Button
                      type="button" variant="outline" aria-label={`Clear ${row.address}`} className={cn(TALL, 'shrink-0')}
                      ref={(el) => { if (el) clearRefs.current.set(key, el); else clearRefs.current.delete(key) }}
                      onClick={() => { setDone(null); setAsking(key) }}
                    >
                      <RotateCcw className="mr-1.5 size-4" aria-hidden="true" /> Clear
                    </Button>
                  )}
                  {asking === key && (
                    <div className="rounded-lg border bg-muted/30 p-3 sm:max-w-sm">
                      <p ref={questionRef} tabIndex={-1} className="text-sm text-ink outline-none">
                        Clear {row.address}? Mail will go to it again. If it is still dead, the next message bounces and the bounce rate
                        {rate?.percent != null ? `, ${rate.percent.toLocaleString('en-US')}% now,` : ''} rises.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button type="button" className={TALL} aria-disabled={clearing} onClick={() => { if (!clearing) void clear(row.address) }}>
                          {clearing ? 'Clearing...' : 'Yes, clear it'}
                        </Button>
                        <Button type="button" variant="outline" className={TALL} aria-disabled={clearing} onClick={() => { if (!clearing) keep(key) }}>
                          Keep it
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {answer.more && <p className="mt-2 text-xs text-muted-foreground">The newest {answer.addresses.length.toLocaleString('en-US')} are shown.</p>}
        </>
      ) : null}
    </section>
  )
}
