// src/areas/governance/useRecords.ts: every stored record in one read, for the Records pages.
import { useCallback, useEffect, useState } from 'react'
import { getGovernanceDocuments, type ApiGovernanceDocument } from '@/lib/api'

// The last records read, kept while the visit lasts. A page opened again (Back from a record) is drawn whole at
// once, so the browser can return to the place in it; the records are read again behind it.
let kept: ApiGovernanceDocument[] | null = null

/** The words searched for, by history entry, so Back from a record finds them again; a fresh visit starts empty. */
export const searched = new Map<string, string>()

/** Drops what was kept, so the next page reads from nothing. For tests. */
export function forgetRecords(): void {
  kept = null
  searched.clear()
}

export function useRecords(): { docs: ApiGovernanceDocument[] | null; failed: boolean; again: () => void } {
  const [docs, setDocs] = useState<ApiGovernanceDocument[] | null>(kept)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    getGovernanceDocuments().then((found) => { kept = found; if (live) setDocs(found) }, () => { if (live && !kept) setFailed(true) })
    return () => { live = false }
  }, [attempt])
  const again = useCallback(() => { setFailed(false); setAttempt((n) => n + 1) }, [])
  return { docs, failed, again }
}
