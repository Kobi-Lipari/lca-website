// src/hooks/useLivePoll.ts
//
// Polls one event's /live answer every 20 seconds while the page is visible
// (D7) and not at all while it is hidden. A poll sends the last ETag, so a
// quiet round costs a 304. A failed poll keeps the last answer and its time.
import { useCallback, useEffect, useRef, useState } from 'react'
import { getLive, type LiveResponse } from '@/areas/live/api'
import { ApiError } from '@/lib/http'
import { loadPrintCopy, savePrintCopy } from '@/areas/workspace/printCopy'

export const LIVE_POLL_MS = 20_000

export interface LivePoll {
  data: LiveResponse | null
  /** When the last answer (or 304) arrived, in ms; null before the first. */
  checkedAt: number | null
  loading: boolean
  /** 'missing' for a 404, 'failed' for any other failure before the first answer. */
  error: 'missing' | 'failed' | null
  refresh: () => void
  /** With `keepCopy`: when the answer shown is the copy kept on this device, the time it was taken. */
  copyAt: string | null
}

interface Snapshot {
  id: string
  data: LiveResponse | null
  checkedAt: number | null
  error: LivePoll['error']
}

export function useLivePoll(tournamentId: string | undefined, intervalMs = LIVE_POLL_MS, keepCopy?: { userId: string }): LivePoll {
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [copy, setCopy] = useState<{ id: string; at: string; data: LiveResponse } | null>(null)
  const keepUser = keepCopy?.userId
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
        if (keepUser) void savePrintCopy('live', keepUser, tournamentId, result.data)
      } else {
        setSnap((prev) => (prev && prev.id === tournamentId ? { ...prev, checkedAt: Date.now(), error: null } : prev))
      }
    } catch (err) {
      if (controller.signal.aborted) return
      const missing = err instanceof ApiError && err.status === 404
      if (missing) gone.current = true
      // With no answer yet, the copy kept on this device stands in for it.
      if (!missing && keepUser) {
        const held = await loadPrintCopy<LiveResponse>('live', keepUser, tournamentId)
        if (controller.signal.aborted) return
        if (held) setCopy({ id: tournamentId, at: held.savedAt, data: held.data })
      }
      setSnap((prev) => {
        const same = prev && prev.id === tournamentId ? prev : null
        if (missing) return { id: tournamentId, data: null, checkedAt: null, error: 'missing' }
        return same ?? { id: tournamentId, data: null, checkedAt: null, error: 'failed' }
      })
    }
  }, [tournamentId, keepUser])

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
  const held = copy && copy.id === tournamentId && !mine?.data ? copy : null
  return {
    data: mine?.data ?? held?.data ?? null,
    checkedAt: mine?.checkedAt ?? null,
    loading: mine === null && !held,
    error: held ? null : (mine?.error ?? null),
    refresh,
    copyAt: held?.at ?? null,
  }
}
