// src/areas/admin/sitePhotosApi.ts
//
// The calls behind Admin's Site photos page (sitePhotos): the page's read, one place saved, the upload of one stored size and
// the removal of an upload no place uses, for an LCA admin, the President seat's holder or the Media manager seat's holder
// (the second sign-in step for an admin, and for the seats only while the authenticator switch is on; functions/api/admin/site-photos.ts and site-photos/files.ts).
import { authHeaders, handleResponse } from '@/lib/http'
import type { AdminSitePhotos } from '@domain/contracts/sitePhotos'
import type { PhotoType, PhotoWidth, SlotValue } from '@domain/settings/sitePhotos'

export type { AdminSitePhotos, AdminSlot } from '@domain/contracts/sitePhotos'

export async function adminGetSitePhotos(): Promise<AdminSitePhotos> {
  const response = await fetch('/api/admin/site-photos', { headers: await authHeaders() })
  return handleResponse(response)
}

/** Saves one place whole, or puts its built-in picture back with null. */
export async function adminSaveSitePhotos(slot: string, value: SlotValue | null): Promise<AdminSitePhotos> {
  const response = await fetch('/api/admin/site-photos', { method: 'PUT', headers: await authHeaders(), body: JSON.stringify({ slot, value }) })
  return handleResponse(response)
}

/** Sends one size of a photo; the first call names no id and the answer's id goes on the next two. */
export async function adminUploadSitePhotoFile(slot: string, width: PhotoWidth, blob: Blob, id?: string): Promise<{ id: string; width: number; type: PhotoType; path: string }> {
  const headers = await authHeaders()
  const query = `slot=${encodeURIComponent(slot)}&width=${width}${id ? `&id=${id}` : ''}`
  const response = await fetch(`/api/admin/site-photos/files?${query}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': blob.type || 'application/octet-stream' },
    body: blob,
  })
  return handleResponse(response)
}

/** Asks for the stored sizes of an unsaved upload to be deleted; the server keeps any a saved place names. */
export async function adminRemoveSitePhotoFiles(id: string): Promise<{ deleted: boolean }> {
  const response = await fetch('/api/admin/site-photos/files', { method: 'DELETE', headers: await authHeaders(), body: JSON.stringify({ id }) })
  return handleResponse(response)
}
