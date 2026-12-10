// src/areas/admin/selfServeApi.ts
//
// The self-serve admin calls: external tournaments added by hand, the merged
// groups of external events, and inviting a member.
import { authHeaders } from '@/lib/http'
import type { ManualEventErrors, ManualEventInput } from '@domain/events/manual'
import type { InviteErrors, InviteInput } from '@domain/members/invite'

export class FieldError<E> extends Error {
  readonly errors: E
  constructor(message: string, errors: E) {
    super(message)
    this.name = 'FieldError'
    this.errors = errors
  }
}

async function call<T, E = Record<string, string>>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, headers: await authHeaders() })
  let data: Record<string, unknown> = {}
  try { data = (await response.json()) as Record<string, unknown> } catch { /* an unreadable body */ }
  if (!response.ok) {
    const message = typeof data.error === 'string' ? data.error : `Request failed (${response.status})`
    if (data.errors) throw new FieldError<E>(message, data.errors as E)
    throw new Error(message)
  }
  return data as T
}

export interface ApiManualEvent extends ManualEventInput { id: string; created_by?: string | null }
export type ApiManualScope = { kind: 'all' } | { kind: 'state'; state: string }

export const listManualEvents = () => call<{ events: ApiManualEvent[]; scope: ApiManualScope }>('/api/admin/manual-events')
export const addManualEvent = (body: ManualEventInput) =>
  call<{ event: ApiManualEvent }, ManualEventErrors>('/api/admin/manual-events', { method: 'POST', body: JSON.stringify(body) })
export const saveManualEvent = (id: string, body: ManualEventInput) =>
  call<{ event: ApiManualEvent }, ManualEventErrors>(`/api/admin/manual-events/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) })
export const removeManualEvent = (id: string) =>
  call<{ ok: true }>(`/api/admin/manual-events/${encodeURIComponent(id)}`, { method: 'DELETE' })

export interface ApiEventBrief { id: string; name: string; start_date: string; city: string | null; state: string | null; origin: 'feed' | 'manual' }
export interface ApiMergeGroup { kept: ApiEventBrief; merged: ApiEventBrief[] }
export const listMergeGroups = () => call<{ groups: ApiMergeGroup[]; overrides: { pair_key: string; created_at: string }[] }>('/api/admin/event-merges')
export const markNotSame = (a: string, b: string) =>
  call<{ ok: true }>('/api/admin/event-merges', { method: 'POST', body: JSON.stringify({ a, b }) })
export const undoNotSame = (a: string, b: string) =>
  call<{ ok: true }>(`/api/admin/event-merges?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`, { method: 'DELETE' })

export const inviteMember = (body: InviteInput) =>
  call<{ member: { id: string; fullName: string; role: string }; emailSent: boolean }, InviteErrors>('/api/admin/members/invite', { method: 'POST', body: JSON.stringify(body) })
