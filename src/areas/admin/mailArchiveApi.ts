// src/areas/admin/mailArchiveApi.ts
//
// The calls behind Admin's Mail archive page (mailArchive): the list, one message, the original file and one attachment as
// downloads, all reads for an LCA admin, the President seat's holder or the Treasurer seat's holder, each with the second
// sign-in step, and the remove of one message with a reason, for an LCA admin alone (functions/api/admin/mail-archive*). The
// answers' types are the contracts' (domain/contracts/mailArchive.ts).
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
  /** True to leave out the messages flagged as likely junk (?junk=hide). */
  hideJunk: boolean
  page: number
}

export const NO_FILTERS: MailArchiveFilters = { address: '', from: '', q: '', start: '', end: '', hideJunk: false, page: 1 }

/** The query string of a filter set, leaving out what is empty and page 1. */
export function archiveQuery(filters: MailArchiveFilters): string {
  const params = new URLSearchParams()
  for (const name of ['address', 'from', 'q', 'start', 'end'] as const) if (filters[name].trim()) params.set(name, filters[name].trim())
  if (filters.hideJunk) params.set('junk', 'hide')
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
 * A file the server sends as a download. The request carries the sign-in header, so a plain link cannot fetch it: the page asks
 * here and saves the answer. The server answers 404 for a file that is not there and 503 when the archive has no bucket.
 */
async function fetchFile(path: string, fallbackName: string): Promise<{ blob: Blob; filename: string }> {
  const headers = new Headers(await authHeaders())
  headers.delete('Content-Type')
  const response = await fetch(path, { headers })
  if (!response.ok) await handleResponse(response)
  const named = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')
  return { blob: await response.blob(), filename: named ? named[1] : fallbackName }
}

/** The original message as a file (.eml). */
export function downloadArchivedMessage(id: string): Promise<{ blob: Blob; filename: string }> {
  return fetchFile(`/api/admin/mail-archive/${encodeURIComponent(id)}/download`, `lca-mail-${id.slice(0, 12)}.eml`)
}

/** One attachment of a message, by the place the message's answer gives it, as a file. */
export function downloadArchivedAttachment(id: string, index: number): Promise<{ blob: Blob; filename: string }> {
  return fetchFile(`/api/admin/mail-archive/${encodeURIComponent(id)}/attachment/${index}`, `attachment-${index + 1}`)
}

/** Removes one message, its file and its row, for good, with the reason the admin wrote. For an LCA admin alone. */
export async function removeArchivedMessage(id: string, reason: string): Promise<void> {
  const response = await fetch(`/api/admin/mail-archive/${encodeURIComponent(id)}`, { method: 'DELETE', headers: await authHeaders(), body: JSON.stringify({ reason }) })
  await handleResponse<{ removed: true }>(response)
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
