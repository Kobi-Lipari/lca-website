// src/areas/admin/queueRecipientsApi.ts
//
// The calls behind the Needs attention page's "Morning email" panel: who gets the email besides every LCA admin
// (functions/api/admin/queue/recipients.ts), for an LCA admin with the second sign-in step.
import { authHeaders, handleResponse } from '@/lib/http'
import type { QueueRecipientsResponse } from '@domain/contracts/adminHome'

export type { QueueRecipientsResponse } from '@domain/contracts/adminHome'

/** The extras as they are asked for: the whole list each time. */
export interface QueueRecipientsChange {
  roles: string[]
  seats: string[]
  members: string[]
}

export async function adminGetQueueRecipients(): Promise<QueueRecipientsResponse> {
  const response = await fetch('/api/admin/queue/recipients', { headers: await authHeaders() })
  return handleResponse(response)
}

export async function adminSetQueueRecipients(body: QueueRecipientsChange): Promise<QueueRecipientsResponse> {
  const response = await fetch('/api/admin/queue/recipients', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse(response)
}
