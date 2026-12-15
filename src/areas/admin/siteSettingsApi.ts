// src/areas/admin/siteSettingsApi.ts
//
// The calls behind Admin's Site settings page (siteSettings): the page's read and one change, both for an LCA admin
// with the second sign-in step (functions/api/admin/site-settings.ts).
import { authHeaders, handleResponse } from '@/lib/http'
import type { AdminSiteSettingRequest, AdminSiteSettingsResponse, NextMeetingValue, OrgDetailsValue } from '@domain/contracts/siteSettings'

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

/** Saves the next annual meeting, or clears it with null (governanceTidy). */
export async function adminSaveNextMeeting(value: NextMeetingValue | null): Promise<AdminSiteSettingsResponse> {
  const response = await fetch('/api/admin/site-settings/next-meeting', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ value }),
  })
  return handleResponse(response)
}

/** Saves the organization details, or clears them all with null. */
export async function adminSaveOrgDetails(value: OrgDetailsValue | null): Promise<AdminSiteSettingsResponse> {
  const response = await fetch('/api/admin/site-settings/org-details', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ value }),
  })
  return handleResponse(response)
}
