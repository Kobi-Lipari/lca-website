// src/areas/households/api.ts
//
// The households area's calls to the site's API: the children on a family account.
//
// Moved whole from src/lib/api.ts by scripts/split-api.ts, following
// scripts/moves/api-split.json. src/lib/api.ts re-exports everything here,
// so pages and components may keep importing from '@/lib/api'. A type
// another area owns is imported from that area's api.ts, never from
// '@/lib/api', which re-exports this file.

import { authHeaders, handleResponse } from '@/lib/http'

/** A child on a family account: a profile the parent manages, no login. */
export interface ApiChild {
  id: string
  full_name: string
  uscf_id: string | null
  uscf_rating: number | null
  membership_status: 'active' | 'expired' | 'none'
  membership_expiry: string | null
  membership_type: string | null
  created_at: string
  /** US Chess membership expiry, from the nightly check. */
  uscf_expiration?: string | null
  /** The name in two parts, or null while it is not split. */
  first_name?: string | null
  last_name?: string | null
  /** Present when listed for a specific tournament (?tournamentId=). */
  registration?: {
    id: string
    section: string
    payment_status: string
    withdrawn_at: string | null
    waitlisted_at?: string | null
  } | null
}

// ── Family accounts ─────────────────────────────────────────────────────────

export async function getMyChildren(tournamentId?: string): Promise<ApiChild[]> {
  // An empty tournamentId means "just the list" — kept in one literal so the
  // route audit can see which endpoint this calls.
  const response = await fetch(`/api/me/children?tournamentId=${encodeURIComponent(tournamentId ?? '')}`, {
    headers: await authHeaders(),
  })
  const data = await handleResponse<{ children: ApiChild[] }>(response)
  return data.children
}

/** The child's name is one line, which the server splits, or the two parts, which it keeps as typed. */
export async function addChild(
  body: ({ fullName: string } | { firstName: string; lastName: string }) & { uscfId?: string | null },
): Promise<ApiChild[]> {
  const response = await fetch('/api/me/children', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const data = await handleResponse<{ children: ApiChild[] }>(response)
  return data.children
}

export async function updateChild(
  childId: string,
  body: ({ fullName?: string } | { firstName: string; lastName: string }) & { uscfId?: string | null },
): Promise<ApiChild[]> {
  const response = await fetch(`/api/me/children/${childId}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const data = await handleResponse<{ children: ApiChild[] }>(response)
  return data.children
}

export async function removeChild(childId: string): Promise<ApiChild[]> {
  const response = await fetch(`/api/me/children/${childId}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  const data = await handleResponse<{ children: ApiChild[] }>(response)
  return data.children
}

/** One of the child's entries on the child's page, in the names GET /api/me uses for an entry (childPageEntrySchema). */
export interface ApiChildPageEntry {
  id: string
  tournament_id: string
  section: string
  payment_status: 'pending' | 'paid' | 'refunded'
  withdrawn_at: string | null
  waitlisted_at: string | null
  registered_at: string
  tournament_name: string
  tournament_date: string
  /** The event's last day, or null for a one-day event. */
  tournament_end_date: string | null
  tournament_location: string | null
  tournament_status: string
  /** Present only when the event was cancelled, with when. */
  cancelled_at?: string
  /** In dollars, from the entry's payment row; given while the entry is unpaid. */
  payment_amount?: number
}

/** What GET /api/me/children/:id answers (childPageResponseSchema in domain/contracts/me.ts): one of your own children, with the child's entries. */
export interface ApiChildPage {
  child: {
    id: string
    full_name: string
    uscf_id: string | null
    uscf_rating: number | null
    uscf_expiration: string | null
    membership_status: string
    membership_expiry: string | null
    membership_type: string | null
    /** The name in two parts, or null while it is not split. */
    first_name: string | null
    last_name: string | null
  }
  registrations: ApiChildPageEntry[]
}

/**
 * The child's page (decision 104): the child's details and the child's own
 * entries. A 404 for a child that is not yours, an unknown id, or while the
 * page is switched off on the server.
 */
export async function getChildPage(childId: string): Promise<ApiChildPage> {
  const response = await fetch(`/api/me/children/${encodeURIComponent(childId)}`, {
    headers: await authHeaders(),
  })
  return handleResponse<ApiChildPage>(response)
}
