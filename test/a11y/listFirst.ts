// test/a11y/listFirst.ts
//
// Whether the clubs build has clubsListFirst on (its list of switches says so): below 640 pixels the Clubs directory then opens
// on the list, with the field and Near me, List and Map, and one menu, and has no map with a sheet along its foot. The site ships
// the switch off, so the clubs build names it only when someone turns it on in test/a11y/global-setup.ts. The specs that read the
// phone's sheet skip below 640 pixels while it is on; clubs-list-first.spec.ts reads the page that takes its place.
import { A11Y_CLUBS_VARIANT } from './global-setup'

export const LIST_FIRST = A11Y_CLUBS_VARIANT.flags.split(',').includes('clubsListFirst')

/** True where the clubs build opens on the list and the phone's sheet is not drawn. */
export const SHEET_GONE = (width: number): boolean => LIST_FIRST && width < 640

export const SHEET_GONE_WHY = 'with clubsListFirst on, the phone opens on the list (clubs-list-first.spec.ts reads it)'
