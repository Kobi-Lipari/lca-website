// src/hooks/useLivePoll.ts
//
// Polls one event's /live answer every 20 seconds while the page is visible
// (D7) and not at all while it is hidden. A poll sends the last ETag, so a
// quiet round costs a 304. A failed poll keeps the last answer and its time.
import { useCallback, useEffect, useRef, useState } from 'react'
import { getLive, type LiveResponse } from '@/areas/live/api'
import { ApiError } from '@/lib/http'

export const LIVE_POLL_MS = 20_000

export interface LivePoll {
  data: LiveResponse | null
  /** When the last answer (or 304) arrived, in ms; null before the first. */
  checkedAt: number | null
  loading: boolean
  /** 'missing' for a 404, 'failed' for any other failure before the first answer. */
  error: 'missing' | 'failed' | null
  refresh: () => void
}

interface Snapshot {
  id: string
  data: LiveResponse | null
  checkedAt: number | null
  error: LivePoll['error']
}

export function useLivePoll(tournamentId: string | undefined, intervalMs = LIVE_POLL_MS): LivePoll {
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const etag = useRef<{ id: string; tag: string | null } | null>(null)
  const inFlight = useRef<AbortController | null>(null)
  // Set when the event is not there: nothing more is asked of the server until the page is opened again.
  const gone = useRef(false)

  const poll = useCallback(async () => {
    if (!tournamentId || gone.current) return
    inFlight.current?.abort()
    const controller = new AbortController()
    inFlight.current = controller
    if (etag.current?.id !== tournamentId) etag.current = { id: tournamentId, tag: null }
    try {
      const result = await getLive(tournamentId, etag.current.tag, controller.signal)
      if (controller.signal.aborted) return
      if (result.kind === 'changed') {
        etag.current = { id: tournamentId, tag: result.etag }
        setSnap({ id: tournamentId, data: result.data, checkedAt: Date.now(), error: null })
      } else {
        setSnap((prev) => (prev && prev.id === tournamentId ? { ...prev, checkedAt: Date.now(), error: null } : prev))
      }
    } catch (err) {
      if (controller.signal.aborted) return
      const missing = err instanceof ApiError && err.status === 404
      if (missing) gone.current = true
      setSnap((prev) => {
        const same = prev && prev.id === tournamentId ? prev : null
        if (missing) return { id: tournamentId, data: null, checkedAt: null, error: 'missing' }
        return same ?? { id: tournamentId, data: null, checkedAt: null, error: 'failed' }
      })
    }
  }, [tournamentId])

  useEffect(() => {
    gone.current = false
    // A hidden tab asks nothing: the first request waits for the page to be seen.
    if (document.visibilityState === 'visible') void poll()
    let timer: ReturnType<typeof setInterval> | null = null
    const start = () => {
      if (timer) return
      timer = setInterval(() => {
        if (gone.current) { stop(); return }
        void poll()
      }, intervalMs)
    }
    const stop = () => { if (timer) { clearInterval(timer); timer = null } }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') { void poll(); start() } else stop()
    }
    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
      inFlight.current?.abort()
    }
  }, [poll, intervalMs])

  const refresh = useCallback(() => { void poll() }, [poll])
  const mine = snap && snap.id === tournamentId ? snap : null
  return {
    data: mine?.data ?? null,
    checkedAt: mine?.checkedAt ?? null,
    loading: mine === null,
    error: mine?.error ?? null,
    refresh,
  }
}
