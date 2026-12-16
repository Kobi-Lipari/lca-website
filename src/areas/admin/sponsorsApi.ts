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
