// src/areas/clubs/previews.ts
//
// The plain code of the club editor's preview column
// (src/areas/clubs/components/SearchPreview.tsx, SharePreview.tsx,
// CardPreview.tsx and PageChecklist.tsx): a club's initials, whether it has a
// colour and a logo of its own, and the page's checklist. The previews are
// drawings of the club's own data, so nothing here reaches for another site:
// a logo is drawn only from the club's own stored path on this site, never
// from an address someone typed.

/**
 * The database's default colour (migration 0009), brand gold: a club that
 * still has it has not picked a colour of its own, and navy stands in for it,
 * as it does for a club with none.
 */
export const DEFAULT_CLUB_COLOR = '#c8a94a'

/** A colour as the save keeps one: a # and six hex digits. */
const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** The club's own colour, in lower case, or null when it has none or still has the default gold. */
export function ownColour(color: string | null | undefined): string | null {
  if (!color || !HEX_COLOR.test(color)) return null
  const lower = color.toLowerCase()
  return lower === DEFAULT_CLUB_COLOR ? null : lower
}

/**
 * A club's logo as the previews may draw it: the path the logo upload stores
 * on this site (`/api/clubs/:id/logo?v=...`), or null for none or for an
 * address on any other site.
 */
export function ownLogo(imageUrl: string | null | undefined): string | null {
  if (!imageUrl || !imageUrl.startsWith('/') || imageUrl.startsWith('//') || imageUrl.startsWith('/\\')) return null
  return imageUrl
}

/**
 * A club's initials, for the card a shared link shows when the club has no
 * logo. It lives with the new club page's plain code since WS09 step 21,
 * whose cover draws the same two letters, so the page's own chunk need not
 * take this file.
 */
export { clubInitials } from '@/areas/clubs/clubPage'

/** One line of the page's checklist: what it is and whether the page has it. */
export interface ChecklistItem {
  label: string
  done: boolean
}

/**
 * The page's checklist, in its order: the meeting's words, a pinned place,
 * the email for messages, a photo, a logo and a colour. The meeting's words
 * are "your words" only to the club's own rep (`own`), and the club's own to
 * anyone else. A photo is on the list only while the club's photos are on
 * (WS09 step 36): `photos` is how many the club has, or null with them off,
 * when the list is as it was.
 */
export function pageChecklist({
  statement, pinned, email, photos = null, logo, colour, own,
}: {
  statement: string; pinned: boolean; email: string; photos?: number | null; logo: string | null | undefined; colour: string | null | undefined; own: boolean
}): ChecklistItem[] {
  return [
    { label: own ? 'How the club meets, in your words' : 'How the club meets, in its own words', done: statement.trim() !== '' },
    { label: 'A place pinned on the map', done: pinned },
    { label: 'Email for messages', done: email.trim() !== '' },
    ...(photos === null ? [] : [{ label: 'A photo', done: photos > 0 }]),
    { label: 'Logo', done: ownLogo(logo) !== null },
    { label: 'Club color', done: ownColour(colour) !== null },
  ]
}
