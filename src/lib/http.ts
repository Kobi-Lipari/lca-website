// src/lib/http.ts
//
// The site's shared request helpers: authHeaders (the JSON and sign-in
// headers every call sends), handleResponse (reads an answer or throws its
// error) and ApiError, which carries the HTTP status. Every area api.ts
// imports them from here. This file imports nothing from src/areas or
// src/lib/api.ts, so no area module can import itself back through it.
//
// Moved whole from src/lib/api.ts by scripts/split-api.ts.

import { authClientLoaded, knownSignedOut, loadAuthClient } from '@/lib/authClient'

async function authHeaders(): Promise<HeadersInit> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  // A visitor who holds no session (and is not arriving with one) sends none,
  // so a public page's calls do not wait for the sign-in library to load.
  if (!authClientLoaded() && knownSignedOut()) return headers

  // A library that cannot be fetched leaves the call without a token, so a
  // public call still goes out; one that needs a session answers 401.
  let token: string | undefined
  try {
    const supabase = await loadAuthClient()
    token = (await supabase.auth.getSession()).data.session?.access_token
  } catch {
    return headers
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  return headers
}

/** Carries the HTTP status so callers can tell "your session died" (401)
 *  apart from "the server broke" (5xx) and react differently. */
export class ApiError extends Error {
  readonly status: number
  /** False when the answer was not JSON in this API's error shape (an HTML login page, a proxy's page). */
  readonly fromApi: boolean
  /** The parsed JSON body of the answer, when there was one. */
  readonly body: unknown

  constructor(message: string, status: number, details: { fromApi?: boolean; body?: unknown } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fromApi = details.fromApi ?? true
    this.body = details.body
  }
}

/**
 * Why a call failed, for a page to show: the server's own words when the answer was this API's error, else `fallback`.
 * A dropped connection (the browser's "Failed to fetch" or "Load failed") and a proxy's page ("Request failed (502)")
 * are never shown as if the server had said them.
 */
export function serverWords(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.fromApi && err.message ? err.message : fallback
}

async function handleResponse<T>(response: Response): Promise<T> {
  let data: T & { error?: string }
  try {
    data = (await response.json()) as T & { error?: string }
  } catch {
    // A non-JSON body — an HTML error page from the edge, say. Parsing it
    // blind surfaces "Unexpected token '<'" to the member, which tells them
    // nothing; the status is the part that actually matters.
    throw new ApiError(
      response.ok
        ? 'The server returned an unreadable response.'
        : `Request failed (${response.status})`,
      response.status,
      { fromApi: false },
    )
  }

  if (!response.ok) {
    throw new ApiError(
      data?.error ?? `Request failed (${response.status})`,
      response.status,
      { fromApi: typeof data?.error === 'string', body: data },
    )
  }
  return data
}

export { authHeaders, handleResponse }
