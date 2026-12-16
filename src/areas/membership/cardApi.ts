// src/areas/membership/cardApi.ts
//
// The two calls of the signed member card (memberCardQr): GET /api/me/card for
// the signed-in member's own card and its signed token, and POST
// /api/admin/tournaments/:id/checkin-card for the console's scan of one. Types
// come from the contract as types only, so zod never reaches the bundle.
import type { CheckInCardResponse, MemberCardResponse } from '@domain/contracts/memberCard'
import { authHeaders, handleResponse } from '@/lib/http'

export type { CheckInCardResponse, MemberCardResponse }

export async function getMyCard(): Promise<MemberCardResponse> {
  const response = await fetch('/api/me/card', { headers: await authHeaders(), cache: 'no-store' })
  return handleResponse<MemberCardResponse>(response)
}

export async function checkInWithCard(tournamentId: string, token: string): Promise<CheckInCardResponse> {
  const response = await fetch(`/api/admin/tournaments/${encodeURIComponent(tournamentId)}/checkin-card`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  return handleResponse<CheckInCardResponse>(response)
}
