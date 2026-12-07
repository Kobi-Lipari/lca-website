// functions/api/admin/members/names.ts
//
// Admin's "Names to check" (behind nameParts). See
// functions/utils/admin/nameChecks.ts for what each method does.
//
// GET: the counts, and the first names whose first and last name are a guess
// to check, by last name.
// POST: one request of the step that splits the names stored before the
// parts existed. The page sends a run's requests in turn, each from where
// the last stopped; each adds its counts to the run's one line in the
// activity log.
//
// Who may: an LCA admin with a second factor (requireAdmin).
//
// The answers:
//   401  signed out; 403 anyone else, or an LCA admin with no second factor,
//        whatever the switch says, as every handler of Admin answers them
//   404  to an LCA admin while NAME_PARTS_ON is unset, before the body or the
//        database is read
//   400  a body its contract refuses, in the field's words
//   200  GET { toCheck, notSplit, members }; POST { sure, toCheck, next }
import type { Env } from '../../../types'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { NAME_PARTS_ON } from '../../../utils/admin/switches'
import { listNameChecks, recordSplitCounts, splitStoredNames } from '../../../utils/admin/nameChecks'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { namesSplitRequestSchema } from '../../../../domain/contracts/members'

/** What every answer of this endpoint carries: kept by no cache. */
const HEADERS = { 'Cache-Control': 'no-store' } as const

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  if (!NAME_PARTS_ON) return errorResponse('Not found', 404)

  return jsonResponse(await listNameChecks(context.env.DB), 200, HEADERS)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  if (!NAME_PARTS_ON) return errorResponse('Not found', 404)

  const body = await parseBody(context.request, namesSplitRequestSchema)
  if (isResponse(body)) return body

  const answer = await splitStoredNames(context.env.DB, body.after ?? '')
  if (answer.sure + answer.toCheck > 0) await recordSplitCounts(context.env.DB, authed.member, body.runId, { sure: answer.sure, toCheck: answer.toCheck })
  return jsonResponse(answer, 200, HEADERS)
}
