// src/areas/membership/paymentsApi.ts
//
// The two calls of My LCA's Payments list (memberPayments): GET
// /api/me/payments for the signed-in member's payments and their
// children's, and GET /api/me/payments/:id for one payment's receipt. Types
// come from the contract as types only, so zod never reaches the bundle.
import type { MemberPaymentAnswer, MemberPaymentReceiptResponse, MemberPaymentsResponse } from '@domain/contracts/memberPayments'
import { authHeaders, handleResponse } from '@/lib/http'

export type { MemberPaymentAnswer, MemberPaymentReceiptResponse, MemberPaymentsResponse }

export async function getMyPayments(): Promise<MemberPaymentsResponse> {
  const response = await fetch('/api/me/payments', { headers: await authHeaders(), cache: 'no-store' })
  return handleResponse<MemberPaymentsResponse>(response)
}

export async function getMyPayment(paymentId: string): Promise<MemberPaymentReceiptResponse> {
  const response = await fetch(`/api/me/payments/${encodeURIComponent(paymentId)}`, { headers: await authHeaders(), cache: 'no-store' })
  return handleResponse<MemberPaymentReceiptResponse>(response)
}
