// src/lib/serverWords.ts
//
// The words a page shows when a call fails. Apart from src/lib/http.ts so that file's exports stay as they are.

import { ApiError } from '@/lib/http'

/**
 * Why a call failed, for a page to show: the server's own words when the answer was this API's error, else `fallback`.
 * A dropped connection (the browser's "Failed to fetch" or "Load failed") and a proxy's page ("Request failed (502)")
 * are never shown as if the server had said them.
 */
export function serverWords(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.fromApi && err.message ? err.message : fallback
}
