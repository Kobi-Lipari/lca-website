// test/unit/helpers/membersPage.ts
// The Members tab and the Workspace lookup read a page (the paging plan's third part). A test that sets the whole list
// answers each page of it here, as GET /api/admin/members does (functions/api/admin/members.ts): by its search or
// filter, in order by name then id, with the counts.
import { PAST_MEMBER_NAME } from '../../../domain/members/pastMember'

export type MemberRow = { id: string; full_name: string; email: string; uscf_id?: string | null; membership_status: string }

/** The page `url` asks for, of `whole`. */
export function asMembersPage<Row extends MemberRow>(whole: readonly Row[], url: string) {
  const asked = new URL(url, 'https://example.org').searchParams
  const q = (asked.get('q') ?? '').trim().toLowerCase()
  const filter = asked.get('filter') ?? 'all'
  const named = [...whole].sort((a, b) => (a.full_name < b.full_name ? -1 : a.full_name > b.full_name ? 1 : a.id < b.id ? -1 : 1))
  const found = named.filter((m) => q
    ? [m.full_name, m.email, m.uscf_id ?? ''].some((v) => v.toLowerCase().includes(q))
    : filter === 'active' ? m.membership_status === 'active' : filter === 'unclaimed' ? m.full_name === PAST_MEMBER_NAME : true)
  const offset = Number(asked.get('offset') ?? 0)
  const page = found.slice(offset, offset + Number(asked.get('limit') ?? 100))
  return {
    members: page,
    total: found.length,
    all: named.length,
    unclaimed: named.filter((m) => m.full_name === PAST_MEMBER_NAME).length,
    nextOffset: offset + page.length < found.length ? offset + page.length : null,
  }
}

/** A stand-in for adminFindMembers over `whole`, for a test that mocks '@/lib/api'. */
export function findMembersIn<Row extends MemberRow>(whole: readonly Row[]) {
  return async (find: { filter?: string; q?: string; limit?: number; offset?: number }) => {
    const asked = new URLSearchParams()
    if (find.filter) asked.set('filter', find.filter)
    if (find.q !== undefined) asked.set('q', find.q)
    asked.set('limit', String(find.limit ?? 50))
    if (find.offset) asked.set('offset', String(find.offset))
    return asMembersPage(whole, `/api/admin/members?${asked}`)
  }
}
