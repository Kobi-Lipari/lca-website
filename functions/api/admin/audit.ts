// functions/api/admin/audit.ts
import type { Env } from '../../types'
import { isResponse, requireAdminView } from '../../utils/auth'
import { handleOptions, jsonResponse } from '../../utils/response'

const MAX_LIMIT = 200
const DEFAULT_LIMIT = 100

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * Reads the admin audit log, newest first.
 *
 * lca_admin only — deliberately not opened to club_rep or tournament_director,
 * since the entries name members and the roles they hold.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireAdminView(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const url = new URL(context.request.url)
  const action = url.searchParams.get('action')

  const parsedLimit = Number(url.searchParams.get('limit') ?? DEFAULT_LIMIT)
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(Math.floor(parsedLimit), MAX_LIMIT)
      : DEFAULT_LIMIT

  const where: string[] = []
  const binds: unknown[] = []
  // One action, or several separated by commas (a filter group).
  const actions = (action ?? '').split(',').map((a) => a.trim()).filter(Boolean).slice(0, 20)
  if (actions.length) {
    where.push(`action IN (${actions.map(() => '?').join(', ')})`)
    binds.push(...actions)
  }

  const { results } = await context.env.DB.prepare(
    // Every column: since 0075 that includes actor_label, the name of a member
    // who acted and whose account was deleted since. Before 0075 has run the
    // column is not there, and the answer is as it was.
    `SELECT *
       FROM admin_audit_log
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC, id DESC
      LIMIT ?`,
  )
    .bind(...binds, limit)
    .all()

  return jsonResponse({ entries: results ?? [] })
}
