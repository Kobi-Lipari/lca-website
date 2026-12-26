// src/areas/admin/changeEmailApi.ts
//
// The one call of the "Change email" window on Admin's members list.

import { authHeaders, handleResponse } from '@/lib/http'
import type { ChangeEmailResult } from '@domain/members/changeEmail'

/** Changes a member's sign-in email for them; `currentEmail` is the address the admin was shown. */
export async function adminChangeMemberEmail(memberId: string, body: { email: string; currentEmail: string }): Promise<ChangeEmailResult> {
  const response = await fetch(`/api/admin/members/${memberId}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse<ChangeEmailResult>(response)
}
