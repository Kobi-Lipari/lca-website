// src/areas/admin/moneyApi.ts
//
// The calls behind the Money page (functions/api/admin/money.ts): read only.
import { authHeaders, handleResponse } from '@/lib/http'
import type { MoneyResponse } from '@domain/contracts/money'

const query = (month: string | null, more: Record<string, string>) =>
  new URLSearchParams({ ...(month ? { month } : {}), ...more }).toString()

export async function adminGetMoney(month: string | null, unpaid: boolean): Promise<MoneyResponse> {
  const response = await fetch(`/api/admin/money?${query(month, unpaid ? { unpaid: '1' } : {})}`, { headers: await authHeaders() })
  return handleResponse(response)
}

/** A month's records, or all of them, as a CSV file. */
export async function adminDownloadMoney(month: string): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(`/api/admin/money?${query(month, { format: 'csv' })}`, { headers: await authHeaders() })
  if (!response.ok) await handleResponse(response)
  return { blob: await response.blob(), filename: `lca-money-${month}.csv` }
}
