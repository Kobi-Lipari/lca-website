// src/lib/searchApi.ts
//
// The site's one call to GET /api/search (WS02 step 10): public, so it sends
// no sign-in header, and answered to the contract in domain/contracts/search.ts,
// of which the site imports the types only. A request the caller aborts
// rejects with an AbortError, which the search hook reads as "stale".
import type { SearchResponse } from '@domain/contracts/search'

export async function fetchSearch(q: string, signal?: AbortSignal): Promise<SearchResponse> {
  const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`Search failed (${response.status})`)
  return (await response.json()) as SearchResponse
}
