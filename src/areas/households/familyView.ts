// src/areas/households/familyView.ts
//
// The switched view (decision 104): which of a parent's children the parent
// has switched to, kept by the page alone. It is never sent to the server
// and nothing on the server reads it: every write on a child's behalf goes
// through an endpoint that already names the child and checks the guardian.
//
// It is kept in sessionStorage under its own key, FAMILY_VIEW_KEY, so it
// lasts while the tab is open and ends when it closes, as { parentId,
// childId, childName }. It is not AuthContext's impersonation state and
// never uses its keys; it only reads whether an impersonation is under way.
//
// The view is live only while familyView is on, the member in hand is the
// parent who chose it, nobody is impersonating, and the page is a child's
// page (/family/...) or a tournaments page (/tournaments...). On a child's
// page the address is the truth: a view kept for another child is not live
// there, so the banner never names a child whose page it is not. It is
// cleared (useFamilyViewGuard, mounted once with the banner) when any of
// those stops holding: another member in hand, an impersonation starting or
// ending, no session once sign-in has finished loading, another child's
// page, or any other page. It is never
// cleared while the member is still loading, so a reload keeps it. Every
// storage call is wrapped, so a browser that refuses storage simply has no
// switched view.
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'

import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'

/** The address of a child's page. */
export const familyPagePath = (childId: string) => `/family/${encodeURIComponent(childId)}`

/** Where the switched view is kept for the tab. */
export const FAMILY_VIEW_KEY = 'lca_viewing_child'

/** The key AuthContext writes an impersonation's target under before the session changes hands; read here, never written. */
const IMPERSONATION_TARGET_KEY = 'lca_impersonation_target'

/** The switched view as it is kept. */
export interface StoredFamilyView {
  parentId: string
  childId: string
  childName: string
}

/** The child whose page it is, while the view is live. */
export interface FamilyViewChild {
  childId: string
  childName: string
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function emit() {
  for (const listener of listeners) listener()
}

/** The kept text, or null when there is none or storage refuses. */
function snapshot(): string | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(FAMILY_VIEW_KEY)
  } catch {
    return null
  }
}

/** The kept view, or null when there is none or it cannot be read. */
export function parseFamilyView(raw: string | null): StoredFamilyView | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<StoredFamilyView> | null
    if (!value || typeof value.parentId !== 'string' || typeof value.childId !== 'string' || typeof value.childName !== 'string') return null
    if (!value.parentId || !value.childId) return null
    return { parentId: value.parentId, childId: value.childId, childName: value.childName }
  } catch {
    return null
  }
}

function writeFamilyView(view: StoredFamilyView) {
  try {
    sessionStorage.setItem(FAMILY_VIEW_KEY, JSON.stringify(view))
  } catch {
    // No storage: no switched view.
  }
  emit()
}

/** Ends the switched view. */
export function clearFamilyView() {
  if (snapshot() === null) return
  try {
    sessionStorage.removeItem(FAMILY_VIEW_KEY)
  } catch {
    // Nothing kept to remove.
  }
  emit()
}

/** The pages the view lives on: a child's page and the tournaments pages. */
export function viewAllowedOn(pathname: string): boolean {
  return pathname.startsWith('/family/') || pathname === '/tournaments' || pathname.startsWith('/tournaments/')
}

/** The child a child's page names in its address, or null on any other page. */
export function childInPath(pathname: string): string | null {
  const match = /^\/family\/([^/]+)/.exec(pathname)
  if (!match) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

/** True while an impersonation is under way or starting, as AuthContext or its stash says. */
function impersonationUnderWay(impersonating: unknown): boolean {
  if (impersonating) return true
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(IMPERSONATION_TARGET_KEY) !== null
  } catch {
    return false
  }
}

/** What the guard looks at. */
export interface FamilyViewState {
  raw: string | null
  switchOn: boolean
  memberId: string | null
  /** The signed-in account, which is the member's own id; null while signed out. */
  userId: string | null
  impersonating: boolean
  signedOut: boolean
  pathname: string
}

/**
 * Whether the kept view must go: unreadable, the switch off, an
 * impersonation under way, another page, another child's page, signed
 * out once sign-in has finished loading, or another member or another
 * account signed in. A member still loading is never a reason.
 */
export function familyViewMustEnd(state: FamilyViewState): boolean {
  if (state.raw === null) return false
  const view = parseFamilyView(state.raw)
  if (!view) return true
  if (!state.switchOn) return true
  if (state.impersonating) return true
  if (!viewAllowedOn(state.pathname)) return true
  const pathChild = childInPath(state.pathname)
  if (pathChild !== null && pathChild !== view.childId) return true
  if (state.signedOut) return true
  if (state.memberId !== null && state.memberId !== view.parentId) return true
  if (state.userId !== null && state.userId !== view.parentId) return true
  return false
}

/** The kept text, kept in step with every change made through this module. */
function useKeptView(): string | null {
  return useSyncExternalStore(subscribe, snapshot, () => null)
}

/**
 * The switched view for a page: the child whose page it is while the view
 * is live, enter() to switch to a child (only for a signed-in adult, with
 * the switch on and nobody impersonating) and leave() to end it.
 */
export function useFamilyView(): {
  viewing: FamilyViewChild | null
  enter: (child: { id: string; full_name: string }) => void
  leave: () => void
} {
  const raw = useKeptView()
  const kept = useMemo(() => parseFamilyView(raw), [raw])
  const { user, member, impersonating } = useAuth()
  const { pathname } = useLocation()

  // The member and the account signed in are the same id; while one account
  // gives way to another the member can lag, so both must be the parent.
  const live = FEATURES.familyView
    && !!kept
    && !!member
    && member.id === kept.parentId
    && user?.id === kept.parentId
    && !impersonationUnderWay(impersonating)
    && viewAllowedOn(pathname)
    && (childInPath(pathname) ?? kept.childId) === kept.childId
  const viewing = useMemo(
    () => (live && kept ? { childId: kept.childId, childName: kept.childName } : null),
    [live, kept],
  )

  const memberId = member?.id ?? null
  const userId = user?.id ?? null
  const guardianId = member?.guardian_id ?? null
  const enter = useCallback((child: { id: string; full_name: string }) => {
    if (!FEATURES.familyView || !memberId || memberId !== userId || guardianId || impersonationUnderWay(impersonating)) return
    const next: StoredFamilyView = { parentId: memberId, childId: child.id, childName: child.full_name }
    if (snapshot() === JSON.stringify(next)) return
    writeFamilyView(next)
  }, [memberId, userId, guardianId, impersonating])

  return { viewing, enter, leave: clearFamilyView }
}

/**
 * Ends the kept view whenever it must (familyViewMustEnd), and whenever an
 * impersonation starts or ends. Mounted once, with the banner.
 */
export function useFamilyViewGuard(): void {
  const raw = useKeptView()
  const { user, member, impersonating, loading } = useAuth()
  const { pathname } = useLocation()
  const impersonatingId = (impersonating as { id?: string } | null | undefined)?.id ?? (impersonating ? 'yes' : null)
  const lastImpersonating = useRef(impersonatingId)

  useEffect(() => {
    const changed = lastImpersonating.current !== impersonatingId
    lastImpersonating.current = impersonatingId
    if (raw === null) return
    const mustEnd = changed || familyViewMustEnd({
      raw,
      switchOn: FEATURES.familyView,
      memberId: member?.id ?? null,
      userId: user?.id ?? null,
      impersonating: impersonationUnderWay(impersonatingId),
      signedOut: !loading && !user,
      pathname,
    })
    if (mustEnd) clearFamilyView()
  }, [raw, member?.id, impersonatingId, loading, user, pathname])
}
