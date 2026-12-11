// src/areas/series/adminClient.ts
//
// The admin form's two calls (Phase 5, gpSeries): the series list with the events to pick from, and the save. Signed
// in as an admin. Not one of the site's API modules (api.ts), so the API barrel and its pins stay as they are.
import { authHeaders, handleResponse } from '@/lib/http'
import type { AdminSeriesResponse } from '@domain/contracts'
import type { SeriesEntry } from '@domain/series/list'

export type { AdminSeriesResponse }

export async function getAdminSeries(): Promise<AdminSeriesResponse> {
  return handleResponse<AdminSeriesResponse>(await fetch('/api/admin/series', { headers: await authHeaders() }))
}

export async function saveAdminSeries(series: readonly SeriesEntry[]): Promise<{ series: SeriesEntry[] }> {
  const headers = { ...(await authHeaders()), 'Content-Type': 'application/json' }
  return handleResponse<{ series: SeriesEntry[] }>(await fetch('/api/admin/series', { method: 'PUT', headers, body: JSON.stringify({ series }) }))
}
