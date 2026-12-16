// src/components/search/useSearchTools.ts
//
// "Your tools" for the search: the rooms the signed-in person holds, by the
// names of the My LCA rail (Events you direct, Your region, Your club,
// Board, Admin, Member lookup), never the word Workspace (WS02, Search).
// Until myLcaRail is on it is today's tools by role, read from the same
// grants as the My LCA menu (src/lib/nav.ts: todaysRoleRows, adminRowFor).
// Signed out, it is empty.
import { useMemo } from 'react'
import { useAuth } from '@/contexts/auth-context'
import { adminRowFor, navEntry, todaysRoleRows, type NavId } from '@/lib/nav'
import type { ToolRow } from '@/components/search/searchModel'

/** The rail's name for each of today's role rows and Admin rows. */
const TOOL_NAMES: Partial<Record<NavId, string>> = {
  workspace: 'Events you direct',
  boardInbox: 'Board',
  myRegionClubs: 'Your region',
  admin: 'Admin',
  adminViewOnly: 'Admin (view only)',
}

export function useSearchTools(): readonly ToolRow[] {
  const { user, role, isBoardMember, managedClubs, directedTournamentIds } = useAuth()
  const signedIn = user !== null
  const clubs = managedClubs.length
  const directed = directedTournamentIds.length
  return useMemo(() => {
    if (!signedIn) return []
    const ids: NavId[] = todaysRoleRows({ role, isBoardMember, managedClubs: clubs, directedEvents: directed, hasChildren: false })
    const admin = adminRowFor(role)
    if (admin) ids.push(admin)
    const rows: ToolRow[] = []
    for (const id of ids) {
      const entry = navEntry(id)
      const title = TOOL_NAMES[id]
      if (entry.live && entry.href !== null && title) rows.push({ id, title, href: entry.href })
    }
    return rows
  }, [signedIn, role, isBoardMember, clubs, directed])
}
