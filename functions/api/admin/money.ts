// functions/api/admin/money.ts
//
// GET /api/admin/money: all payments and donations for the Money page, for an LCA admin (with the second sign-in step)
// and the Secretary-Treasurer seat's holder (functions/utils/admin/moneySeat.ts). Read only.
//   ?month=2026-12 | all   the month listed and totalled; the newest month with money when not given
//   &unpaid=1              the list also holds the records that are not paid or failed
//   &format=csv            the month's records, every status, as a file; written to the admin activity log
// The amounts are the stored payment records' (functions/utils/payments/moneyReport.ts). No card data, no Stripe id and
// no address is sent. Never cached.

import type { Env } from '../../types'
import type { MoneyProblemGroup, MoneyResponse } from '../../../domain/contracts/money'
import { isResponse } from '../../utils/auth'
import { requireMoneyReader } from '../../utils/admin/moneySeat'
import { recordAdminAction } from '../../utils/admin/audit'
import { isMissingTableOrColumn } from '../../utils/clubs/migrationLag'
import { toCsv } from '../../utils/csv'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'
import { MONEY_KIND_WORDS, MONEY_STATUS_WORDS } from '../../../domain/payments/moneyWords'
import { isReceived, listMoneyPayments, moneyTotals, monthOf } from '../../utils/payments/moneyReport'
import { loadPaymentsAttention } from './payments-attention'
import { loadHeldOrders } from './household-orders'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** Refunds the site asked the organizers to make for a household order that is no longer in review. */
async function loadRefundsNeeded(db: D1Database): Promise<MoneyProblemGroup['rows']> {
  try {
    const { results } = await db.prepare(
      `SELECT l.order_id, l.label, l.amount_cents, o.created_at, m.full_name
         FROM registration_order_lines l
         JOIN registration_orders o ON o.id = l.order_id
         LEFT JOIN members m ON m.id = o.payer_member_id
        WHERE l.kind = 'refund_needed' AND o.status <> 'review'
        ORDER BY o.created_at DESC LIMIT 200`,
    ).all<{ order_id: string; label: string; amount_cents: number; created_at: string; full_name: string | null }>()
    return (results ?? []).map((r, i) => ({
      id: `${r.order_id}-${i}`, who: r.full_name ?? 'Removed member', what: r.label, amountCents: r.amount_cents, since: r.created_at,
    }))
  } catch (err) {
    if (isMissingTableOrColumn(err)) return []
    throw err
  }
}

/** Held and problem card payments: the same reads as Admin's two pages for them, and the refunds still to make. */
async function loadProblems(db: D1Database): Promise<MoneyProblemGroup[]> {
  const held = await loadHeldOrders(db)
  const attention = await loadPaymentsAttention(db)
  const entries = (rows: typeof attention.unconfirmed) => rows.map((r) => ({
    id: r.paymentId,
    who: r.playerName ?? 'Removed player',
    what: r.eventName ?? 'Entry no longer on the site',
    amountCents: r.amountCents,
    since: r.since,
  }))
  const groups: MoneyProblemGroup[] = [
    {
      key: 'held',
      rows: held.map((o) => ({
        id: o.orderId,
        who: o.payerName ?? 'Removed member',
        what: o.reason || 'Household order held for review',
        amountCents: o.totalCents,
        since: o.createdAt,
      })),
    },
    { key: 'refundsNeeded', rows: await loadRefundsNeeded(db) },
    { key: 'extraCharges', rows: entries(attention.extraCharges) },
    { key: 'paidAfterWithdrawal', rows: entries(attention.paidAfterWithdrawal) },
    { key: 'unconfirmed', rows: entries(attention.unconfirmed) },
  ]
  return groups.filter((g) => g.rows.length > 0)
}

const dollars = (cents: number) => (cents / 100).toFixed(2)

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireMoneyReader(context.request, context.env)
  if (isResponse(authed)) return authed
  const db = context.env.DB
  const url = new URL(context.request.url)
  const asked = url.searchParams.get('month')
  if (asked !== null && asked !== 'all' && !/^\d{4}-\d{2}$/.test(asked)) return errorResponse('Choose a month from the list', 400)

  const all = await listMoneyPayments(db)
  const byMonth = new Map<string, typeof all>()
  for (const p of all) byMonth.set(monthOf(p), [...(byMonth.get(monthOf(p)) ?? []), p])
  const months = [...byMonth.keys()].sort().reverse().map((month) => ({ month, ...moneyTotals(byMonth.get(month)!) }))
  const month = asked ?? months.find((m) => m.count > 0)?.month ?? 'all'
  const inMonth = [...(month === 'all' ? all : byMonth.get(month) ?? [])].sort((a, b) => b.day.localeCompare(a.day))

  if (url.searchParams.get('format') === 'csv') {
    const csv = toCsv(
      ['Date', 'What for', 'Kind', 'Amount', 'Status', 'Received', 'Refunded', 'Net', 'How', 'Who', 'Note', 'Payment record'],
      inMonth.map((p) => {
        const received = isReceived(p.status) ? p.amountCents : 0
        const refunded = p.status === 'refunded' ? p.amountCents : 0
        return [
          p.day, p.what, MONEY_KIND_WORDS[p.kind], dollars(p.amountCents), MONEY_STATUS_WORDS[p.status],
          dollars(received), dollars(refunded), dollars(received - refunded),
          isReceived(p.status) ? (p.card ? 'Card' : 'Marked paid on the site') : '', p.who, p.note, p.id,
        ]
      }),
    )
    await recordAdminAction(db, authed.member, {
      action: 'money_export',
      targetLabel: `${inMonth.length} payment records`,
      detail: { month, count: inMonth.length },
    })
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="lca-money-${month}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    })
  }

  const withUnpaid = url.searchParams.get('unpaid') === '1'
  const body: MoneyResponse = {
    month,
    months,
    totals: moneyTotals(inMonth),
    payments: withUnpaid ? inMonth : inMonth.filter((p) => isReceived(p.status)),
    notReceived: inMonth.filter((p) => !isReceived(p.status)).length,
    problems: await loadProblems(db),
  }
  return jsonResponse(body, 200, { 'Cache-Control': 'private, no-store' })
}
