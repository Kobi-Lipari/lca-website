// src/components/home/doorsData.ts
//
// The three doors and their links, shared by the band below the news and the
// hero's navy panels.
import { isLive, navEntry, type NavId } from '@/lib/nav'

/** One link of a door. `lands` is the grey line the older band draws under the link; the new band draws none. */
export interface DoorLink { label: string; to: string; lands?: string }
export interface Door { id: string; title: string; note: string; links: DoorLink[] }

/** The doors: labels and addresses of the shared pages come from the navigation model. */
export function doors(): Door[] {
  const to = (id: NavId, fallback: string) => navEntry(id).href ?? fallback
  return [
    {
      id: 'play',
      title: 'I want to play',
      note: 'Find a game near you.',
      links: [
        { label: 'Find a tournament', to: to('tournaments', '/tournaments'), lands: 'Tournaments' },
        { label: 'Find a club', to: to('clubs', '/clubs'), lands: 'Clubs' },
        { label: 'Join LCA', to: to('joinLca', '/membership'), lands: 'Membership' },
      ],
    },
    {
      id: 'child',
      title: 'My child plays',
      note: 'Chess for students and families.',
      links: [
        { label: 'Scholastic tournaments', to: '/tournaments?type=scholastic', lands: 'Tournaments' },
        { label: 'Scholastic programs', to: to('scholastic', '/scholastic'), lands: 'Scholastic' },
        { label: 'Find a club', to: to('clubs', '/clubs'), lands: 'Clubs' },
      ],
    },
    {
      id: 'run',
      title: 'I run a club or tournament',
      note: 'Tools for organizers.',
      links: [
        { label: 'Run a tournament', to: to('myLca', '/dashboard'), lands: 'My LCA' },
        { label: 'List or update your club', to: to('listClub', '/contact?subject=club'), lands: 'Contact' },
        { label: 'Suggest a club', to: to('suggestClub', '/clubs/suggest'), lands: 'Clubs' },
      ],
    },
  ]
}

/**
 * The three doors of the Start here band behind homeDoorsV2, with the words of the spec. Every address comes
 * from the navigation model by id. `listClubTo` is where "List or update your club" goes for this visitor
 * (listClubTarget.ts): the club editor for a keeper, the contact form for everyone else.
 */
export function doorsV2(listClubTo?: string): Door[] {
  const at = (id: NavId) => navEntry(id).href ?? ''
  const scholasticTournaments = `${at('tournaments')}?type=scholastic`
  const run: DoorLink[] = [
    { label: 'Run a tournament', to: at('runTournament') },
    { label: 'List or update your club', to: listClubTo ?? at('listClub') },
    { label: 'Suggest a club', to: at('suggestClub') },
  ]
  return [
    {
      id: 'play',
      title: 'I want to play',
      note: 'Find a game near you, from club nights to rated weekends.',
      links: [
        { label: 'Find a tournament', to: at('tournaments') },
        { label: 'Find a club', to: at('clubs') },
        { label: 'Join LCA', to: at('joinLca') },
      ],
    },
    {
      id: 'child',
      title: 'My child plays',
      note: 'Chess for students and families, kindergarten through grade 12.',
      links: [
        { label: 'Scholastic tournaments', to: scholasticTournaments },
        { label: 'Scholastic programs', to: at('scholastic') },
        { label: 'Find a club', to: at('clubs') },
      ],
    },
    {
      id: 'run',
      title: 'I run a club or tournament',
      note: 'List events, update your club and reach new players.',
      // A link whose page is not live yet (Suggest a club waits for newClubs) is left out rather than sent nowhere.
      links: run.filter((l) => l.label !== 'Suggest a club' || isLive('suggestClub')),
    },
  ]
}
