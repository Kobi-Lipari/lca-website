// src/components/search/useSearch.ts
//
// The search's state for one box: the text typed, the answer for it, and
// the rows to show (WS02 step 10). The text is asked of the server 200 ms
// after the last key, only once it is 2 to 64 letters or numbers when
// normalised; a newer ask replaces an older, whose answer is dropped; and
// an answer is kept for the visit, so going back over a text asks nothing.
// The device's own matches (pages, regions, tools) show at once.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SearchResponse } from '@domain/contracts/search'
import { useAuth } from '@/contexts/auth-context'
import { fetchSearch } from '@/lib/searchApi'
import { askable, buildGroups, flatten, localMatches, type FlatRow, type ResultGroup } from '@/components/search/searchModel'
import { useSearchTools } from '@/components/search/useSearchTools'

export type SearchStatus = 'idle' | 'loading' | 'ready' | 'error'

export const SEARCH_DELAY_MS = 200

const KEPT = new Map<string, SearchResponse>()

export interface SearchState {
  readonly status: SearchStatus
  readonly groups: readonly ResultGroup[]
  /** Every row in order, with the US Chess row last when the text is a name or an ID. */
  readonly rows: readonly FlatRow[]
  /** The text is long enough to ask about. */
  readonly asked: boolean
  /** Asks the server again for a text whose last ask failed. */
  readonly retry: () => void
}

export function useSearch(text: string): SearchState {
  const q = askable(text)
  const tools = useSearchTools()
  const { loading: authLoading } = useAuth()
  const [answer, setAnswer] = useState<{ q: string; response: SearchResponse } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const last = useRef(0)
  const retry = useCallback(() => {
    setFailed(null)
    setAttempt((n) => n + 1)
  }, [])

  useEffect(() => {
    if (q === null) return
    if (KEPT.has(q)) return
    const controller = new AbortController()
    const id = ++last.current
    const timer = setTimeout(() => {
      fetchSearch(q, controller.signal)
        .then((response) => {
          if (id !== last.current) return
          KEPT.set(q, response)
          setAnswer({ q, response })
          setFailed(null)
        })
        .catch((error: unknown) => {
          if (id !== last.current || (error instanceof DOMException && error.name === 'AbortError')) return
          setFailed(q)
        })
    }, SEARCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [q, attempt])

  return useMemo(() => {
    if (q === null) return { status: 'idle', groups: [], rows: [], asked: false, retry }
    const current = KEPT.get(q) ?? (answer?.q === q ? answer.response : null)
    const groups = buildGroups(current?.groups ?? [], localMatches(text, authLoading ? [] : tools))
    const status: SearchStatus = current ? 'ready' : failed === q ? 'error' : 'loading'
    return { status, groups, rows: flatten(groups, text), asked: true, retry }
  }, [q, answer, failed, text, tools, authLoading, retry])
}
