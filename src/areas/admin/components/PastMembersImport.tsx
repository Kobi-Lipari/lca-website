// src/areas/admin/components/PastMembersImport.tsx
//
// Admin → Members → "Add past members" (decision 103), drawn only with
// memberImport on, for an LCA admin who is not view-only. A text box and a
// .csv or .txt file read in the browser; the pieces go to the server 25 at a
// time, one request after the other, with a progress line in a live region,
// and a Stop. The page shows counts only and clears the box when a run ends
// well. Help, behind its own button, says what happens.
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { CircleHelp, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { importPastMembers } from '@/lib/api'
import { ApiError } from '@/lib/http'
import { cn } from '@/lib/utils'
import {
  NO_COUNTS,
  addCounts,
  countWords,
  doneWords,
  piecesOf,
  progressWords,
  requestsOf,
  stoppedWords,
  tooManyWords,
} from '@/areas/admin/pastMembersImport'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'

const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

interface PastMembersImportProps {
  /** Closes the panel; the focus goes back to the button that opened it. */
  onClose: () => void
  /** Called after a run that added accounts, so the members list can be read again. */
  onAdded?: () => void
  /** Told when a run starts and ends, so the button that opens the panel cannot close it meanwhile. */
  onRunningChange?: (running: boolean) => void
}

export function PastMembersImport({ onClose, onAdded, onRunningChange }: PastMembersImportProps) {
  const ids = useId()
  const [text, setText] = useState('')
  const [running, setRunning] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  /** Set from Stop until the run ends: the request in flight is let finish, and none follows it. */
  const [stopping, setStopping] = useState(false)
  const stopAsked = useRef(false)
  const stopButton = useRef<HTMLButtonElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const statusLine = useRef<HTMLParagraphElement>(null)

  // The focus goes to the panel's heading as it opens. A run still going when the panel goes away, as when Admin's
  // section changes, sends no further request.
  useEffect(() => {
    heading.current?.focus()
    return () => {
      stopAsked.current = true
    }
  }, [])

  useEffect(() => {
    onRunningChange?.(running)
  }, [running, onRunningChange])

  // A run starts from Add as accounts, which is turned off while it runs: the focus goes to Stop, the one control left.
  useEffect(() => {
    if (running) stopButton.current?.focus()
  }, [running])

  function stop() {
    stopAsked.current = true
    setStopping(true)
    setStatus('Stopping after this request.')
    // Stop is turned off now, so the focus goes to the line that says so, and stays in the panel.
    requestAnimationFrame(() => statusLine.current?.focus())
  }

  const pieces = piecesOf(text)

  function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setRefusal(null)
    const reader = new FileReader()
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : ''
      setText((before) => {
        const next = before.trim() ? `${before.trimEnd()}\n${content}` : content
        setStatus(`Read the file. ${countWords(piecesOf(next).length)} entries in the box.`)
        return next
      })
      if (fileInput.current) fileInput.current.value = ''
    }
    reader.onerror = () => setRefusal('The file could not be read. Choose a .csv or .txt file.')
    reader.readAsText(file)
  }

  async function run() {
    setRefusal(null)
    setStatus(null)
    const tooMany = tooManyWords(pieces.length)
    if (tooMany) {
      setRefusal(tooMany)
      return
    }
    const runId = crypto.randomUUID()
    const total = pieces.length
    let checked = 0
    let counts = NO_COUNTS
    stopAsked.current = false
    setStopping(false)
    setRunning(true)
    setStatus(progressWords(0, total))
    try {
      for (const request of requestsOf(pieces)) {
        if (stopAsked.current) {
          setStatus(stoppedWords(checked, total, counts))
          return
        }
        const answer = await importPastMembers({ runId, addresses: request })
        counts = addCounts(counts, answer)
        if (answer.failed > 0) {
          // The server stops a request at its first failure and does not say where, so only the requests answered in
          // full count as checked. Adding the same list again skips whatever this one did.
          setStatus(stoppedWords(checked, total, counts))
          return
        }
        checked += request.length
        if (!stopAsked.current) setStatus(progressWords(checked, total))
      }
      setStatus(doneWords(counts))
      setText('')
    } catch (err) {
      // The server's own refusal in its words (a second factor to set up again, say), which never hold an address;
      // anything else in plain words.
      const reason = err instanceof ApiError && err.message ? err.message : 'The list could not be sent.'
      setStatus(`${reason.replace(/\.?$/, '.')} ${stoppedWords(checked, total, counts)}`)
    } finally {
      setRunning(false)
      setStopping(false)
      if (counts.added > 0) onAdded?.()
      // Stop goes away with the run, and Add as accounts is off once the box is cleared: the focus is kept on the
      // panel, on the line that says how the run ended.
      requestAnimationFrame(() => {
        const active = document.activeElement
        if (!active || active === document.body || (active as HTMLButtonElement).disabled) statusLine.current?.focus()
      })
    }
  }

  return (
    <section aria-labelledby={`${ids}-title`} className="mb-6 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`${ids}-title`} ref={heading} tabIndex={-1} className="text-lg font-semibold text-ink">
          Add past members
        </h3>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            aria-expanded={helpOpen}
            aria-controls={`${ids}-help`}
            onClick={() => setHelpOpen((open) => !open)}
          >
            <CircleHelp className="mr-1.5 size-4" aria-hidden="true" /> Help
          </Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={onClose} disabled={running}>
            <X className="mr-1.5 size-4" aria-hidden="true" /> Close
          </Button>
        </div>
      </div>

      {helpOpen && (
        <div id={`${ids}-help`} className="mt-3 space-y-2 rounded-lg border bg-muted/40 p-3 text-sm text-ink">
          <p>
            To add past members, paste their email addresses in the box below, or choose a .csv or .txt file of them.
            Then choose Add as accounts. The line under the button counts the addresses as they are checked.
          </p>
          <p>
            Each address that has no account gets one, marked as a past member. It is not sent an email. The person sets
            a password with Forgot password when they first sign in, and is then asked for their name.
          </p>
          <p>An address that already has an account is left alone. So is an address on the do-not-send list.</p>
          <p>
            People added here get the newsletter only when &ldquo;Also send to past members&rdquo; is ticked for a send.
          </p>
          <p>
            Until the person signs in, the account&rsquo;s name reads &ldquo;{PAST_MEMBER_NAME}&rdquo; in the members
            list, the search and a full export. &ldquo;No name yet&rdquo; above the list shows these accounts.
          </p>
          <p>Do not add a name or membership to these accounts. Wait until the person signs in.</p>
          <p>
            &ldquo;Has a sign-in but no account&rdquo; counts addresses that can sign in but whose account could not be
            finished. Add the same list again later to try them again.
          </p>
          <p>
            Take anyone who asked to be removed off the list first. A deleted account is made again if its address is
            added.
          </p>
          <p>
            Use a file with only the addresses. Every other word counts as not an address and toward the 2,000.
          </p>
          <p>
            The list is not stored. Only the counts are kept, in the activity log. At most 2,000 addresses at a time. If
            a run stops, add the same list again: what is done is skipped.
          </p>
        </div>
      )}

      <div className="mt-4 space-y-2">
        <Label htmlFor={`${ids}-list`}>Addresses, one on each line or separated by commas</Label>
        <textarea
          id={`${ids}-list`}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setRefusal(null)
          }}
          disabled={running}
          rows={6}
          spellCheck={false}
          autoComplete="off"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
      </div>

      <div className="mt-3 space-y-1">
        <Label htmlFor={`${ids}-file`}>Or choose a file (.csv or .txt)</Label>
        <input
          id={`${ids}-file`}
          ref={fileInput}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          onChange={readFile}
          disabled={running}
          className="block min-h-11 text-sm"
        />
      </div>

      {refusal && (
        <p role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {refusal}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button id={`${ids}-add`} type="button" className={cn('min-h-11', goldButtonClass)} onClick={run} disabled={running || pieces.length === 0}>
          Add as accounts
        </Button>
        {running && (
          <Button ref={stopButton} type="button" variant="outline" className="min-h-11" onClick={stop} disabled={stopping}>
            Stop
          </Button>
        )}
      </div>

      <p ref={statusLine} tabIndex={-1} role="status" className="mt-3 text-sm text-ink outline-none">
        {status}
      </p>
    </section>
  )
}
