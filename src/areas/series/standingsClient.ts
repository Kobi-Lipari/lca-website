// src/areas/series/standingsClient.ts
//
// The Grand Prix standings page's one read (Phase 5, gpSeries): a public GET,
// so no sign-in is sent. It is not one of the site's API modules (api.ts), so
// the API barrel and its pins stay as they are.
import { handleResponse } from '@/lib/http'
import type { SeriesStandingsResponse } from '@domain/contracts'

export async function getSeriesStandings(id: string, signal: AbortSignal): Promise<SeriesStandingsResponse> {
  return handleResponse<SeriesStandingsResponse>(await fetch(`/api/series/${encodeURIComponent(id)}/standings`, { signal }))
}
