// functions/utils/events/manualAuth.ts
//
// Who may add external tournaments by hand, on the site's one permission
// model (functions/utils/auth.ts): an LCA admin (second factor required, any
// state) and a club's own rep or a regional representative (their club's
// state only). The clubs are all Louisiana clubs, so that state is LA.
import type { Env } from '../../types'
import type { MemberRow } from '../../types'
import { errorResponse } from '../response'
import { isResponse, requireAuthedMember, requireAdmin, type AuthedMember } from '../auth'
import type { ManualScope } from '../../../domain/events/manual'
import { getRegionalClubIds } from '../admin/permissions'

/** The state every LCA club is in. */
export const CLUB_STATE = 'LA'

export async function manualScopeFor(db: D1Database, member: MemberRow): Promise<ManualScope | null> {
  if (member.role === 'lca_admin') return { kind: 'all' }
  if (member.role === 'guest') return null
  if (member.role === 'club_rep' && member.club_id) return { kind: 'state', state: CLUB_STATE }
  if ((await getRegionalClubIds(db, member.id)).length > 0) return { kind: 'state', state: CLUB_STATE }
  return null
}

export async function requireManualEventEditor(request: Request, env: Env): Promise<(AuthedMember & { scope: ManualScope }) | Response> {
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  const scope = await manualScopeFor(env.DB, authed.member)
  if (!scope) return errorResponse('Forbidden', 403)
  if (scope.kind === 'all') {
    const admin = await requireAdmin(request, env)
    if (isResponse(admin)) return admin
  }
  return { ...authed, scope }
}
