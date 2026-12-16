// src/areas/admin/useMembersPage.ts
//
// The Members tab and the Workspace's member lookup, read a page at a time (the paging plan's third part) rather than
// as the whole list. The server answers the rows of the filter or search, by name, with the counts for the heading;
// "Show more" reads the next page.
//
// A search is asked a quarter of a second after the last key, over every member, and an answer that comes back after
// a newer search is dropped. Until it is answered, the rows and the heading stay those of the last answer.
//
// A change made on the tab (a role, a name, a membership, a delete) is put in place here, as before. A row the change
// takes out of the filter or search leaves the list, and the counts move with it, so the next page starts where it
// should; the counts are then read again in the background, so they stay true. A renamed row can move past the rows
// read so far, so the next page starts one earlier after a rename too: a row read twice is shown once, and none is
// skipped.
import { useCallback, useEffect, useRef, useState } from 'react'
import { adminFindMembers, type ApiAdminMember, type ApiAdminMembersPage } from '@/lib/api'
import { needsProfile } from '@domain/members/pastMember'
import { MEMBER_SEARCH_MAX } from '@/areas/admin/useMemberSearch'

/** 'unclaimed' is "No name yet": accounts Admin's "Add past members" made that still carry the placeholder name. */
export type MembershipFilter = 'active' | 'all' | 'unclaimed'

/** How many rows a page holds. */
export const MEMBERS_PAGE = 100

/** How long after the last key a search is asked. */
export const MEMBERS_SEARCH_WAIT_MS = 250

/**
 * Whether a member belongs in the list a filter or search gives, by the rules the server holds: a search matches the
 * name, the email or the US Chess ID, whatever the filter; with none, Active is an active membership, No name yet the
 * placeholder name, and All every member.
 */
export function inMembersList(m: ApiAdminMember, filter: MembershipFilter, query: string): boolean {
  if (query) {
    return m.full_name.toLowerCase().includes(query) || m.email.toLowerCase().includes(query) || (m.uscf_id ?? '').toLowerCase().includes(query)
  }
  if (filter === 'active') return m.membership_status === 'active'
  if (filter === 'unclaimed') return needsProfile(m)
  return true
}

/** What the rows answer: the search, trimmed and in lower case, or with none the filter; and the search as typed. */
interface Asked { filter: MembershipFilter; query: string; words: string }

const sameAsk = (a: Asked, b: Asked) => a.query === b.query && (a.query !== '' || a.filter === b.filter)

/** The page asked of the server for these words. */
const ask = (asked: Asked, offset: number, limit = MEMBERS_PAGE) =>
  adminFindMembers(asked.query ? { q: asked.query, limit, offset } : { filter: asked.filter, limit, offset })

interface Loaded {
  asked: Asked
  rows: ApiAdminMember[]
  total: number
  all: number
  unclaimed: number
  /** How many of the server's matches have been read, so where the next page starts. */
  read: number
  /** The rows "Show more" brought, which the focus can be moved to. */
  more: ReadonlySet<string>
}

export interface MembersPage {
  /** The rows read so far, for `asked`. */
  rows: ApiAdminMember[]
  /** The ids of the rows "Show more" brought, after the first page. */
  more: ReadonlySet<string>
  /** The filter chosen, and the search as typed. */
  filter: MembershipFilter
  setFilter: (filter: MembershipFilter) => void
  search: string
  setSearch: (search: string) => void
  /** The filter and search the rows and counts answer; null before the first answer. */
  asked: Asked | null
  /** The members matching `asked`, every member who is not a guest, and those with no name yet. */
  total: number
  all: number
  unclaimed: number
  /** How many matches are still to read. */
  left: number
  /** The first page could not be read, in words; null otherwise. */
  error: string | null
  /** The next page is on its way. */
  loadingMore: boolean
  /** "Show more" could not read the next page, in words; null otherwise. */
  moreError: string | null
  /** Reads the next page; resolves to the first new row's id (null when none came) and how many are still to read. */
  showMore: () => Promise<{ first: string | null; left: number }>
  /** Puts a change in place: a row taken out of the filter or search leaves the list, and the counts move with it. */
  update: (change: (rows: ApiAdminMember[]) => ApiAdminMember[]) => void
  /** Reads the first page again, as after members were added. */
  reload: () => void
}

const NO_IDS: ReadonlySet<string> = new Set()

export function useMembersPage(): MembersPage {
  const [filter, setFilter] = useState<MembershipFilter>('active')
  const [search, setSearchState] = useState('')
  const [loaded, setLoadedState] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The words "Show more" is reading the next page for, while it is on its way.
  const [loadingFor, setLoadingFor] = useState<Asked | null>(null)
  const [moreError, setMoreError] = useState<string | null>(null)
  const [reloads, setReloads] = useState(0)
  // The latest answer, for the callbacks, and the words last asked, so an answer to older ones is dropped.
  const latest = useRef<Loaded | null>(null)
  const wanted = useRef<Asked>({ filter, query: '', words: '' })
  // The search as typed, trimmed, for the words under an empty list; read when the wait is over.
  const typed = useRef('')
  // Counts each change put in place, so a count read in the background for an older change is dropped.
  const changes = useRef(0)
  const setLoaded = useCallback((next: Loaded | null) => {
    latest.current = next
    setLoadedState(next)
  }, [])
  const setSearch = useCallback((next: string) => {
    typed.current = next.trim()
    setSearchState(next)
  }, [])

  // The server takes a search of at most 100 characters; what is typed past that is set aside.
  const query = search.trim().toLowerCase().slice(0, MEMBER_SEARCH_MAX).trim()
  // With a search, the filter is set aside, so choosing one asks nothing new.
  const askFilter: MembershipFilter = query ? 'all' : filter

  useEffect(() => {
    wanted.current = { filter: askFilter, query, words: '' }
    let current = true
    const timer = setTimeout(() => {
      const asked: Asked = { filter: askFilter, query, words: typed.current }
      ask(asked, 0)
        .then((page) => {
          if (!current) return
          setError(null)
          setMoreError(null)
          setLoaded({ asked, rows: page.members, total: page.total, all: page.all, unclaimed: page.unclaimed, read: page.members.length, more: new Set() })
        })
        .catch((err: unknown) => {
          if (current) setError(err instanceof Error ? err.message : 'Failed to load members')
        })
    }, query ? MEMBERS_SEARCH_WAIT_MS : 0)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [askFilter, query, reloads, setLoaded])

  const showMore = useCallback(async (): Promise<{ first: string | null; left: number }> => {
    const none = () => ({ first: null, left: latest.current ? Math.max(0, latest.current.total - latest.current.read) : 0 })
    const start = latest.current
    if (!start || start.read >= start.total) return none()
    setLoadingFor(start.asked)
    setMoreError(null)
    try {
      let from = start
      let page: ApiAdminMembersPage = await ask(from.asked, from.read)
      let now = latest.current
      // A change put in place while the page was on its way moved where it starts: it is read again from there, once.
      if (now && sameAsk(now.asked, from.asked) && now.read !== from.read) {
        from = now
        page = await ask(from.asked, from.read)
        now = latest.current
      }
      if (!now || !sameAsk(now.asked, from.asked) || !sameAsk(wanted.current, from.asked) || now.read !== from.read) return none()
      // A member added or taken out between two reads can move one row across a page's edge: each is shown once.
      const have = new Set(now.rows.map((m) => m.id))
      const fresh = page.members.filter((m) => !have.has(m.id))
      const next: Loaded = { ...now, rows: [...now.rows, ...fresh], more: new Set([...now.more, ...fresh.map((m) => m.id)]), total: page.total, all: page.all, unclaimed: page.unclaimed, read: now.read + page.members.length }
      setLoaded(next)
      // A page that held only rows shown already gives the last row "Show more" brought.
      return { first: fresh[0]?.id ?? [...now.more][now.more.size - 1] ?? null, left: Math.max(0, next.total - next.read) }
    } catch (err) {
      if (latest.current && sameAsk(latest.current.asked, start.asked)) {
        setMoreError(err instanceof Error ? err.message : 'More members could not be loaded. Try again.')
      }
      return none()
    } finally {
      setLoadingFor(null)
    }
  }, [setLoaded])

  const update = useCallback((change: (rows: ApiAdminMember[]) => ApiAdminMember[]) => {
    const before = latest.current
    if (!before) return
    const rows = change(before.rows)
    const { filter: f, query: q } = before.asked
    const was = new Map(before.rows.map((m) => [m.id, m]))
    const now = new Map(rows.map((m) => [m.id, m]))
    let left = 0
    let gone = 0
    let renamed = 0
    let unclaimed = 0
    for (const [id, m] of was) {
      const after = now.get(id)
      if (!after) gone++
      const stays = !!after && inMembersList(after, f, q)
      if (inMembersList(m, f, q) && !stays) left++
      else if (stays && after.full_name !== m.full_name) renamed++
      unclaimed += (after && needsProfile(after) ? 1 : 0) - (needsProfile(m) ? 1 : 0)
    }
    const next: Loaded = {
      ...before,
      rows: rows.filter((m) => inMembersList(m, f, q)),
      total: Math.max(0, before.total - left),
      all: Math.max(0, before.all - gone),
      unclaimed: Math.max(0, before.unclaimed + unclaimed),
      read: Math.max(0, before.read - left - renamed),
    }
    setLoaded(next)
    if (left === 0 && gone === 0 && unclaimed === 0) return
    // The counts again, read in the background so they stay true; the rows read so far are kept. An answer that comes
    // back after a newer change is dropped, since it may not hold that change.
    const asOf = ++changes.current
    void ask(before.asked, 0, 1)
      .then((page) => {
        const now = latest.current
        if (asOf === changes.current && now && sameAsk(now.asked, before.asked)) setLoaded({ ...now, total: page.total, all: page.all, unclaimed: page.unclaimed })
      })
      .catch(() => {})
  }, [setLoaded])

  const reload = useCallback(() => setReloads((n) => n + 1), [])

  return {
    rows: loaded?.rows ?? [],
    more: loaded?.more ?? NO_IDS,
    filter,
    setFilter,
    search,
    setSearch,
    asked: loaded?.asked ?? null,
    total: loaded?.total ?? 0,
    all: loaded?.all ?? 0,
    unclaimed: loaded?.unclaimed ?? 0,
    left: loaded ? Math.max(0, loaded.total - loaded.read) : 0,
    error,
    loadingMore: !!loadingFor && !!loaded && sameAsk(loadingFor, loaded.asked),
    moreError,
    showMore,
    update,
    reload,
  }
}
