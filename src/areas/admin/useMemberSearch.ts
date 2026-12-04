// src/areas/admin/useMemberSearch.ts
//
// A picker's search for members, asked of the server (the paging plan's second part) rather than worked out from the
// whole list in the browser. Board seats, the Directors window and the Email page each offer up to six members whose
// name or email holds what was typed, leaving out the ones already chosen.
//
// The server is asked a quarter of a second after the last key, and an answer that comes back after a newer search
// is dropped. The members to leave out are left out here, since a send list can name hundreds: pages of the server's
// matches are read, in its order by name, until enough are left or none remain. `searched` is the search the
// matches answer, so a page says "No members match" only for the words that were searched, never while a search is on
// its way.
import { useEffect, useState } from 'react'
import { adminFindMembers, type ApiAdminMember } from '@/lib/api'

/** How long after the last key the server is asked. */
export const MEMBER_SEARCH_WAIT_MS = 250

/** How many matches each page reads, and the most pages one search reads. */
const PAGE = 50
const PAGES_MAX = 20

/** Up to `limit` of the server's matches for `q`, by name, leaving out the ids in `leaveOut`. */
async function findLeavingOut(q: string, leaveOut: ReadonlySet<string>, limit: number): Promise<ApiAdminMember[]> {
  const kept: ApiAdminMember[] = []
  let offset: number | null = 0
  for (let page = 0; page < PAGES_MAX && offset !== null && kept.length < limit; page++) {
    const answer = await adminFindMembers({ q, match: 'name-email', limit: PAGE, offset })
    kept.push(...answer.members.filter((m) => !leaveOut.has(m.id)))
    offset = answer.nextOffset
  }
  return kept.slice(0, limit)
}

export interface MemberSearch {
  /** Up to `limit` members, by name, for `searched`. */
  matches: ApiAdminMember[]
  /** The search the matches answer, trimmed and in lower case; '' before any. */
  searched: string
  /** The last search could not be answered. */
  failed: boolean
}

const NONE: MemberSearch = { matches: [], searched: '', failed: false }

export function useMemberSearch(typed: string, options: { minLength?: number; exclude?: readonly string[]; limit?: number } = {}): MemberSearch {
  const { minLength = 1, limit = 6 } = options
  const query = typed.trim().toLowerCase()
  const exclude = [...(options.exclude ?? [])].sort().join(',')
  const [found, setFound] = useState<MemberSearch & { key: string }>({ ...NONE, key: '' })
  const key = `${query}\n${exclude}\n${limit}`
  const asks = query.length >= minLength

  useEffect(() => {
    if (!asks) return
    let current = true
    const timer = setTimeout(() => {
      findLeavingOut(query, new Set(exclude ? exclude.split(',') : []), limit)
        .then((matches) => { if (current) setFound({ matches, searched: query, failed: false, key }) })
        .catch(() => { if (current) setFound({ matches: [], searched: query, failed: true, key }) })
    }, MEMBER_SEARCH_WAIT_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [asks, query, exclude, limit, key])

  // Nothing typed, too little typed, or an answer to other words: nothing to offer yet.
  if (!asks || found.key !== key) return NONE
  return { matches: found.matches, searched: found.searched, failed: found.failed }
}
