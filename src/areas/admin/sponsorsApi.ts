// src/areas/admin/sponsorsApi.ts
//
// The calls behind the Sponsors group on Admin's Site settings page (sponsors): the read and the one change, both for an
// LCA admin with the second sign-in step (functions/api/admin/site-settings/sponsors.ts).
import { authHeaders, handleResponse } from '@/lib/http'
import type { AdminSponsors, SponsorSettingsValue } from '@domain/contracts/sponsors'

export type { AdminSponsors, SponsorSettingsValue, SponsorValue } from '@domain/contracts/sponsors'

export async function adminGetSponsors(): Promise<AdminSponsors> {
  const response = await fetch('/api/admin/site-settings/sponsors', { headers: await authHeaders() })
  return handleResponse(response)
}

/** Saves the sponsors, or clears them all with null. */
export async function adminSaveSponsors(value: SponsorSettingsValue | null): Promise<AdminSponsors> {
  const response = await fetch('/api/admin/site-settings/sponsors', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ value }),
  })
  return handleResponse(response)
}

/** Sends a logo picture (already checked and shrunk); the answer is the site's own address for it. */
export async function adminUploadSponsorLogo(blob: Blob): Promise<{ logo: string; width: number; height: number }> {
  const headers = await authHeaders()
  const response = await fetch('/api/admin/site-settings/sponsors/logo', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': blob.type || 'application/octet-stream' },
    body: blob,
  })
  return handleResponse(response)
}

/** Asks for a stored picture to be deleted; the server keeps one the saved sponsors still use. */
export async function adminRemoveSponsorLogo(logo: string): Promise<{ deleted: boolean }> {
  const response = await fetch('/api/admin/site-settings/sponsors/logo', {
    method: 'DELETE',
    headers: await authHeaders(),
    body: JSON.stringify({ logo }),
  })
  return handleResponse(response)
}
