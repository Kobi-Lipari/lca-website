// src/components/dashboard/rail/railLinks.ts
//
// Where a To do row's button goes (decision 126).
import type { ApiRegistration } from '@/areas/registration/api'
import { searchForItem } from '@/components/dashboard/rail/railAddress'
import { eventHref } from '@/components/dashboard/rail/railWords'
import type { TodoRow } from '@/components/dashboard/rail/todoRules'

/** Where a row's button goes. Pay now is the event's page here, the fallback when its entry is not in the list (the buttons themselves start the payment, payNow.tsx); the item rows open the item (or, for an item the rail does not draw yet, the page that holds it). */
export function rowHref(row: TodoRow, registrations: ReadonlyArray<ApiRegistration>): string {
  const action = row.action
  if (action.kind === 'link') return action.href
  if (action.kind === 'pay') {
    const reg = registrations.find((r) => r.id === action.registrationId)
    return reg ? eventHref(reg) : '/tournaments'
  }
  const query = action.search ? `?${action.search}` : ''
  return `/dashboard${searchForItem(query, action.item)}`
}

