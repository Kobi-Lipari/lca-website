// src/areas/admin/useAdminQueue.ts
//
// Loads the merged queue and the automations' health together, for the admin home, its sidebar's count and the
// queue page. One load when the page opens and one more on reload(); an error says so in words and leaves what was
// read before.
import { useCallback, useEffect, useState } from 'react'
import { adminGetAutomations, adminGetQueue } from '@/areas/admin/api'
import type { AutomationsResponse, QueueResponse } from '@domain/contracts'

export interface AdminQueueState {
  queue: QueueResponse | null
  automations: AutomationsResponse | null
  error: string | null
  reload: () => Promise<void>
}

export function useAdminQueue(enabled: boolean): AdminQueueState {
  const [queue, setQueue] = useState<QueueResponse | null>(null)
  const [automations, setAutomations] = useState<AutomationsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const [q, a] = await Promise.all([adminGetQueue(), adminGetAutomations()])
      setQueue(q)
      setAutomations(a)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The queue could not be loaded. Try again in a moment.')
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    let live = true
    Promise.all([adminGetQueue(), adminGetAutomations()])
      .then(([q, a]) => {
        if (!live) return
        setQueue(q)
        setAutomations(a)
        setError(null)
      })
      .catch((err) => {
        if (live) setError(err instanceof Error ? err.message : 'The queue could not be loaded. Try again in a moment.')
      })
    return () => {
      live = false
    }
  }, [enabled])

  return { queue, automations, error, reload }
}
