// src/areas/admin/components/NameCheckPanel.tsx
//
// Admin → Members → "Names to check", drawn only with nameParts on, for an
// LCA admin who is not view-only. It lists the members whose first and last
// name the site could only guess from a one-line name, each with the name as
// stored, why it needs a check, and the guess in two boxes to confirm or
// fix. A count line says how many are left, and how many names are not
// split yet, with "Split them", which splits those a request at a time with
// a progress line in a live region and a Stop. Help, behind its own button,
// says what happens.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { CircleHelp, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { adminGetNameChecks, adminSplitNames, adminUpdateMemberName, type ApiMember } from '@/lib/api'
import { ApiError } from '@/lib/http'
import { cn } from '@/lib/utils'
import type { NameCheckMember, NameChecksResponse } from '@domain/contracts'
import {
  doubtLine,
  notSplitWords,
  savedWords,
  splitDoneWords,
  splitProgressWords,
  splitStoppedWords,
  toCheckWords,
  type SplitCounts,
} from '@domain/members/nameCheck'

const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

interface NameCheckPanelProps {
  /** Closes the panel; the focus goes back to the button that opened it. */
  onClose: () => void
  /** Called with the member a confirm or fix saved, so the members list can show the name at once. */
  onSaved?: (member: ApiMember) => void
  /** Called after a run of Split them that changed names, so the members list can be read again. */
  onSplit?: () => void
}

type Draft = { first: string; last: string }

const reasonOf = (err: unknown, fallback: string) => (err instanceof ApiError && err.message ? err.message.replace(/\.?$/, '.') : fallback)

export function NameCheckPanel({ onClose, onSaved, onSplit }: NameCheckPanelProps) {
  const ids = useId()
  const [data, setData] = useState<NameChecksResponse | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [rowError, setRowError] = useState<{ id: string; words: string } | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [splitting, setSplitting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const stopAsked = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const statusLine = useRef<HTMLParagraphElement>(null)
  const stopButton = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)

  /** Shows a read of the list, keeping what was typed in a box that is still there. */
  const take = useCallback((answer: NameChecksResponse) => {
    setData(answer)
    setLoadError(null)
    setDrafts((before) => {
      const next: Record<string, Draft> = {}
      for (const m of answer.members) next[m.id] = before[m.id] ?? { first: m.firstName, last: m.lastName }
      return next
    })
  }, [])
  const failed = useCallback((err: unknown) => setLoadError(reasonOf(err, 'The names to check could not be loaded. Try again.')), [])
  const load = useCallback(() => adminGetNameChecks().then(take, failed), [take, failed])

  // The focus goes to the panel's heading as it opens, and the list is read. A run of Split them still going when the
  // panel goes away sends no further request, and an answer that comes after is not shown.
  useEffect(() => {
    heading.current?.focus()
    let gone = false
    adminGetNameChecks().then(
      (answer) => { if (!gone) take(answer) },
      (err: unknown) => { if (!gone) failed(err) },
    )
    return () => {
      gone = true
      stopAsked.current = true
    }
  }, [take, failed])

  useEffect(() => {
    if (splitting) stopButton.current?.focus()
  }, [splitting])

  /** After a row leaves the list: the focus goes to the next row's first box, else to the line that says what happened. */
  function focusAfter(index: number) {
    requestAnimationFrame(() => {
      const boxes = list.current?.querySelectorAll<HTMLInputElement>('input[data-first]')
      const next = boxes?.[Math.min(index, (boxes?.length ?? 1) - 1)]
      if (next) next.focus()
      else statusLine.current?.focus()
    })
  }

  async function save(member: NameCheckMember, index: number) {
    const draft = drafts[member.id] ?? { first: member.firstName, last: member.lastName }
    const first = draft.first.trim()
    const last = draft.last.trim()
    if (!first && !last) {
      setRowError({ id: member.id, words: 'Enter a first or last name.' })
      return
    }
    setRowError(null)
    setSavingId(member.id)
    try {
      const updated = await adminUpdateMemberName(member.id, { firstName: first, lastName: last })
      onSaved?.(updated)
      setStatus(savedWords(updated.full_name))
      const left = (data?.members ?? []).filter((m) => m.id !== member.id)
      setData((before) => (before ? { ...before, toCheck: Math.max(0, before.toCheck - 1), members: left } : before))
      // The list shows the first names to check: once it is empty and more are left, the next ones are read.
      if (left.length === 0 && (data?.toCheck ?? 0) > 1) await load()
      focusAfter(index)
    } catch (err) {
      setRowError({ id: member.id, words: reasonOf(err, 'The name could not be saved. Try again.') })
    } finally {
      setSavingId(null)
    }
  }

  function stop() {
    stopAsked.current = true
    setStopping(true)
    setStatus('Stopping after this request.')
    requestAnimationFrame(() => statusLine.current?.focus())
  }

  async function split() {
    const runId = crypto.randomUUID()
    let counts: SplitCounts = { sure: 0, toCheck: 0 }
    let after: string | undefined
    stopAsked.current = false
    setStopping(false)
    setSplitting(true)
    setStatus(splitProgressWords(counts))
    try {
      for (;;) {
        if (stopAsked.current) {
          setStatus(splitStoppedWords(counts))
          return
        }
        const answer = await adminSplitNames(after === undefined ? { runId } : { runId, after })
        counts = { sure: counts.sure + answer.sure, toCheck: counts.toCheck + answer.toCheck }
        if (answer.next === null) break
        after = answer.next
        if (!stopAsked.current) setStatus(splitProgressWords(counts))
      }
      setStatus(splitDoneWords(counts))
    } catch (err) {
      setStatus(`${reasonOf(err, 'The names could not be split.')} ${splitStoppedWords(counts)}`)
    } finally {
      setSplitting(false)
      setStopping(false)
      if (counts.sure + counts.toCheck > 0) onSplit?.()
      await load()
      requestAnimationFrame(() => statusLine.current?.focus())
    }
  }

  const members = data?.members ?? []
  const notSplit = data ? notSplitWords(data.notSplit) : null

  return (
    <section aria-labelledby={`${ids}-title`} className="mb-6 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`${ids}-title`} ref={heading} tabIndex={-1} className="text-lg font-semibold text-ink">
          Names to check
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
          <Button type="button" variant="outline" className="min-h-11" onClick={onClose} disabled={splitting}>
            <X className="mr-1.5 size-4" aria-hidden="true" /> Close
          </Button>
        </div>
      </div>

      {helpOpen && (
        <div id={`${ids}-help`} className="mt-3 space-y-2 rounded-lg border bg-muted/40 p-3 text-sm text-ink">
          <p>
            Many names came in as one line, such as from a payment. The site splits each into a first name and a last
            name. When it cannot be sure, the name comes to this list with its best guess.
          </p>
          <p>
            Check each guess. Change the first or last name if it is wrong, then choose Confirm. Middle names go with
            the first name. Words like &ldquo;de&rdquo; or &ldquo;van&rdquo; and endings like &ldquo;Jr.&rdquo; go with
            the last name.
          </p>
          <p>
            A confirmed name is shown and sorted the way you set it. Members can also change their own name on My
            Profile.
          </p>
          <p>
            Split them reads every name that is not split yet. A name split for sure is kept as it is split. The rest
            come to this list. If a run stops, choose Split them again: what is done is skipped.
          </p>
        </div>
      )}

      {loadError && (
        <p role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {loadError}
        </p>
      )}

      {!data && !loadError && <p className="mt-3 text-sm text-muted-foreground" role="status">Loading…</p>}

      {data && (
        <div className="mt-3 space-y-1 text-sm text-ink">
          <p>{toCheckWords(data.toCheck)}{data.toCheck > members.length && members.length > 0 ? ` Showing the first ${members.length}.` : ''}</p>
          {notSplit && <p>{notSplit}</p>}
        </div>
      )}

      {data && (data.notSplit > 0 || splitting) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" className={cn('min-h-11', goldButtonClass)} onClick={() => void split()} disabled={splitting}>
            Split them
          </Button>
          {splitting && (
            <Button ref={stopButton} type="button" variant="outline" className="min-h-11" onClick={stop} disabled={stopping}>
              Stop
            </Button>
          )}
        </div>
      )}

      <p ref={statusLine} tabIndex={-1} role="status" className={cn('text-sm text-ink outline-none', status && 'mt-3')}>
        {status}
      </p>

      {members.length > 0 && (
        <ul ref={list} className="mt-4 divide-y rounded-lg border">
          {members.map((m, index) => {
            const draft = drafts[m.id] ?? { first: m.firstName, last: m.lastName }
            const changed = draft.first.trim() !== m.firstName || draft.last.trim() !== m.lastName
            const why = doubtLine(m.doubts)
            const error = rowError?.id === m.id ? rowError.words : null
            const busy = savingId === m.id
            return (
              <li key={m.id} className="p-3">
                <fieldset aria-describedby={error ? `${ids}-${m.id}-error` : undefined}>
                  <legend className="font-medium text-ink">{m.fullName}</legend>
                  <p className="text-xs text-muted-foreground">
                    {m.email}
                    {m.walkIn ? ' · Walk-in player' : ''}
                  </p>
                  {why && <p className="text-xs text-muted-foreground">{why}</p>}
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <div className="space-y-1">
                      <Label htmlFor={`${ids}-${m.id}-first`} className="text-xs">First name</Label>
                      <Input
                        id={`${ids}-${m.id}-first`}
                        data-first=""
                        className="min-h-11"
                        value={draft.first}
                        autoComplete="off"
                        disabled={busy || splitting}
                        aria-invalid={error ? true : undefined}
                        onChange={(e) => setDrafts((d) => ({ ...d, [m.id]: { ...draft, first: e.target.value } }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`${ids}-${m.id}-last`} className="text-xs">Last name</Label>
                      <Input
                        id={`${ids}-${m.id}-last`}
                        className="min-h-11"
                        value={draft.last}
                        autoComplete="off"
                        disabled={busy || splitting}
                        aria-invalid={error ? true : undefined}
                        onChange={(e) => setDrafts((d) => ({ ...d, [m.id]: { ...draft, last: e.target.value } }))}
                      />
                    </div>
                    <Button
                      type="button"
                      className={cn('min-h-11', goldButtonClass)}
                      disabled={busy || splitting}
                      aria-label={`${changed ? 'Save' : 'Confirm'} the name of ${m.fullName}`}
                      onClick={() => void save(m, index)}
                    >
                      {changed ? 'Save' : 'Confirm'}
                    </Button>
                  </div>
                  {error && (
                    <p id={`${ids}-${m.id}-error`} role="alert" className="mt-2 text-sm text-destructive">
                      {error}
                    </p>
                  )}
                </fieldset>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
