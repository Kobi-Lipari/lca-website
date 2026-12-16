// src/areas/eventday/eventDayApi.ts
//
// The one call of the event-day card: GET /api/me/event-mode (WS02 step 13,
// domain/contracts/eventMode.ts). The answer is private and carries an ETag,
// so a card asking again with If-None-Match is told 304 until something it
// shows changes; 204 means nothing to show. Types come from the contract as
// types only, so zod never reaches the bundle.
import type { EventModeResponse } from '@domain/contracts/eventMode'
import { ApiError, authHeaders, handleResponse } from '@/lib/http'

export type EventModeAnswer =
  | { kind: 'none' }
  | { kind: 'same' }
  | { kind: 'items'; data: EventModeResponse; etag: string | null }

export async function getEventMode(etag: string | null): Promise<EventModeAnswer> {
  const headers = new Headers(await authHeaders())
  if (etag) headers.set('If-None-Match', etag)
  const response = await fetch('/api/me/event-mode', { headers })
  if (response.status === 204) return { kind: 'none' }
  if (response.status === 304) return { kind: 'same' }
  try {
    const data = await handleResponse<EventModeResponse>(response)
    return { kind: 'items', data, etag: response.headers.get('ETag') }
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError('The event answer could not be read.', response.status)
  }
}
