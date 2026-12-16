// functions/api/admin/tournaments/[id]/rounds/[round]/publish.ts
//
// GET    status of the round for the console: each section with pairings in it, published or not.
// POST   publish the round for every section that has pairings in it, or for the sections named in the body
//        ({ sectionIds?: string[], notify?: boolean }). Idempotent; rounds go out in order.
// DELETE take it back (the latest published round of each section only; refused while results are entered unless
//        the body says { force: true }). Idempotent.
// Both writes need someone who manages the event and are audited. The logic is in utils/live/publishRound.
import type { Env } from '../../../../../../types'
import { isResponse, requireTournamentManager } from '../../../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../../../../utils/response'
import { recordAdminAction } from '../../../../../../utils/admin/audit'
import { PUBLISH_ROUNDS_ON } from '../../../../../../utils/live/publishSwitch'
import { publishHooks } from '../../../../../../utils/live/publishHooks'
import { publishRoundFor, roundStatus, unpublishRoundFor, type PublishOutcome } from '../../../../../../utils/live/publishRound'
import { countRoundAlertEmails, sendRoundAlerts, type AlertsEnv } from '../../../../../../utils/live/roundAlerts'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

async function readBody(request: Request): Promise<{ sectionIds: string[] | null; notify: boolean; force: boolean } | null> {
  const text = await request.text()
  if (!text.trim()) return { sectionIds: null, notify: false, force: false }
  let body: unknown
  try { body = JSON.parse(text) } catch { return null }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  const { sectionIds, notify, force } = body as { sectionIds?: unknown; notify?: unknown; force?: unknown }
  if (sectionIds !== undefined && (!Array.isArray(sectionIds) || sectionIds.some((s) => typeof s !== 'string'))) return null
  return { sectionIds: (sectionIds as string[] | undefined) ?? null, notify: notify === true, force: force === true }
}

function answer(outcome: PublishOutcome, emailCount?: number | null) {
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status)
  return jsonResponse({
    round: outcome.round, changed: outcome.changed, resultsEntered: outcome.resultsEntered, sections: outcome.sections,
    liveState: outcome.liveState, currentRound: outcome.currentRound,
    ...(emailCount === undefined ? {} : { emailCount }),
  })
}

async function guard(context: Parameters<PagesFunction<Env>>[0]) {
  const tournamentId = context.params.id as string
  const round = Number(context.params.round)
  const authed = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authed)) return authed
  if (!PUBLISH_ROUNDS_ON) return errorResponse('Not found', 404)
  return { tournamentId, round, member: authed.member }
}

async function audit(context: Parameters<PagesFunction<Env>>[0], member: Parameters<typeof recordAdminAction>[1], action: 'round_publish' | 'round_unpublish', tournamentId: string, round: number, sections: string[]) {
  const t = await context.env.DB.prepare('SELECT name FROM tournaments WHERE id = ?').bind(tournamentId).first<{ name: string }>()
  await recordAdminAction(context.env.DB, member, {
    action,
    targetLabel: t?.name ?? tournamentId,
    detail: { tournament_id: tournamentId, round, sections },
  })
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const g = await guard(context)
  if (g instanceof Response) return g
  const status = await roundStatus(context.env.DB, g.tournamentId, g.round)
  if (!status.ok) return answer(status)
  // How many emails Publish with "Email followers and parents" would queue now, for the console to say; null when
  // the emails are off or their tables are not there.
  const waiting = status.sections.filter((s) => !s.published).map((s) => s.id)
  const emailCount = waiting.length === 0 ? null : await countRoundAlertEmails(context.env.DB, g.tournamentId, g.round, waiting)
  return answer(status, emailCount)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const g = await guard(context)
  if (g instanceof Response) return g
  const body = await readBody(context.request)
  if (!body) return errorResponse('Invalid request body', 400)
  const outcome = await publishRoundFor(context.env.DB, { tournamentId: g.tournamentId, round: g.round, sectionIds: body.sectionIds, memberId: g.member.id })
  if (outcome.ok && outcome.changed) {
    const names = outcome.sections.filter((s) => s.published).map((s) => s.name)
    await audit(context, g.member, 'round_publish', g.tournamentId, g.round, names)
    const queued = await publishHooks.afterPublish(context.env.DB, {
      tournamentId: g.tournamentId,
      round: g.round,
      sectionIds: outcome.fresh,
      notify: body.notify,
    })
    // Send what was just queued now; the five-minute worker retries anything this leaves. A failed send never fails the publish.
    if (queued && queued.keys.length > 0) {
      context.waitUntil(sendRoundAlerts(context.env as unknown as AlertsEnv, { keys: queued.keys }).then(() => undefined, () => undefined))
    }
  }
  return answer(outcome)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const g = await guard(context)
  if (g instanceof Response) return g
  const body = await readBody(context.request)
  if (!body) return errorResponse('Invalid request body', 400)
  const outcome = await unpublishRoundFor(context.env.DB, { tournamentId: g.tournamentId, round: g.round, sectionIds: body.sectionIds, force: body.force })
  if (outcome.ok && outcome.changed) {
    await audit(context, g.member, 'round_unpublish', g.tournamentId, g.round, outcome.sections.filter((s) => !s.published).map((s) => s.name))
  }
  return answer(outcome)
}
