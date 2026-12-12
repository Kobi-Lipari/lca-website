// functions/api/tournaments/[id]/remind.ts
import type { Env } from '../../../types'
import { AuthUnavailableError, authUnavailableResponse, isResponse, requireUser, verifySupabaseUser } from '../../../utils/auth'
import { finishProfileFirst, mustFinishProfile } from '../../../utils/finishProfile'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
} from '../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const user = await requireUser(context.request, context.env)
  if (isResponse(user)) return user

  const tournamentId = context.params.id as string

  const tournament = await context.env.DB.prepare(
    'SELECT id, name FROM tournaments WHERE id = ?',
  ).bind(tournamentId).first()

  if (!tournament) return errorResponse('Tournament not found', 404)

  const member = await context.env.DB.prepare(
    'SELECT email, full_name, role, guardian_id FROM members WHERE id = ?',
  ).bind(user.id).first<{ email: string; full_name: string; role: string; guardian_id: string | null }>()

  if (!member) return errorResponse('Member not found', 404)
  // An account made ahead with no name yet would be greeted by the placeholder in the reminder (decision 103).
  if (mustFinishProfile(member)) return finishProfileFirst()

  const id = `reminder-${user.id}-${tournamentId}`

  await context.env.DB.prepare(
    `INSERT OR IGNORE INTO tournament_reminders
     (id, member_id, tournament_id, email)
     VALUES (?, ?, ?, ?)`,
  ).bind(id, user.id, tournamentId, member.email).run()

  return jsonResponse({ success: true })
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const user = await requireUser(context.request, context.env)
  if (isResponse(user)) return user

  const tournamentId = context.params.id as string
  const id = `reminder-${user.id}-${tournamentId}`

  await context.env.DB.prepare(
    'DELETE FROM tournament_reminders WHERE id = ?',
  ).bind(id).run()

  return jsonResponse({ success: true })
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  let user
  try {
    user = await verifySupabaseUser(context.request, context.env)
  } catch (err) {
    // Unknown is not "not opted in": say so, so the page keeps what it showed.
    if (err instanceof AuthUnavailableError) return authUnavailableResponse()
    throw err
  }
  if (!user) return jsonResponse({ opted_in: false })

  const tournamentId = context.params.id as string
  const id = `reminder-${user.id}-${tournamentId}`

  const reminder = await context.env.DB.prepare(
    'SELECT id FROM tournament_reminders WHERE id = ?',
  ).bind(id).first()

  return jsonResponse({ opted_in: !!reminder })
}