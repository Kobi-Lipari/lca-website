// src/components/layout/mastheadParts.ts
//
// What the home page's tucked masthead (src/components/layout/Masthead.tsx),
// the phone Menu sheet's two buttons and the colophon footer
// (src/components/layout/SiteFooter.tsx) say, as plain data and plain
// functions of the navigation model, so each is tested without drawing
// anything. Every address comes from src/lib/nav.ts by the entry's id, as
// the switches stand, so a link moves when a switch moves its page. The only
// words written here are the build spec's short labels for the entries the
// model words longer (Champions for State Champions, Board for Board &
// Regions, Bylaws for Bylaws & Rules, and Join for Join LCA).
import type { JoinSlot, NavId } from '@/lib/nav'
import { navEntry } from '@/lib/nav'
import { PAGES } from '@/lib/pageNames'

/** One link as the masthead or the footer draws it: its words, and where it goes. */
export interface PlacedLink {
  readonly id: NavId
  readonly label: string
  readonly href: string
}

/** The ruled line's links, in order, each an entry by id with the spec's label for it. About goes where the Menu sheet's About tile goes. */
const RULED: readonly { readonly id: NavId; readonly label: string }[] = [
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'clubs', label: 'Clubs' },
  { id: 'scholastic', label: 'Scholastic' },
  { id: 'news', label: 'News' },
  { id: 'stateChampions', label: PAGES.champions.name },
  { id: 'membership', label: 'Membership' },
  { id: 'about', label: 'About' },
]

/** The ruled line's links with an address, in order: Tournaments, Clubs, Scholastic, News, Champions, Membership and About. */
export function ruledLinks(): PlacedLink[] {
  return RULED.flatMap(({ id, label }) => {
    const entry = id === 'about' ? navEntry('aboutLca') : navEntry(id)
    return entry.href === null ? [] : [{ id, label, href: entry.href }]
  })
}

/**
 * The gold link that ends the ruled line, by the join slot: Join for a
 * visitor signed out and for someone signed in with no membership, Renew once
 * a membership has ended, and nothing for an active member.
 */
export function joinLink(slot: JoinSlot | NavId | undefined): PlacedLink | null {
  if (slot !== 'joinLca' && slot !== 'renew') return null
  const entry = navEntry(slot)
  if (entry.href === null) return null
  return { id: slot, label: slot === 'renew' ? 'Renew' : 'Join', href: entry.href }
}

/** The footer's one row of links, in order, with the spec's words: Donate is a button until the Give page exists, so its address may be null. */
const COLOPHON: readonly { readonly id: NavId; readonly label: string }[] = [
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'clubs', label: 'Clubs' },
  { id: 'scholastic', label: 'Scholastic' },
  { id: 'news', label: 'News' },
  { id: 'stateChampions', label: PAGES.champions.name },
  { id: 'membership', label: 'Membership' },
  { id: 'boardRegions', label: PAGES.board.name },
  { id: 'bylawsRules', label: PAGES.bylaws.name },
  { id: 'contact', label: 'Contact' },
  { id: 'donate', label: 'Donate' },
]

/** One entry of the footer's row: a link with an address, or Donate while it opens the dialog. */
export interface ColophonLink {
  readonly id: NavId
  readonly label: string
  /** Null for Donate while it has no page of its own. */
  readonly href: string | null
}

/** The footer's row: Tournaments, Clubs, Scholastic, News, Champions, Membership, Board, Bylaws, Contact and Donate. */
export function colophonLinks(): ColophonLink[] {
  return COLOPHON.flatMap(({ id, label }) => {
    const entry = navEntry(id)
    if (entry.href === null && entry.does !== 'donate-dialog') return []
    return [{ id, label, href: entry.href }]
  })
}

/** The small line under the Menu sheet's two buttons. */
export const SHEET_AFFILIATE_LINE = 'US Chess state affiliate · since 1915'

/** The sheet's two buttons, Donate in gold and Contact outlined, as entries by id. */
export const SHEET_BUTTONS = ['donate', 'contact'] as const satisfies readonly NavId[]

/** The footer's trust facts, in the order the navy footer shows them: the affiliate, then the community line. The colophon's italic line is made of them too. */
export const TRUST_FACTS = ['US Chess state affiliate', "Louisiana's chess community since 1915"] as const
