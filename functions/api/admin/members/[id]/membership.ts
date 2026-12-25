// functions/api/admin/members/[id]/membership.ts
import type { Env, MemberRow } from '../../../../types'
import { jsonResponse, errorResponse, handleOptions } from '../../../../utils/response'
import { recordAdminAction } from '../../../../utils/admin/audit'
import { requireAdmin, isResponse } from '../../../../utils/auth'
import { scanDay } from '../../../../../domain/scanner/scanDay'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** Whether an expiry is a real calendar date, as YYYY-MM-DD, from 2000 through 2100. */
function plausibleExpiry(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (year < 2000 || year > 2100) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export const onRequestPatch: PagesFunction<Env> = async (ctx) => {
  const auth = await requireAdmin(ctx.request, ctx.env)
  if (isResponse(auth)) return auth

  const { id } = ctx.params as { id: string }
  const body = (await ctx.request.json()) as Record<string, unknown>

  let status = body.membershipStatus as string | undefined
  const expiryProvided = 'membershipExpiry' in body
  const expiry = body.membershipExpiry as string | null | undefined

  if (status !== undefined && !['active', 'expired', 'none'].includes(status)) {
    return errorResponse('Invalid membership status', 400)
  }
  if (expiryProvided && expiry !== null && typeof expiry !== 'string') {
    return errorResponse('Invalid membership expiry', 400)
  }
  // A whole date in a year a membership can end in. The members table once saved each key of a typed year, which wrote
  // the year 0002 to a member; the page now saves once, and this refuses such a date from any page that still sends one.
  if (typeof expiry === 'string' && !plausibleExpiry(expiry)) {
    return errorResponse('The expiry must be a date between the years 2000 and 2100.', 400)
  }
  if (status === undefined && !expiryProvided) {
    return errorResponse('Nothing to update', 400)
  }

  // Status is a stored column and nothing recomputes it on a schedule (the
  // cron Worker doesn't exist yet — ledger #3). So when an admin sets a new
  // expiry date without explicitly setting a status, derive the status from
  // the date: past → expired, today/future → active. An explicit status in
  // the same request still wins (so 'none' can be set by hand), and an
  // explicit-null expiry derives nothing (no date to derive from). Today is
  // Louisiana's day: the UTC day is already tomorrow from 6:00 or 7:00 PM,
  // and would read an expiry of today as past.
  if (expiryProvided && status === undefined && typeof expiry === 'string') {
    const today = scanDay()
    status = expiry.slice(0, 10) >= today ? 'active' : 'expired'
  }

  // Captured before the write so the log can show what it changed from.
  const before = await ctx.env.DB.prepare(
    'SELECT membership_status, membership_expiry FROM members WHERE id = ?',
  )
    .bind(id)
    .first<Pick<MemberRow, 'membership_status' | 'membership_expiry'>>()

  // Build SET clause only from fields actually being written, so PATCHing
  // status alone can never wipe the expiry (and vice versa).
  const sets: string[] = []
  const binds: unknown[] = []
  if (status !== undefined) {
    sets.push('membership_status = ?')
    binds.push(status)
  }
  if (expiryProvided) {
    sets.push('membership_expiry = ?')
    binds.push(expiry ?? null)
  }
  binds.push(id)

  await ctx.env.DB.prepare(
    `UPDATE members SET ${sets.join(', ')} WHERE id = ?`,
  ).bind(...binds).run()

  const member = await ctx.env.DB.prepare('SELECT * FROM members WHERE id = ?')
    .bind(id)
    .first<MemberRow>()
  if (!member) return errorResponse('Member not found', 404)

  // Membership status decides who gets member rates and who appears in
  // member-only sends, so an override is worth being able to attribute.
  await recordAdminAction(ctx.env.DB, auth.member, {
    action: 'membership_override',
    targetMemberId: member.id,
    targetLabel: `${member.full_name} <${member.email}>`,
    detail: {
      from: {
        status: before?.membership_status ?? null,
        expiry: before?.membership_expiry ?? null,
      },
      to: {
        status: member.membership_status,
        expiry: member.membership_expiry,
      },
    },
  })

  return jsonResponse({ member })
}
