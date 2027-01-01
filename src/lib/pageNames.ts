// src/lib/pageNames.ts
//
// One name for every public page, and the words a search result shows for
// it. The name is the page's heading, its browser tab, its menu label and its
// breadcrumb, so a page is never called two things. The description is the
// one sentence under its tab title in a search result (a meta description):
// plain words, 120 to 160 characters, only what the page itself says, and
// never the same as another page's.
//
// Names are written in sentence case (docs/style/house-style.md, rule 1).
// The tab title is always "<name> | Louisiana Chess Association" (tabTitle).
// A page's breadcrumb follows one rule (pageTrail): Home, then the section
// the page belongs to when it belongs to one, then the page. A section's own
// page, and a page that is its own section, has Home and itself. The sign-in
// pages (log in, create account, forgot password) have no breadcrumb.
//
// The server reads this table too: each page's function under functions/
// (functions/utils/fixedPage.ts) writes the same title and description into
// the HTML it sends, with the canonical link at the page's address here, and
// functions/sitemap.xml.ts lists the pages. So this file imports nothing. A
// page added here needs its function file; test/unit/fixed-pages.test.ts says
// which is missing.
//
// test/unit/page-names.test.ts pins these rules.

export const SITE_NAME = 'Louisiana Chess Association'

/** The sections a page may sit under in its breadcrumb. */
export type PageSection = 'tournaments' | 'clubs' | 'about'

export interface PageInfo {
  /** The page's one name: heading, tab title, menu label and breadcrumb. */
  readonly name: string
  /** The page's address (the first one it answers to). */
  readonly path: string
  /** What a search result shows under the tab title. */
  readonly description: string
  /** The section whose name stands between Home and the page in its breadcrumb. */
  readonly section?: PageSection
  /** Pages that show no breadcrumb at all (the sign-in pages). */
  readonly noTrail?: true
  /** Pages that ask search engines not to list them, so the sitemap leaves them out. */
  readonly noIndex?: true
  /** The page that has taken this one's place, so the sitemap leaves it out; its address leads there. */
  readonly movedTo?: string
}

export const PAGES = {
  home: {
    name: 'Home',
    path: '/',
    description: 'Louisiana Chess Association: tournaments, affiliated clubs, membership, and chess across Louisiana.',
  },
  tournaments: {
    name: 'Tournaments',
    path: '/tournaments',
    description: 'Find LCA events and Gulf South regional chess tournaments in one place. Search by name or place and see the date, city and details of each event.',
  },
  clubs: {
    name: 'Clubs',
    path: '/clubs',
    description: 'Find a chess club in Louisiana. Clubs across the state host weekly meetings, lessons and local tournaments. Search by place or browse the map.',
  },
  champions: {
    name: 'State champions',
    path: '/champions',
    description: "Louisiana's state champions since 1915 and the scholastic section champions since 2009, listed with the titles they won. Browse by year.",
  },
  membership: {
    name: 'Membership',
    path: '/membership',
    description: 'Join the Louisiana Chess Association and support chess across the state. See the membership types and prices, what members get and how joining works.',
  },
  about: {
    name: 'About LCA',
    path: '/about',
    description: 'The Louisiana Chess Association is the official state chess organization for Louisiana, affiliated with US Chess. Read who we are and what we do.',
  },
  history: {
    name: 'Our history',
    path: '/history',
    description: "The Louisiana Chess Association's story by date, from 1909 to today: the founding, the state title, its presidents and the source of each date.",
    section: 'about',
  },
  longerHistory: {
    name: 'The longer history',
    path: '/history/longer',
    description: 'Every date we have found in Louisiana chess since 1838: early New Orleans clubs, visits by world champions, college matches and the state title.',
    section: 'about',
  },
  board: {
    name: 'Board and regions',
    path: '/about/board',
    description: 'Meet the volunteer officers and regional representatives who lead chess in Louisiana, and send a message to any of them through the site.',
    section: 'about',
  },
  bylaws: {
    name: 'Bylaws and rules',
    path: '/about/bylaws',
    description: 'Read the LCA bylaws and tournament rules, along with proposed amendments and the policy documents the board has posted for members.',
    section: 'about',
  },
  records: {
    name: 'Records',
    path: '/about/records',
    description: "The Louisiana Chess Association's records by year: meeting minutes, treasurer's reports and amendments, with the bylaws and rules in force today.",
    section: 'about',
  },
  minutes: {
    name: 'Minutes',
    path: '/about/minutes',
    description: "Read the minutes of LCA board meetings and the treasurer's reports, organized by year, as the board has posted them for members.",
    section: 'about',
    movedTo: '/about/records',
  },
  annualMeeting: {
    name: 'Annual meeting',
    path: '/meeting',
    description: 'The LCA annual meeting is held each year in early September. It is open to all members and anyone interested in chess in Louisiana.',
    section: 'about',
  },
  scholastic: {
    name: 'Scholastic',
    path: '/scholastic',
    description: 'Scholastic chess in Louisiana: tournaments, programs and resources for players in kindergarten through grade 12 and for the educators who support them.',
  },
  news: {
    name: 'News',
    path: '/news',
    description: 'The latest news from the Louisiana Chess Association, its clubs and the Louisiana chess community, with recent posts from the LCA Facebook page.',
  },
  contact: {
    name: 'Contact',
    path: '/contact',
    description: 'Contact the Louisiana Chess Association. Send a message to the board, an officer or a regional representative, or ask a general question.',
  },
  support: {
    name: 'Website help',
    path: '/support',
    description: 'Get help with the LCA website. Log in to ask the LCA team about your account, a membership or anything else on the site.',
  },
  sponsor: {
    name: 'Become a sponsor',
    path: '/sponsor',
    description: 'Support chess in Louisiana as a sponsor of the Louisiana Chess Association. See where your gift goes and the seven sponsorship levels, and talk with us.',
  },
  search: {
    name: 'Search',
    path: '/search',
    description: 'Search the Louisiana Chess Association website for tournaments, clubs, news and more, or go straight to one of the popular places below the box.',
    noIndex: true,
  },
  login: {
    name: 'Log in',
    path: '/login',
    description: 'Log in to your Louisiana Chess Association account to register for tournaments, manage your membership and view your history.',
    noTrail: true,
  },
  register: {
    name: 'Create account',
    path: '/register',
    description: 'Create a Louisiana Chess Association account to register for tournaments, manage your membership and connect with chess clubs across the state.',
    noTrail: true,
  },
  forgotPassword: {
    name: 'Forgot password',
    path: '/forgot-password',
    description: "Forgot your Louisiana Chess Association password? Enter your email address and we'll send you a link to choose a new one and get back in.",
    noTrail: true,
  },
  scanner: {
    name: 'Scoresheet scanner',
    path: '/scanner',
    description: 'Photograph a handwritten chess scoresheet and get the game back as moves you can replay and check. The scanner is for LCA members.',
    section: 'tournaments',
  },
  runTournament: {
    name: 'Run a tournament',
    path: '/run-a-tournament',
    description: 'How to get your chess event on the LCA calendar, so players across Louisiana can find it. List or sanction an event with the association.',
    section: 'tournaments',
  },
  suggestClub: {
    name: 'Suggest a club',
    path: '/clubs/suggest',
    description: 'Know a Louisiana chess club that is not in the directory, or want to start one? Tell the Louisiana Chess Association about it with one short form.',
    section: 'clubs',
  },
  results: {
    name: 'Results',
    path: '/results',
    description: 'Results of finished Louisiana Chess Association tournaments, newest first, with who won each section. Browse by year or see the state championships.',
  },
  glossary: {
    name: 'Chess words',
    path: '/glossary',
    description: 'Chess words in plain English: what the terms on Louisiana tournament and club pages mean, for new players, parents and anyone coming back to the game.',
  },
  join: {
    name: 'Pick a membership',
    path: '/join',
    description: 'Join the Louisiana Chess Association online. Pick a membership, see the price for a year and who it is for, then answer a few short questions.',
  },
  give: {
    name: 'Donate',
    path: '/give',
    description: 'Donate to Louisiana chess. Give an amount you choose to the Louisiana Chess Association, and see where the money goes and other ways to help.',
  },
} as const satisfies Record<string, PageInfo>

export type PageKey = keyof typeof PAGES

/** The words a section's step in a breadcrumb carries, and where it goes. */
export const SECTION_STEPS: Record<PageSection, { label: string; to: string }> = {
  tournaments: { label: PAGES.tournaments.name, to: PAGES.tournaments.path },
  clubs: { label: PAGES.clubs.name, to: PAGES.clubs.path },
  about: { label: PAGES.about.name, to: PAGES.about.path },
}

/** The browser tab's title for a page called `name`: "Tournaments | Louisiana Chess Association". */
export function tabTitle(name: string): string {
  return name ? `${name} | ${SITE_NAME}` : SITE_NAME
}

export interface PageTrailStep {
  label: string
  to?: string
}

/**
 * A page's breadcrumb, from the one rule: Home, the page's section if it has
 * one, then the page itself. `name` replaces the page's own name where the
 * page's heading is written by someone else (a club, a tournament). A page
 * with noTrail has none.
 */
export function pageTrail(key: PageKey, name?: string): readonly PageTrailStep[] | undefined {
  const page: PageInfo = PAGES[key]
  if (page.noTrail) return undefined
  const trail: PageTrailStep[] = [{ label: PAGES.home.name, to: '/' }]
  if (page.section) trail.push(SECTION_STEPS[page.section])
  trail.push({ label: name ?? page.name })
  return trail
}
