// src/components/dashboard/rail/railDrawn.ts
//
// The items the rail draws itself so far (decision 126, steps 3 to 5): every item.
import type { RailItemId } from '@/components/dashboard/rail/railAddress'

export const RAIL_DRAWN: ReadonlyArray<RailItemId> = [
  'home', 'registrations', 'membership', 'family',
  'admin', 'email', 'inbox', 'entry', 'review', 'clubs', 'events', 'club', 'announce', 'mail',
  'profile', 'security', 'payments', 'support',
]

/** Whether the rail draws an item itself. */
export const railDrawn = (id: RailItemId) => RAIL_DRAWN.includes(id)
