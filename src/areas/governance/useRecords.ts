// src/areas/governance/useRecords.ts: every stored record in one read, for the Records pages.
import { useCallback, useEffect, useState } from 'react'
import { getGovernanceDocuments, type ApiGovernanceDocument } from '@/lib/api'

export function useRecords(): { docs: ApiGovernanceDocument[] | null; failed: boolean; again: () => void } {
  const [docs, setDocs] = useState<ApiGovernanceDocument[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    getGovernanceDocuments().then((found) => { if (live) setDocs(found) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [attempt])
  const again = useCallback(() => { setFailed(false); setAttempt((n) => n + 1) }, [])
  return { docs, failed, again }
}
