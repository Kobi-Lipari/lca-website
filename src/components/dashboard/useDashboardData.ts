// src/components/dashboard/useDashboardData.ts
//
// The data My LCA (src/pages/DashboardPage.tsx) loads for the person signed
// in: their member record, registrations and children from GET /api/me, and
// their three latest support tickets, which load separately and never block
// the page. Taken out of the page unchanged, so the rail can read the same
// answers; the page and the hook behave exactly as the page did before.
import { serverWords } from '@/lib/serverWords'
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'

import {
  ApiError,
  getMe,
  getMyTickets,
  type ApiMember,
  type ApiRegistration,
  type ApiSupportTicket,
} from '@/lib/api'
import { authHeaders, handleResponse } from '@/lib/http'

/** The children on the account, as "Switch to" and the family card need them. */
export type DashboardChild = { id: string; full_name: string; membership_status?: 'active' | 'expired' | 'none'; membership_expiry?: string | null }

export interface DashboardData {
  readonly member: ApiMember | null
  /** The profile form saves a new record; the page keeps it here. */
  readonly setMember: Dispatch<SetStateAction<ApiMember | null>>
  readonly registrations: ApiRegistration[]
  readonly children: DashboardChild[]
  /** The family card keeps the children in step when one is added, edited or removed. */
  readonly setChildren: Dispatch<SetStateAction<DashboardChild[]>>
  readonly tickets: ApiSupportTicket[]
  /** The person's own requests to be a club's rep that wait for an answer. */
  readonly repRequests: ReadonlyArray<{ clubName: string; askedOn: string }>
  readonly loadingData: boolean
  readonly loadError: string | null
  /** Where the tickets stand: they load apart, so a failed read is told from none (the rail never counts it as 0). */
  readonly ticketsState: 'loading' | 'ready' | 'failed'
  /** Reads the page's answers again ("Try again" after a failed load). */
  readonly reload: () => void
  /** Reads GET /api/me again without a skeleton: only the entries are set (never the member or the children, so a save or family change made meanwhile stays, and `onMemberLoaded` is not called); the profile form and the focus stay as they are. */
  readonly refresh: () => Promise<void>
}

/**
 * Loads GET /api/me and the person's tickets once for each signed-in person
 * (`userId`). `onMemberLoaded` is called with the member record as soon as
 * the answer is in, so the page can fill its profile form from it.
 */
export function useDashboardData(userId: string | undefined, onMemberLoaded: (member: ApiMember) => void): DashboardData {
  const [member, setMember] = useState<ApiMember | null>(null)
  const [registrations, setRegistrations] = useState<ApiRegistration[]>([])
  const [children, setChildren] = useState<DashboardChild[]>([])
  const [tickets, setTickets] = useState<ApiSupportTicket[]>([])
  const [repRequests, setRepRequests] = useState<ReadonlyArray<{ clubName: string; askedOn: string }>>([])
  const [loadingData, setLoadingData] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [ticketsState, setTicketsState] = useState<'loading' | 'ready' | 'failed'>('loading')
  // Goes up for each "Try again"; the first load is attempt 0.
  const [attempt, setAttempt] = useState(0)

  // Always the latest callback, so the load below need not restart when the page draws again.
  const loaded = useRef(onMemberLoaded)
  useEffect(() => {
    loaded.current = onMemberLoaded
  })

  useEffect(() => {
    async function load() {
      try {
        const data = await getMe()
        setMember(data.member)
        setRegistrations(data.registrations)
        setChildren(data.children ?? [])
        setRepRequests(data.repRequests ?? [])
        loaded.current(data.member)
        setLoadError(null)
      } catch (err) {
        // AuthContext signs out on a 401, so ProtectedRoute is about to send
        // them to /login — say something human in the moment before it does,
        // rather than flashing a bare "Unauthorized".
        setLoadError(
          err instanceof ApiError && err.status === 401
            ? 'Your session has expired. Taking you back to the login page…'
            : serverWords(err, 'Your page could not be loaded. Check your connection and try again.'),
        )
      } finally {
        setLoadingData(false)
      }
      // Tickets load separately and best-effort: a support hiccup should
      // never block the dashboard itself.
      try {
        const t = await getMyTickets()
        setTickets(t.tickets)
        setTicketsState('ready')
      } catch {
        // leave tickets empty; the section still links to /support
        setTicketsState('failed')
      }
    }
    load()
  }, [userId, attempt])

  const reload = () => {
    setLoadingData(true)
    setLoadError(null)
    setTicketsState('loading')
    setAttempt((n) => n + 1)
  }

  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const refresh = useCallback(() => {
    return getMe()
      .then((data) => {
        if (!alive.current) return
        // Entries only: a profile save or a family change made while this was out must not be overwritten.
        setRegistrations(data.registrations)
      })
      .catch(() => {
        // A quiet read that fails leaves what is drawn as it was.
      })
  }, [])

  return { member, setMember, registrations, children, setChildren, tickets, repRequests, loadingData, loadError, ticketsState, reload, refresh }
}

/** The token that opens the signed-in person's own email choices page ("Email settings"). */
export async function myEmailChoicesToken(): Promise<string> {
  const answer = await fetch('/api/me?emailChoices=1', { headers: await authHeaders() })
  return (await handleResponse<{ token: string }>(answer)).token
}
