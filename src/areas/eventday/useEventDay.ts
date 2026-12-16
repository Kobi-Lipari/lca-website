// src/areas/eventday/useEventDay.ts
//
// Asks GET /api/me/event-mode on the cadence the answer sets (`pollSeconds`:
// 20 on an event day, 300 otherwise), with If-None-Match so an unchanged
// answer costs a 304, and again the moment the tab returns to view or the
// connection comes back. Offline-safe: a failed ask never blanks the card; it
// keeps the last answer it had, in this tab's session storage too (read and
// written inside try/catch; the card works without it), and says when that
// answer is from. Session storage, not local, so a shared computer holds
// nothing once the tab is closed.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { EventModeResponse } from '@domain/contracts/eventMode'
import { getEventMode } from './eventDayApi'

const KEPT_KEY = 'lca.eventDay.kept'

interface Kept {
  readonly at: number
  readonly data: EventModeResponse
}

export type EventDayState =
  | { kind: 'loading' }
  /** Nothing to show: no event involves this person right now. */
  | { kind: 'none' }
  | { kind: 'ready'; data: EventModeResponse; /** When the answer on screen was read; later than "now" never. */ asOf: number; /** True while the last ask failed and the answer is the earlier one. */ stale: boolean }
  | { kind: 'failed' }

function readKept(): Kept | null {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(KEPT_KEY) ?? 'null') as Kept | null
    return parsed && typeof parsed.at === 'number' && parsed.data && Array.isArray(parsed.data.items) ? parsed : null
  } catch {
    return null
  }
}

function keep(kept: Kept | null): void {
  try {
    if (kept) window.sessionStorage.setItem(KEPT_KEY, JSON.stringify(kept))
    else window.sessionStorage.removeItem(KEPT_KEY)
  } catch {
    // Storage refused: the card simply has no earlier answer to fall back on.
  }
}

export function useEventDay(enabled: boolean): { state: EventDayState; refresh: () => void } {
  const [state, setState] = useState<EventDayState>({ kind: 'loading' })
  const etag = useRef<string | null>(null)
  const last = useRef<Kept | null>(null)
  const pollMs = useRef(300_000)
  const timer = useRef<number | null>(null)
  const ask = useRef<() => void>(() => {})

  const schedule = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => ask.current(), pollMs.current)
  }, [])

  const run = useCallback(async () => {
    try {
      const answer = await getEventMode(etag.current)
      if (answer.kind === 'none') {
        etag.current = null
        last.current = null
        keep(null)
        setState({ kind: 'none' })
      } else if (answer.kind === 'items') {
        etag.current = answer.etag
        pollMs.current = answer.data.pollSeconds * 1000
        last.current = { at: Date.now(), data: answer.data }
        keep(last.current)
        setState({ kind: 'ready', data: answer.data, asOf: last.current.at, stale: false })
      } else if (last.current) {
        // 304: nothing changed, and the answer is as fresh as this ask.
        last.current = { at: Date.now(), data: last.current.data }
        keep(last.current)
        setState({ kind: 'ready', data: last.current.data, asOf: last.current.at, stale: false })
      }
    } catch {
      const earlier = last.current ?? readKept()
      if (earlier) {
        last.current = earlier
        setState({ kind: 'ready', data: earlier.data, asOf: earlier.at, stale: true })
      } else {
        setState({ kind: 'failed' })
      }
    }
    schedule()
  }, [schedule])

  useEffect(() => {
    ask.current = () => void run()
  }, [run])

  useEffect(() => {
    if (!enabled) return
    const now = () => ask.current()
    const onVisible = () => { if (document.visibilityState === 'visible') now() }
    // Started on the next tick, so the effect itself sets no state.
    const first = window.setTimeout(now, 0)
    window.addEventListener('online', now)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(first)
      if (timer.current !== null) window.clearTimeout(timer.current)
      window.removeEventListener('online', now)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled])

  const refresh = useCallback(() => ask.current(), [])
  return { state, refresh }
}
