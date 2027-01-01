// functions/api/admin/payments-attention/check.ts
//
// POST /api/admin/payments-attention/check: "Check with Stripe now" on the
// Card payments to check page. Asks Stripe about the tournament checkouts the
// site still shows as unpaid, within the last week and newest first, capped
// per press, and records any Stripe says are paid exactly as the webhook would
// (functions/utils/payments/reconcileTournament.ts). Membership and donation
// checkouts still unpaid on the site are asked about in the same press. Safe
// to press again: a payment already recorded is never recorded twice.
//
// An LCA admin with a second factor: it can mark entries paid. The press and
// what it found are written in the activity log when anything was recorded.
import type { Env } from '../../../types'
import type { PaymentsCheckResponse } from '../../../../domain/contracts/registration'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { recordAdminAction } from '../../../utils/admin/audit'
import { handleOptions, jsonResponse } from '../../../utils/response'
import { resolveSiteUrl } from '../../../utils/site'
import { pendingCheckoutsForAdmin, reconcileTournamentCheckouts } from '../../../utils/payments/reconcileTournament'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const sessions = await pendingCheckoutsForAdmin(context.env.DB)
  const report = await reconcileTournamentCheckouts(context.env, resolveSiteUrl(context.env, context.request), sessions)
  if (report.settled > 0) {
    await recordAdminAction(context.env.DB, authed.member, {
      action: 'payment_change',
      targetMemberId: null,
      targetLabel: 'Card payments checked with Stripe',
      detail: { from: 'unconfirmed', to: `${report.settled} recorded as paid`, checked: report.checked },
    })
  }
  const body: PaymentsCheckResponse = { ...report }
  return jsonResponse(body, 200, { 'Cache-Control': 'private, no-store' })
}
