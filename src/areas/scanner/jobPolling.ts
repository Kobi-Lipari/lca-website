// src/areas/scanner/jobPolling.ts
//
// Where a reading job is, asked about every 3 seconds while the page is
// visible and never while it is hidden (WS15 part 2, as 2.4 asks of pages
// that poll). There is no live feed of the read: each answer is the job's
// stage, its notes and its games, and nothing streams in. The asking stops
// once the job has ended (ready to check, unreadable or failed), when the
// person's session has expired, and when the job cannot be found. A failed
// ask (the connection lost) is said, and the next one tries again.

import { useEffect, useState } from 'react'
import { ApiError } from '@/lib/http'
import { getScanJob, type ApiScanJobState } from './api'

/** How often the page asks, in milliseconds. */
export const POLL_MS = 3000

/** Why the page cannot say where the reading is: the connection lost, the session expired, or the job not found. */
export type JobProblem = 'connection' | 'session' | 'notFound'

export interface JobPoll {
  /** The last answer, or null before the first. */
  state: ApiScanJobState | null
  problem: JobProblem | null
}

/** True once a job has ended, so there is nothing more to ask. */
export function jobEnded(stage: ApiScanJobState['stage'] | undefined): boolean {
  return stage === 'ready' || stage === 'unreadable' || stage === 'failed'
}

/** The job's state, asked every POLL_MS while the document is visible. `read` is the call, replaceable in tests. */
export function useJobPolling(jobId: string, read: (jobId: string) => Promise<ApiScanJobState> = getScanJob): JobPoll {
  const [poll, setPoll] = useState<JobPoll>({ state: null, problem: null })

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null
    let over = false
    let asking = false

    const stop = () => {
      if (timer !== null) clearInterval(timer)
      timer = null
    }
    const end = () => {
      over = true
      stop()
    }
    const ask = async () => {
      if (asking || over) return
      asking = true
      try {
        const state = await read(jobId)
        if (over) return
        setPoll({ state, problem: null })
        if (jobEnded(state.stage)) end()
      } catch (err) {
        if (over) return
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          setPoll((p) => ({ ...p, problem: err.status === 401 ? 'session' : 'notFound' }))
          end()
        } else {
          setPoll((p) => ({ ...p, problem: 'connection' }))
        }
      } finally {
        asking = false
      }
    }
    const start = () => {
      if (over || timer !== null || document.visibilityState === 'hidden') return
      timer = setInterval(() => {
        void ask()
      }, POLL_MS)
    }
    const onVisibility = () => (document.visibilityState === 'hidden' ? stop() : start())

    document.addEventListener('visibilitychange', onVisibility)
    start()
    return () => {
      over = true
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [jobId, read])

  return poll
}
