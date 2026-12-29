// src/pages/BoardMembersPage.tsx
//
// The member list and its download, at /board/members, for the Secretary - Treasurer seat's holder, whose account may
// be a plain member's, and for an LCA admin. The list is read only; the server reads the seat again at each request
// (requireMemberList and requireMemberExport in functions/utils/auth.ts).
import { Link } from 'react-router-dom'

import { PageHero } from '@/components/PageHero'
import { MembersExportMenu } from '@/areas/admin/components/MembersExportMenu'
import { MembersTable } from '@/areas/admin/components/MembersTable'
import { holdsSecretaryTreasurerSeat } from '@/areas/admin/roles'
import { useMembersPage } from '@/areas/admin/useMembersPage'
import { useAuth } from '@/contexts/auth-context'
import { usePageTitle } from '@/hooks/usePageTitle'

export function BoardMembersPage() {
  usePageTitle('Member list')
  const { role, seats, assuranceLevel } = useAuth()
  const allowed = role === 'lca_admin' || holdsSecretaryTreasurerSeat(seats)

  return (
    <div>
      <PageHero title="Member list" subtitle="Look up members and download the list. Only the Secretary - Treasurer and LCA admins see this page." size="compact" />
      <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {!allowed ? (
          <p className="text-muted-foreground">This page is for the Secretary - Treasurer and LCA admins.</p>
        ) : role === 'lca_admin' && assuranceLevel !== 'aal2' ? (
          <p className="text-muted-foreground">Admin accounts finish the second sign-in step first, on <Link to="/account/security" className="font-semibold underline">Account security</Link>.</p>
        ) : (
          <MemberList />
        )}
      </section>
    </div>
  )
}

function MemberList() {
  const list = useMembersPage()
  if (!list.asked) {
    return list.error
      ? <p role="alert" className="text-sm text-destructive">{list.error}</p>
      : <p className="text-muted-foreground" role="status">Loading…</p>
  }
  return (
    <>
      <div className="mb-4 flex justify-end"><MembersExportMenu /></div>
      {list.error && <p role="alert" className="mb-3 text-sm text-destructive">{list.error}</p>}
      <MembersTable members={list.rows} page={list} lookup />
    </>
  )
}
