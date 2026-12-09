// src/components/home/doorsData.ts
//
// The three doors and their links, shared by the band below the news and the
// hero's navy panels.
import { navEntry, type NavId } from '@/lib/nav'

export interface DoorLink { label: string; to: string; lands: string }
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
