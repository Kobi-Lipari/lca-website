// functions/api/admin/members/[id]/name.ts
import type { Env } from '../../../../types'
import { recordAdminAction } from '../../../../utils/admin/audit'
import { isResponse, requireAdmin } from '../../../../utils/auth'
import { getMemberById, nameToWrite, readName, withNameParts } from '../../../../utils/admin/members'
import { syncSupabaseUserFullName } from '../../../../utils/supabase'
import { PAST_MEMBER_NAME } from '../../../../../domain/members/pastMember'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../../../utils/response'

interface NameBody {
  /** The name as one line, which the server splits; or firstName and lastName, which win when sent and mark it confirmed. */
  fullName?: string
  firstName?: string
  lastName?: string
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * Corrects a member's display name.
 *
 * Members can edit their own name from the dashboard, but until now nobody
 * could fix someone else's — so a name that arrived wrong from the member
 * import could only be corrected by the member themselves, if they noticed.
 *
 * Writes to both the members row and the Supabase auth metadata, because
 * upsertMemberFromAuth prefers the metadata value on every login and would
 * otherwise undo the correction the next time that member signed in.
 */
export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const authResult = await requireAdmin(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const memberId = context.params.id as string
  const body = await parseJsonBody<NameBody>(context.request)

  const read = readName(body)
  if (!read) return errorResponse('A name is required', 400)
  if ('error' in read) return errorResponse(read.error, 400)
  // The placeholder of an account made ahead marks a profile its owner has still to finish (decision 103), so it is
  // never typed in as a name here either, as PATCH /api/me refuses it.
  if (read.name.fullName === PAST_MEMBER_NAME) return errorResponse('Enter a real name.', 400)

  const before = await getMemberById(context.env.DB, memberId)
  if (!before) {
    return errorResponse('Member not found', 404)
  }

  // The same line again keeps the row's own parts; the same parts again change nothing.
  const name = nameToWrite(before, read.name)
  const fullName = name.fullName
  if (
    before.full_name === fullName &&
    (before.first_name ?? null) === name.firstName &&
    (before.last_name ?? null) === name.lastName &&
    (before.name_check ?? null) === name.nameCheck
  ) {
    return jsonResponse({ member: before })
  }

  const db = context.env.DB
  await withNameParts(
    () => db.prepare('UPDATE members SET full_name = ?, first_name = ?, last_name = ?, name_check = ? WHERE id = ?')
      .bind(fullName, name.firstName, name.lastName, name.nameCheck, memberId)
      .run(),
    () => db.prepare('UPDATE members SET full_name = ? WHERE id = ?').bind(fullName, memberId).run(),
  )

  if (fullName !== before.full_name) await syncSupabaseUserFullName(context.env, memberId, fullName)

  const updated = await getMemberById(context.env.DB, memberId)

  await recordAdminAction(context.env.DB, authResult.member, {
    action: 'name_change',
    targetMemberId: memberId,
    targetLabel: `${fullName} <${before.email}>`,
    detail: { from: before.full_name, to: fullName },
  })

  return jsonResponse({ member: updated })
}
