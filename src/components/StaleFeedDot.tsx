// src/components/StaleFeedDot.tsx
//
// The yellow dot a home page feed shows at its top right while it serves its
// saved posts (the feedStaleNote switch). The dot is a real button: hovering
// it, focusing it or tapping it opens a short note that says which day the
// posts are from, with "Let the webmaster know". That action posts to
// /api/feed-stale-report, which tells the LCA admins at most once a day for
// the whole site and sends nothing about the visitor, and the note then
// thanks the visitor. Escape, or moving away, closes the note.

import { useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import type { FeedName } from '@domain/contracts'
import { staleNoteWords } from '@domain/feeds/savedDay'
import { useSiteAllows } from '@/lib/siteSettings'

type Sending = 'idle' | 'sending' | 'told' | 'failed'

/**
 * With `label` the button carries those words beside the dot, so what it reports is read, not guessed; without it the
 * dot stands alone, named for a screen reader only (the home page's header).
 */
export function StaleFeedDot({ feed, cachedAt, label }: { feed: FeedName; cachedAt: string; label?: string }) {
  // Admin's Site settings can take the note away while feedStaleNote is on (the server refuses the report then too).
  const noteOn = useSiteAllows('feedStaleNote')
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState<Sending>('idle')
  const noteId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  /**
   * When hover or focus last opened the note. A tap on a phone fires both just
   * before its click, so a click that soon after leaves the note open rather
   * than closing what the same tap opened.
   */
  const openedAt = useRef(0)

  function openBy() {
    if (!open) openedAt.current = Date.now()
    setOpen(true)
  }

  function onClick() {
    if (open && Date.now() - openedAt.current < 500) return
    setOpen((was) => !was)
  }

  function onBlur(event: FocusEvent) {
    // The focus left the dot and its note for somewhere else on the page.
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
    if (event.relatedTarget) setOpen(false)
  }

  async function tell() {
    setSending('sending')
    try {
      const res = await fetch('/api/feed-stale-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feed }),
      })
      setSending(res.ok ? 'told' : 'failed')
    } catch {
      setSending('failed')
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) {
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
  }

  if (!noteOn) return null
  return (
    <div
      className="relative flex"
      data-slot="stale-feed-dot"
      onMouseEnter={openBy}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={noteId}
        aria-label={label ? undefined : 'This feed is not updating'}
        onClick={onClick}
        onFocus={openBy}
        className={label ? 'flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-ink-muted' : '-my-3 -mr-3 flex size-11 items-center justify-center rounded-full'}
      >
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full border border-foreground/40 bg-lca-gold" />
        {label}
      </button>
      <div
        id={noteId}
        hidden={!open}
        className="absolute right-0 top-full z-20 mt-1 w-64 rounded-lg border border-border bg-popover p-3 text-left text-[13px] leading-snug text-popover-foreground shadow-md"
      >
        <p role="status">
          {sending === 'told' ? 'Thanks, the webmaster has been told.' : staleNoteWords(cachedAt)}
        </p>
        {sending === 'failed' && <p className="mt-2">That did not go through. Please try again later.</p>}
        {sending !== 'told' && (
          <button
            type="button"
            onClick={tell}
            disabled={sending === 'sending'}
            className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
          >
            Let the webmaster know
          </button>
        )}
      </div>
    </div>
  )
}
