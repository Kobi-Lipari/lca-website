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
import { ApiError } from '@/lib/http'

/** How long after the last key the server is asked. */
export const MEMBER_SEARCH_WAIT_MS = 250

/**
 * The most addresses one lookup by email may name: the page's own copy of MEMBERS_EMAILS_MAX in
 * domain/contracts/members.ts, which the site may not import at run time, since it brings the schema library into the
 * bundle. test/unit/member-search-hook.test.tsx holds the two equal.
 */
export const MEMBER_EMAILS_MAX = 90

/** The longest search the server takes: the page's own copy of MEMBERS_SEARCH_MAX, held equal to it by the same test. */
export const MEMBER_SEARCH_MAX = 100

/** How many matches each page reads (the most the server gives), and the most pages one search reads. */
const PAGE = 200
const PAGES_MAX = 10

/** What one search found: up to `limit` members, or that more than PAGES_MAX pages would be needed. */
interface Found { matches: ApiAdminMember[]; tooMany: boolean }

/**
 * Up to `limit` of the server's matches for `q`, by name, leaving out the ids in `leaveOut`, each member once. Stops
 * as soon as `isCurrent` says newer words were typed.
 */
async function findLeavingOut(q: string, leaveOut: ReadonlySet<string>, limit: number, isCurrent: () => boolean): Promise<Found> {
  const kept: ApiAdminMember[] = []
  const seen = new Set<string>()
  let offset: number | null = 0
  let page = 0
  for (; page < PAGES_MAX && offset !== null && kept.length < limit && isCurrent(); page++) {
    const answer = await adminFindMembers({ q, match: 'name-email', limit: PAGE, offset })
    for (const m of answer.members) {
      if (leaveOut.has(m.id) || seen.has(m.id)) continue
      seen.add(m.id)
      kept.push(m)
    }
    offset = answer.nextOffset
  }
  // Every page read and none left once the chosen ones are left out, with more still to read: too many to say "none".
  return { matches: kept.slice(0, limit), tooMany: kept.length === 0 && offset !== null && page >= PAGES_MAX }
}

export interface MemberSearch {
  /** Up to `limit` members, by name, for `searched`. */
  matches: ApiAdminMember[]
  /** The search the matches answer, trimmed and in lower case; '' before any. */
  searched: string
  /** The last search could not be answered. */
  failed: boolean
  /** The server refused the search: the reader's role may not read the member list. */
  refused: boolean
  /** So many members match, all of them already chosen, that more letters are needed. */
  tooMany: boolean
}

const NONE: MemberSearch = { matches: [], searched: '', failed: false, refused: false, tooMany: false }

/** The words a picker says when its search found nobody to offer, or could not search; null when it has matches. */
export function memberSearchWords(search: MemberSearch): string | null {
  if (search.refused) return 'Your role cannot search the members.'
  if (search.failed) return 'The search could not be answered. Try again.'
  if (search.tooMany) return 'Type more of the name or email.'
  return null
}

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
      findLeavingOut(query, new Set(exclude ? exclude.split(',') : []), limit, () => current)
        .then(({ matches, tooMany }) => { if (current) setFound({ ...NONE, matches, tooMany, searched: query, key }) })
        .catch((err: unknown) => {
          if (current) setFound({ ...NONE, searched: query, failed: true, refused: err instanceof ApiError && err.status === 403, key })
        })
    }, MEMBER_SEARCH_WAIT_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [asks, query, exclude, limit, key])

  // Nothing typed, too little typed, or an answer to other words: nothing to offer yet.
  if (!asks || found.key !== key) return NONE
  return { matches: found.matches, searched: found.searched, failed: found.failed, refused: found.refused, tooMany: found.tooMany }
}
