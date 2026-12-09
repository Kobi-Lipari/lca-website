// src/components/dashboard/rail/railDrawn.ts
//
// The items the rail draws itself at this step (decision 126, step 3): the Me
// group. An address that opens any other item is drawn by the tabs page until
// the groups for it are in the rail.
import type { RailItemId } from '@/components/dashboard/rail/railAddress'

export const RAIL_DRAWN: ReadonlyArray<RailItemId> = ['home', 'registrations', 'membership', 'family']

/** Whether the rail draws an item itself. */
export const railDrawn = (id: RailItemId) => RAIL_DRAWN.includes(id)
