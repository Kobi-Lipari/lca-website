// src/areas/admin/mailArchiveApi.ts
//
// The calls behind Admin's Mail archive page (mailArchive): the list, one message, and the original file as a download, all
// read only, for an LCA admin, the President seat's holder or the Treasurer seat's holder, each with the second sign-in step
// (functions/api/admin/mail-archive*). The answers' types are the contracts' (domain/contracts/mailArchive.ts).
import { ApiError, authHeaders, handleResponse } from '@/lib/http'
import type { MailArchiveItem, MailArchiveListResponse, MailArchiveMessageResponse, MailArchiveRoute } from '@domain/contracts/mailArchive'

export type { MailArchiveItem, MailArchiveListResponse, MailArchiveMessageResponse, MailArchiveRoute }

/** What the list's filters hold; an empty text is no filter. Days are "2026-12-01". */
export interface MailArchiveFilters {
  address: string
  from: string
  q: string
  start: string
  end: string
  page: number
}

export const NO_FILTERS: MailArchiveFilters = { address: '', from: '', q: '', start: '', end: '', page: 1 }

/** The query string of a filter set, leaving out what is empty and page 1. */
export function archiveQuery(filters: MailArchiveFilters): string {
  const params = new URLSearchParams()
  for (const name of ['address', 'from', 'q', 'start', 'end'] as const) if (filters[name].trim()) params.set(name, filters[name].trim())
  if (filters.page > 1) params.set('page', String(filters.page))
  const text = params.toString()
  return text ? `?${text}` : ''
}

/** True when the server said the second sign-in step is missing (mfaRequired in its 403). */
export function needsSecondStep(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && typeof error.body === 'object' && error.body !== null && (error.body as { mfaRequired?: unknown }).mfaRequired === true
}

export async function getMailArchive(filters: MailArchiveFilters): Promise<MailArchiveListResponse> {
  const response = await fetch(`/api/admin/mail-archive${archiveQuery(filters)}`, { headers: await authHeaders() })
  return handleResponse(response)
}

export async function getArchivedMessage(id: string): Promise<MailArchiveMessageResponse> {
  const response = await fetch(`/api/admin/mail-archive/${encodeURIComponent(id)}`, { headers: await authHeaders() })
  return handleResponse(response)
}

/**
 * The original message as a file. The request carries the sign-in header, so a plain link cannot fetch it: the page asks
 * here and saves the answer. The server answers 404 for a message with no stored file and 503 when the archive has no bucket.
 */
export async function downloadArchivedMessage(id: string): Promise<{ blob: Blob; filename: string }> {
  const headers = new Headers(await authHeaders())
  headers.delete('Content-Type')
  const response = await fetch(`/api/admin/mail-archive/${encodeURIComponent(id)}/download`, { headers })
  if (!response.ok) await handleResponse(response)
  const named = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')
  return { blob: await response.blob(), filename: named ? named[1] : `lca-mail-${id.slice(0, 12)}.eml` }
}

/** The words of a refused save: the server's message for each field that failed, or its one error. */
export function routeProblemWords(error: unknown): string {
  if (error instanceof ApiError) {
    const fields = typeof error.body === 'object' && error.body !== null ? (error.body as { fields?: unknown }).fields : undefined
    if (fields && typeof fields === 'object') {
      const messages = [...new Set(Object.values(fields as Record<string, unknown>).filter((m): m is string => typeof m === 'string'))]
      if (messages.length > 0) return messages.join(' ')
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'The change could not be saved.'
}

/** Saves one forwarding address, adding it or replacing its people; answers every address that has a row now. */
export async function saveForwarding(address: string, destinations: string[]): Promise<MailArchiveRoute[]> {
  const response = await fetch('/api/admin/mail-archive/routes', { method: 'PUT', headers: await authHeaders(), body: JSON.stringify({ address, destinations }) })
  return (await handleResponse<{ routes: MailArchiveRoute[] }>(response)).routes
}

/** Takes one forwarding address's row away; answers every address that has a row now. */
export async function removeForwarding(address: string): Promise<MailArchiveRoute[]> {
  const response = await fetch('/api/admin/mail-archive/routes', { method: 'DELETE', headers: await authHeaders(), body: JSON.stringify({ address }) })
  return (await handleResponse<{ routes: MailArchiveRoute[] }>(response)).routes
}
