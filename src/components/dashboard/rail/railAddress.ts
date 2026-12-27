// src/components/dashboard/rail/railAddress.ts
//
// Where an address of My LCA opens once the rail is on (decision 126): the
// items of the rail, and how every address that works today (the tabs of
// decision 112, the tabs of before it and every "#" part in
// src/components/dashboard/dashboardTabs.ts) reaches the item that now holds
// what it held. Plain data and pure functions: nothing here draws a page or
// reads a switch.
//
// Rules, the same as the tabs' own (tabFromAddress):
// - a known "#" part wins over ?tab=, when the person has the item it names;
// - then ?tab=, an item of the rail or a tab of today or of before;
// - then Home. An item the person does not have opens Home.
// - every other query parameter is kept (?family=setup), and Home is named by
//   no tab at all, so /dashboard stays the address of Home.
import { TAB_PARAM } from '@/components/dashboard/dashboardTabs'

/** Every item the rail can have, the ids ?tab= names. */
export const RAIL_ITEM_IDS = [
  'home',
  'registrations',
  'membership',
  'family',
  'club',
  'announce',
  'events',
  'review',
  'clubs',
  'inbox',
  'entry',
  'admin',
  'email',
  'mail',
  'profile',
  'security',
  'payments',
  'support',
] as const

export type RailItemId = (typeof RAIL_ITEM_IDS)[number]

/** The items that belong to a role's group, in the rail's order: what ?tab=roles opens the first of. */
export const ROLE_ITEM_IDS: ReadonlyArray<RailItemId> = ['admin', 'email', 'inbox', 'entry', 'review', 'clubs', 'events', 'club', 'announce', 'mail']

/** Whether a string names an item of the rail. */
export function isRailItemId(value: string | null | undefined): value is RailItemId {
  return !!value && (RAIL_ITEM_IDS as ReadonlyArray<string>).includes(value)
}

/**
 * The tabs of today (overview, roles, profile, security) and of before
 * decision 112 (OLD_TABS in dashboardTabs.ts), and the item each opens. The
 * roles tab opens the first role item the person has, which only the person
 * can say, so it is written 'first-role'.
 */
export const TAB_ITEMS: Readonly<Record<string, RailItemId | 'first-role'>> = {
  overview: 'home',
  roles: 'first-role',
  profile: 'profile',
  security: 'security',
  admin: 'admin',
  board: 'inbox',
  region: 'review',
  tournaments: 'events',
  club: 'club',
  mail: 'mail',
  membership: 'membership',
  registrations: 'registrations',
  family: 'family',
  support: 'support',
}

/**
 * Every "#" part ANCHOR_TABS in dashboardTabs.ts knows (and the role parts it
 * builds from ROLE_SECTIONS), and the item that holds it. A part that starts
 * with your-tools- is the Your tools card's, on Home (see itemForAnchor).
 */
export const ANCHOR_ITEMS: Readonly<Record<string, RailItemId>> = {
  'your-tools-heading': 'home',
  'your-tools-help': 'home',
  attention: 'home',
  membership: 'membership',
  registrations: 'registrations',
  profile: 'profile',
  email: 'profile',
  firstName: 'profile',
  lastName: 'profile',
  fullName: 'profile',
  emailChangePassword: 'profile',
  family: 'family',
  'child-name': 'family',
  security: 'security',
  currentPassword: 'security',
  newPassword: 'security',
  confirmNewPassword: 'security',
  support: 'support',
  'region-clubs': 'clubs',
  'board-photo-heading': 'entry',
  'board-entry-prompt-heading': 'entry',
  'newsletter-card-heading': 'email',
  'role-admin': 'admin',
  'role-board': 'inbox',
  'role-region': 'review',
  'role-tournaments': 'events',
  'role-club': 'club',
  'role-mail': 'mail',
}

const has = (table: object, key: string) => Object.prototype.hasOwnProperty.call(table, key)

/** Where a part opens when its item is not the person's: the Board part of a holder with no entry item opens the Board inbox, as the roles tab did. */
const ANCHOR_FALLBACK: Readonly<Partial<Record<RailItemId, RailItemId>>> = { entry: 'inbox' }

/** The item a "#" part of the address is on, or null for a part the page does not know. */
export function itemForAnchor(anchor: string): RailItemId | null {
  let name: string
  try {
    name = decodeURIComponent(anchor.replace(/^#/, ''))
  } catch {
    return null
  }
  if (has(ANCHOR_ITEMS, name)) return ANCHOR_ITEMS[name]
  if (name.startsWith('your-tools-')) return 'home'
  return null
}

/**
 * The item an address opens, given the items the person has in the rail's
 * order. A known "#" part wins; then ?tab=, which may name an item, a tab of
 * today or a tab of before; then Home.
 */
export function railItemFromAddress(search: string, hash: string, available: ReadonlyArray<RailItemId>): RailItemId {
  const byAnchor = hash ? itemForAnchor(hash) : null
  if (byAnchor && available.includes(byAnchor)) return byAnchor
  const fallback = byAnchor ? ANCHOR_FALLBACK[byAnchor] : undefined
  if (fallback && available.includes(fallback)) return fallback
  const asked = new URLSearchParams(search).get(TAB_PARAM)
  if (!asked) return 'home'
  if (isRailItemId(asked) && !has(TAB_ITEMS, asked) && available.includes(asked)) return asked
  if (has(TAB_ITEMS, asked)) {
    const mapped = TAB_ITEMS[asked]
    const item = mapped === 'first-role' ? available.find((id) => ROLE_ITEM_IDS.includes(id)) : mapped
    if (item && available.includes(item)) return item
    return 'home'
  }
  return 'home'
}

/**
 * The address's query for an item: every other parameter kept (such as
 * ?family=setup), the item named, and Home named by no tab at all.
 */
export function searchForItem(search: string, id: RailItemId): string {
  const params = new URLSearchParams(search)
  if (id === 'home') params.delete(TAB_PARAM)
  else params.set(TAB_PARAM, id)
  const text = params.toString()
  return text ? `?${text}` : ''
}
