// src/areas/governance/useLastUpdated.ts
//
// The newest stamp among the records a tab shows, read once the tab opens.
import { useEffect, useState } from 'react'
import { getBoardMembers, getGovernanceDocuments, type ApiGovernanceDocument } from '@/lib/api'
import { lastUpdatedWords, latestStamp } from '@/areas/governance/lastUpdated'

export type StampSource = ReadonlyArray<ApiGovernanceDocument['category']> | 'board'

/** The words for the "Last updated" line: null while the records load, then the stamp (itself null when nothing is recorded). */
/** With no source (the switch is off) nothing is read and the state stays not ready. */
export function useLastStamp(source: StampSource | null): { ready: boolean; stamp: string | null } {
  const [state, setState] = useState<{ ready: boolean; stamp: string | null }>({ ready: false, stamp: null })
  const key = source === null ? '' : source === 'board' ? 'board' : source.join(',')
  useEffect(() => {
    if (source === null) return
    let live = true
    const done = (stamps: Array<string | null | undefined>) => {
      if (live) setState({ ready: true, stamp: latestStamp(stamps) })
    }
    const read = source === 'board'
      ? getBoardMembers().then((members) => members.map((m) => m.created_at))
      : Promise.all(source.map((category) => getGovernanceDocuments(category))).then((lists) => lists.flat().map((d) => d.created_at))
    read.then(done, () => done([]))
    return () => { live = false }
    // The key stands for the source's contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state
}

/** The "Last updated" words for a tab's layout: undefined with newAbout off, null while loading, then the line. */
export function updatedLine(on: boolean, state: { ready: boolean; stamp: string | null }): string | null | undefined {
  if (!on) return undefined
  return state.ready ? lastUpdatedWords(state.stamp) : null
}

/**
 * The "Last updated" words for a page that is not one of the About tabs (newAbout off): the line only once the records
 * have loaded and one of them has a date, so a page with no date says nothing and holds no room for it.
 */
export function datedLine(state: { ready: boolean; stamp: string | null }): string | undefined {
  return state.ready && state.stamp ? lastUpdatedWords(state.stamp) : undefined
}

/** The amendments, newest first, until they have loaded; null while loading. */
export function useAmendments(): ApiGovernanceDocument[] | null {
  const [docs, setDocs] = useState<ApiGovernanceDocument[] | null>(null)
  useEffect(() => {
    let live = true
    getGovernanceDocuments('amendments').then((d) => { if (live) setDocs(d) }, () => { if (live) setDocs([]) })
    return () => { live = false }
  }, [])
  return docs
}

