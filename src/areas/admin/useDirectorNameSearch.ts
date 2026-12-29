// src/areas/admin/useDirectorNameSearch.ts
//
// The Directors window's search for a person who may not read the member list, a regional representative among them:
// by name alone, from the event's own directors endpoint. Asked a quarter of a second after the last key, as the
// member search is (./useMemberSearch.ts), and an answer to older words is dropped.
import { useEffect, useState } from 'react'

import { MEMBER_SEARCH_WAIT_MS } from '@/areas/admin/useMemberSearch'
import { adminFindDirectorByName } from '@/lib/api'
import { ApiError } from '@/lib/http'

export interface NameSearch {
  matches: Array<{ id: string; full_name: string; uscf_id?: string }>
  /** The search the matches answer; '' before any. */
  searched: string
  /** The server's words when the search could not be made, or null. */
  problem: string | null
}

const NONE: NameSearch = { matches: [], searched: '', problem: null }

/** `typed` of fewer than two letters asks nothing, so a caller that needs no name search passes ''. */
export function useDirectorNameSearch(tournamentId: string, typed: string, exclude: readonly string[]): NameSearch {
  const query = typed.trim().toLowerCase()
  const [found, setFound] = useState<NameSearch>(NONE)
  const asks = query.length >= 2

  useEffect(() => {
    if (!asks) return
    let current = true
    const timer = setTimeout(() => {
      adminFindDirectorByName(tournamentId, query)
        .then((members) => { if (current) setFound({ matches: members, searched: query, problem: null }) })
        .catch((err: unknown) => {
          const words = err instanceof ApiError && err.status !== 500 ? err.message : 'The search could not be answered. Try again.'
          if (current) setFound({ matches: [], searched: query, problem: words })
        })
    }, MEMBER_SEARCH_WAIT_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [asks, query, tournamentId])

  if (!asks || found.searched !== query) return NONE
  return { ...found, matches: found.matches.filter((m) => !exclude.includes(m.id)) }
}
