// src/areas/clubs/suggestClub.ts
//
// What the page of Suggest a club and Start a club (WS09 step 30,
// src/pages/SuggestClubPage.tsx and SuggestClubForm.tsx) reads besides the
// rules of domain/clubs/newClub.ts: the words of the switch's question mark,
// and which side an address opens. Kept in a file of its own so each
// component file exports only components.
import type { ClubRequestKind } from '@domain/clubs/newClub'

/** What the switch's mark holds. */
export const SWITCH_HELP: ReadonlyArray<readonly [string, string]> = [
  ['Suggest a club', 'For a club that already meets and is not on the map yet.'],
  ['Start a club', 'For a club you would like to get going where you live.'],
] as const

/** The query that opens Start a club: /clubs/suggest?kind=start. Suggest a club is the address with none. */
export const START_QUERY = 'start'

/** Which side an address opens, by its kind query. */
export function kindOfQuery(value: string | null): ClubRequestKind {
  return value === START_QUERY ? 'start_club' : 'new_club'
}

/**
 * What happens once the form is sent, beside it with centeredForms on, in the words of CLUB_REQUEST_SENT: the server saves
 * it and emails whoever looks after the place (functions/utils/clubs/clubRequests.ts), and everything after that is a
 * person's step. No email goes to the sender by itself, so none is promised.
 */
export const NEXT_STEPS: Record<ClubRequestKind, readonly string[]> = {
  new_club: [
    'Your suggestion goes to the people at LCA who look after the clubs.',
    'LCA checks the details with you.',
    'Then the club goes on the map.',
  ],
  start_club: [
    'Your message goes to the people at LCA who look after the clubs.',
    'LCA checks with you about getting it started.',
  ],
}

/** Under the steps: the person's address is on the row its keeper reads, and on no public page. */
export const NEXT_NOTE = 'Only LCA sees your name and email. They are never shown on the site.'
