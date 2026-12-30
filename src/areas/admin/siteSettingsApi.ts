// src/areas/admin/siteSettingsApi.ts
//
// The calls behind Admin's Site settings page (siteSettings): the page's read and one change, both for an LCA admin
// with the second sign-in step (functions/api/admin/site-settings.ts).
import { authHeaders, handleResponse } from '@/lib/http'
import type { AdminSiteSettingRequest, AdminSiteSettingsResponse, NextMeetingValue } from '@domain/contracts/siteSettings'

export type { AdminSiteSettingRequest, AdminSiteSettingsResponse, SiteSettingChange, SiteSettingView } from '@domain/contracts/siteSettings'

export async function adminGetSiteSettings(): Promise<AdminSiteSettingsResponse> {
  const response = await fetch('/api/admin/site-settings', { headers: await authHeaders() })
  return handleResponse(response)
}

export async function adminChangeSiteSetting(body: AdminSiteSettingRequest): Promise<AdminSiteSettingsResponse> {
  const response = await fetch('/api/admin/site-settings', {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse(response)
}

/** Cancels the change set to happen later for one setting (scheduledChanges). */
export async function adminCancelScheduledChange(name: string): Promise<AdminSiteSettingsResponse> {
  const response = await fetch('/api/admin/site-settings', { method: 'DELETE', headers: await authHeaders(), body: JSON.stringify({ name }) })
  return handleResponse(response)
}

/** Saves the next annual meeting, or clears it with null (governanceTidy). */
export async function adminSaveNextMeeting(value: NextMeetingValue | null): Promise<AdminSiteSettingsResponse> {
  const response = await fetch('/api/admin/site-settings/next-meeting', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ value }),
  })
  return handleResponse(response)
}

/** Saves one page note, or clears it with an empty text. */
export async function adminSavePageNote(name: string, value: string): Promise<AdminSiteSettingsResponse> {
  const response = await fetch('/api/admin/site-settings', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ name, value }),
  })
  return handleResponse(response)
}

/** Whether the authenticator switch is on, as the public settings answer says; false when it cannot be read. */
export async function authenticatorSwitchOn(): Promise<boolean> {
  try {
    const response = await fetch('/api/site-settings', { cache: 'no-cache' })
    return response.ok && ((await response.json()) as { seatSecondStep?: boolean }).seatSecondStep === true
  } catch {
    return false
  }
}
