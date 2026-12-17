// src/areas/glossary/words.ts
//
// The chess words the site uses, in plain English, written once so the glossary page and the links to it read the
// same. Short sentences, no names. The order is the order a parent meets the words in.

export interface GlossaryEntry {
  /** The word as the pages write it. */
  readonly term: string
  /** The anchor on /glossary, kept lowercase with dashes. */
  readonly id: string
  /** What it means, in a sentence or two. */
  readonly plain: string
}

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  { term: 'Rated', id: 'rated', plain: 'The games count toward an official US Chess rating. A rated event needs a US Chess membership.' },
  { term: 'Unrated', id: 'unrated', plain: 'The games do not change anyone’s rating. It is a good way to try a first tournament.' },
  { term: 'Sanctioned', id: 'sanctioned', plain: 'Approved by US Chess and run under its official rules, so the results can be rated.' },
  { term: 'Dual rated', id: 'dual-rated', plain: 'One event that counts toward two ratings at once: a regular rating and a quick rating.' },
  { term: 'Time control', id: 'time-control', plain: 'How much time each player gets. “60 minutes each, plus 30 seconds a move” means each player has 60 minutes for the whole game, and 30 seconds are added to their clock after every move.' },
  { term: 'Section', id: 'section', plain: 'The group you play in. Sections are set by grade, such as K-5, or by rating, so you play children or adults at your own level.' },
  { term: 'Bye', id: 'bye', plain: 'A round with no game. You can ask for one when you register if you will miss a round. Some byes are given when there is an odd number of players.' },
  { term: 'Partner event', id: 'partner-event', plain: 'A tournament run by another group. We list it to help you find it. You register on that group’s own site.' },
  { term: 'LCA hosted', id: 'lca-hosted', plain: 'A tournament run by the Louisiana Chess Association or one of its clubs. You register here.' },
  { term: 'External', id: 'external', plain: 'Run by someone else, not by LCA. Same meaning as a partner event.' },
  { term: 'Round', id: 'round', plain: 'One set of games. In a five-round tournament, each player plays five games, one in each round.' },
  { term: 'Swiss', id: 'swiss', plain: 'A way to pair players. Nobody is knocked out. Each round, you play someone with a similar score, so everyone plays every round.' },
  { term: 'Quad', id: 'quad', plain: 'A small section of four players of similar strength. Each player plays the other three, so everyone gets three games.' },
]

/** The anchor ids, for a link that names a word. */
export type GlossaryId = (typeof GLOSSARY_ENTRIES)[number]['id']
