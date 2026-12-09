// src/components/dashboard/rail/railDrawn.ts
//
// The items the rail draws itself so far (decision 126, steps 3 and 4): the Me
// group and Account. An address that opens any other item is drawn by the tabs page until
// the groups for it are in the rail.
import type { RailItemId } from '@/components/dashboard/rail/railAddress'

export const RAIL_DRAWN: ReadonlyArray<RailItemId> = ['home', 'registrations', 'membership', 'family', 'profile', 'security', 'support']

/** Whether the rail draws an item itself. */
export const railDrawn = (id: RailItemId) => RAIL_DRAWN.includes(id)
