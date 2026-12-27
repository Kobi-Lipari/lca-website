// src/areas/clubs/clubPeople.ts
//
// The plain parts of the keepers' panel for the people who run a club
// (decision 19, src/areas/clubs/components/ClubPeoplePanel.tsx): the shape
// of a person as the admin answers give them, the search's limits and the
// words a person reads. A component file exports only components, so these
// live here.
import { PEOPLE_HEADING } from '@domain/clubs/pageWords'

/** One of the people who run a club, as the admin answers give them: never an email. */
export interface ClubPerson {
  id: string
  member_id: string
  role: string
  full_name: string
}

/** The fewest letters the search looks up, as the server takes them. */
export const FIND_MIN = 2

/** How long the search waits after the last key before it looks a name up. */
export const FIND_WAIT_MS = 300

/** The longest role the server takes. */
export const ROLE_MAX = 60

/** The words of the panel that a person reads, in one place. */
export const PEOPLE_PANEL_WORDS = {
  heading: PEOPLE_HEADING,
  noRight: 'Being listed here does not let a person edit this page. The club\'s reps, the regional representative and LCA admins can.',
  noRep: 'This club has no rep yet.',
  intro: 'The people listed here show on the club\'s page with their role. Their email address is never shown on the club\'s page.',
  empty: 'No one is listed yet. Add the people who run this club, such as its president or its coach.',
  /** The empty state for a reader who changes nothing: its first sentence alone. */
  emptyViewOnly: 'No one is listed yet.',
  addHeading: 'Add a person',
  nameHint: 'Type at least two letters of their name, then choose them from the list.',
  chooseFirst: 'Choose a person from the list first. Type at least two letters of their name to find them.',
  roleFirst: 'Write their role, such as President.',
  noneFound: 'No member was found by that name.',
  allListed: 'Everyone found by that name already runs this club.',
} as const
