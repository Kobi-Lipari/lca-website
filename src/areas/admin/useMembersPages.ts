// src/areas/admin/useMembersPages.ts
//
// Admin's Members tab in numbered pages of 50 (src/components/Pager.tsx), read from the server one page at a time
// (GET /api/admin/members with filter, q, limit and offset, the paging plan's first part), in its order by name, then
// id. The page, the search and the filter live in the address (?q=…&filter=all&page=3), so Back, a refresh and a shared
// link land on the same page; a change to the search or the filter goes back to page 1.
//
// A search is asked a quarter of a second after the last key, and an answer that comes back after a newer ask is
// dropped. Until the new page is answered, the rows and the counts stay those of the last answer.
//
// A change made on the tab (a role, a name, a membership, a delete) is put in place at once, as before. When it takes
// a row out of the filter or search, the page is read again in the background, so it is full again and its counts
// are true. A rename leaves the row where it is until the page is next read.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { adminFindMembers, type ApiAdminMember } from '@/lib/api'
import { needsProfile } from '@domain/members/pastMember'
import { MEMBER_SEARCH_MAX } from '@/areas/admin/useMemberSearch'
import { inMembersList, MEMBERS_SEARCH_WAIT_MS, type MembershipFilter } from '@/areas/admin/useMembersPage'
import { clampPage, pageCount, readPage, withPage } from '@/lib/pager'

/** How many rows a numbered page holds. */
export const MEMBERS_PAGE_SIZE = 50

/** The address's keys for the search and the filter; the page is PAGE_PARAM's. */
export const SEARCH_PARAM = 'q'
export const FILTER_PARAM = 'filter'

/** The filter the tab opens on, which the address leaves out. */
const FIRST_FILTER: MembershipFilter = 'active'

/** The filter the address asks for; Active for anything it does not know. */
export function readFilter(params: URLSearchParams): MembershipFilter {
  const raw = params.get(FILTER_PARAM)
  return raw === 'all' || raw === 'unclaimed' ? raw : FIRST_FILTER
}

/** The search, trimmed and in lower case, as the server is asked it: at most 100 characters. */
export const searchQuery = (typed: string) => typed.trim().toLowerCase().slice(0, MEMBER_SEARCH_MAX).trim()

/** What the rows answer: the search, trimmed and in lower case, or with none the filter; the search as typed; the page. */
export interface PagesAsked { filter: MembershipFilter; query: string; words: string; page: number }

interface Loaded {
  asked: PagesAsked
  rows: ApiAdminMember[]
  total: number
  all: number
  unclaimed: number
}

export interface MembersPages {
  /** The rows of the page answered. */
  rows: ApiAdminMember[]
  /** The filter chosen, and the search as typed, from the address. */
  filter: MembershipFilter
  setFilter: (filter: MembershipFilter) => void
  search: string
  setSearch: (search: string) => void
  /** The filter, search and page the rows and counts answer; null before the first answer. */
  asked: PagesAsked | null
  /** The members matching `asked`, every member who is not a guest, and those with no name yet. */
  total: number
  all: number
  unclaimed: number
  /** The page shown, from 1, and how many pages the matches fill. */
  pageNumber: number
  pageCount: number
  pageSize: number
  /** The address of page `n`, the search and filter kept. */
  hrefFor: (n: number) => string
  /** A page is on its way. */
  loading: boolean
  /** The page could not be read, in words; null otherwise. */
  error: string | null
  /** Puts a change in place: a row taken out of the filter or search leaves the page, which is then read again. */
  update: (change: (rows: ApiAdminMember[]) => ApiAdminMember[]) => void
  /** Reads the page again, as after members were added. */
  reload: () => void
}

export function useMembersPages(): MembersPages {
  const [params, setParams] = useSearchParams()
  const { pathname } = useLocation()
  const search = params.get(SEARCH_PARAM) ?? ''
  const filter = readFilter(params)
  const page = readPage(params)
  const query = searchQuery(search)
  // With a search, the filter is set aside, so choosing one asks nothing new.
  const askFilter: MembershipFilter = query ? 'all' : filter

  const [loaded, setLoadedState] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [reloads, setReloads] = useState(0)
  const latest = useRef<Loaded | null>(null)
  const setLoaded = useCallback((next: Loaded) => {
    latest.current = next
    setLoadedState(next)
  }, [])
  // The search last asked, so a new search waits for the typing to stop and a new page of the same search does not.
  const lastQuery = useRef<string | null>(null)
  // Counts every ask, so an answer to an older one is dropped.
  const asks = useRef(0)
  // The search as typed, trimmed, for the words under an empty list, read when the wait is over; and the page last
  // asked for, so a change put in place reads its page again only while that page is still the one wanted.
  const typed = useRef(search.trim())
  const wanted = useRef<PagesAsked | null>(null)
  useEffect(() => { typed.current = search.trim() }, [search])

  // `drop`: rows a change put in place took out, which an answer read before the server held that change can still
  // carry; they stay out.
  const read = useCallback((asked: PagesAsked, drop?: ReadonlySet<string>) => {
    const n = ++asks.current
    setLoading(true)
    const offset = (asked.page - 1) * MEMBERS_PAGE_SIZE
    const find = asked.query
      ? { q: asked.query, limit: MEMBERS_PAGE_SIZE, offset }
      : { filter: asked.filter, limit: MEMBERS_PAGE_SIZE, offset }
    return adminFindMembers(find)
      .then((answer) => {
        if (n !== asks.current) return
        setError(null)
        const rows = drop ? answer.members.filter((m) => !drop.has(m.id)) : answer.members
        setLoaded({ asked, rows, total: answer.total, all: answer.all, unclaimed: answer.unclaimed })
      })
      .catch((err: unknown) => {
        if (n === asks.current) setError(err instanceof Error ? err.message : 'Failed to load members')
      })
      .finally(() => {
        if (n === asks.current) setLoading(false)
      })
  }, [setLoaded, setError, setLoading])

  useEffect(() => {
    const wait = query && query !== lastQuery.current ? MEMBERS_SEARCH_WAIT_MS : 0
    wanted.current = { filter: askFilter, query, words: '', page }
    const timer = setTimeout(() => {
      lastQuery.current = query
      const asked = { filter: askFilter, query, words: typed.current, page }
      wanted.current = asked
      void read(asked)
    }, wait)
    return () => clearTimeout(timer)
  }, [askFilter, query, page, reloads, read])

  // A page past the last one, as after rows were deleted or from an old link, goes to the last page, in place.
  const count = loaded ? pageCount(loaded.total, MEMBERS_PAGE_SIZE) : 1
  useEffect(() => {
    if (!loaded || loading || loaded.asked.page !== page || page <= count) return
    setParams((now) => withPage(now, clampPage(page, count)), { replace: true })
  }, [loaded, loading, page, count, setParams])

  const setSearch = useCallback((next: string) => {
    // Each key replaces the address rather than adding to the history, and goes back to page 1.
    setParams((now) => {
      const out = withPage(now, 1)
      if (next) out.set(SEARCH_PARAM, next)
      else out.delete(SEARCH_PARAM)
      return out
    }, { replace: true })
  }, [setParams])

  const setFilter = useCallback((next: MembershipFilter) => {
    setParams((now) => {
      const out = withPage(now, 1)
      if (next === FIRST_FILTER) out.delete(FILTER_PARAM)
      else out.set(FILTER_PARAM, next)
      return out
    })
  }, [setParams])

  const hrefFor = useCallback((n: number) => {
    const out = withPage(params, n).toString()
    return out ? `${pathname}?${out}` : pathname
  }, [params, pathname])

  const update = useCallback((change: (rows: ApiAdminMember[]) => ApiAdminMember[]) => {
    const before = latest.current
    if (!before) return
    const rows = change(before.rows)
    const { filter: f, query: q } = before.asked
    const now = new Map(rows.map((m) => [m.id, m]))
    let left = 0
    let gone = 0
    let unclaimed = 0
    const out = new Set<string>()
    for (const m of before.rows) {
      const after = now.get(m.id)
      if (!after) gone++
      if (inMembersList(m, f, q) && !(after && inMembersList(after, f, q))) {
        left++
        out.add(m.id)
      }
      unclaimed += (after && needsProfile(after) ? 1 : 0) - (needsProfile(m) ? 1 : 0)
    }
    setLoaded({
      ...before,
      rows: rows.filter((m) => inMembersList(m, f, q)),
      total: Math.max(0, before.total - left),
      all: Math.max(0, before.all - gone),
      unclaimed: Math.max(0, before.unclaimed + unclaimed),
    })
    // The page again, read in the background so it is full and its counts are true; the rows stay until it comes.
    const want = wanted.current
    const same = !!want && want.page === before.asked.page && want.query === before.asked.query && want.filter === before.asked.filter
    if (same && (left > 0 || gone > 0 || unclaimed !== 0)) void read(before.asked, out)
  }, [read, setLoaded])

  const reload = useCallback(() => setReloads((n) => n + 1), [setReloads])

  return useMemo(() => ({
    rows: loaded?.rows ?? [],
    filter,
    setFilter,
    search,
    setSearch,
    asked: loaded?.asked ?? null,
    total: loaded?.total ?? 0,
    all: loaded?.all ?? 0,
    unclaimed: loaded?.unclaimed ?? 0,
    pageNumber: loaded ? clampPage(loaded.asked.page, count) : page,
    pageCount: count,
    pageSize: MEMBERS_PAGE_SIZE,
    hrefFor,
    loading,
    error,
    update,
    reload,
  }), [loaded, filter, setFilter, search, setSearch, count, page, hrefFor, loading, error, update, reload])
}
