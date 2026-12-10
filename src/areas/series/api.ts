// src/areas/series/api.ts
//
// The Grand Prix series' call to the site's API (Phase 5, gpSeries): one
// series' table. Public; no sign-in is sent.
import { handleResponse } from '@/lib/http'
import type { SeriesStandingsResponse } from '@domain/contracts'

export type { SeriesStandingsResponse }

export async function getSeriesStandings(id: string, signal?: AbortSignal): Promise<SeriesStandingsResponse> {
  const response = await fetch(`/api/series/${encodeURIComponent(id)}/standings`, { signal })
  return handleResponse<SeriesStandingsResponse>(response)
}
