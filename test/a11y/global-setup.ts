// test/a11y/global-setup.ts
//
// Prepares everything the accessibility tests run on, from a clean checkout:
//
//   1. builds the site twice with `vite build --mode a11y`:
//        dist-a11y-on   VITE_FLAGS=newLook,themeHeritage,newNav,siteSearch,eventStrip,eventStripLive,liveMarker,newAbout,scanner2,aboutChampions,governanceTidy
//        dist-a11y-off  VITE_FLAGS=-newLook,-themeHeritage,-newNav,-mailOnePage,-mailRequestsTab
//      a11y-off is the site as it was before decision 117 turned the new
//      look, the heritage look and the new navigation on: the three written
//      on are turned off again, and nothing else changes.
//      homeV2, which the app ships on, is off in every accessibility build unless the build names it (src/lib/features.ts), so the
//      specs that read the site's chrome on / read the old home page, header and footer as they always did; the new home page, its
//      masthead and its colophon are read by the a11y-home build, which names homeV2, and the a11y-masthead build.
//      a11y-on turns on the new look, the heritage look and the five switches
//      of the new header, menus, footer, search and event strip, which show
//      only with the new look on as well (chromeOn in src/lib/nav.ts).
//      a11y-on also turns on scanner2 (WS15), so /scanner and the scanner's
//      pages are read with the new scanner; a11y-off keeps it off.
//      The mode is what lets src/lib/features.ts read VITE_FLAGS and what
//      adds the /__fixtures/:name page; every value the build reads is given
//      on the command line here, so a developer's own .env files never leak
//      in (vite gives the process environment priority over .env files).
//   2. deletes .wrangler/a11y and builds a fresh local database for each
//      server in a folder of its own inside it:
//        .wrangler/a11y/on   for the a11y-on server (port 8801)
//        .wrangler/a11y/off  for the a11y-off server (port 8802)
//      each with
//        wrangler d1 migrations apply lca-db --local --persist-to <folder>
//      then scripts/seed/fixtures.sql loaded into it. Only ever --local: this
//      never touches a remote database. The two servers once shared one
//      folder, and under the parallel workers that one SQLite file answered
//      "database is locked: SQLITE_BUSY" now and then, so a page's data
//      request failed and the page drew its empty state. With a file each,
//      the two wrangler processes never open the same database.
//
//   3. builds a third time, for the new club pages alone (WS09 step 24):
//        dist-a11y-clubs  the a11y-on build's switches and newClubs, nothing else
//      with its own database in .wrangler/a11y/clubs (port 8803), and makes
//      the folder its server runs from, .wrangler/a11y/clubs-server: a fresh
//      copy of functions/ in which the one line of
//      functions/utils/clubs/pages.ts that sets CLUB_PAGES_ON reads true,
//      with links to what the functions import from outside functions/ and
//      to what wrangler reads beside them (makeClubsServer). The tree's
//      constant stays false; only this server answers as with it set. The
//      setup stops with a plain error unless exactly that one line was found
//      and changed and the copy differs from functions/ by that line alone.
//      A11Y_VARIANTS stays the two builds every other reader means; the third
//      is A11Y_CLUBS_VARIANT, and A11Y_ALL_VARIANTS gives all three.
//
//   4. builds a fourth time, for the one Email page alone:
//        dist-a11y-email  the a11y-on build's switches, mailOnePage and mailRequestsTab, nothing else
//      with its own database in .wrangler/a11y/email (port 8804), served from the
//      tree's functions/ like the first two. The two switches are off in the app
//      itself; only this build turns them on.
//
//   (the live pages build, WS07):
//        dist-a11y-live   the a11y-on build's switches and newLive, nothing else
//      with its own database in .wrangler/a11y/live (port 8811), served from the tree's functions/.
//
// npm run test:a11y runs this, then Playwright, whose webServer entries in
// playwright.config.ts serve each build with `wrangler pages dev` on its own
// database built here. It runs before Playwright rather than as Playwright's
// globalSetup because Playwright starts its web servers before globalSetup,
// and the servers need the builds to exist. playwright.config.ts imports the
// folder names and ports from here, so the two cannot drift apart.
//
// Usage: node --no-warnings --experimental-strip-types test/a11y/global-setup.ts
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))

/**
 * The folder that holds the local databases. Each server's database is in a
 * folder of its own inside it (A11yVariant.persist), so that deleting this one
 * clears them all, and so that .gitignore's .wrangler/a11y/ covers them.
 */
export const A11Y_PERSIST = '.wrangler/a11y'

/** Where the seed comes from. */
export const SEED_FILE = 'scripts/seed/fixtures.sql'

/**
 * The browser builds' Supabase address, which refuses connections at once: nothing can sign in from the page. The
 * test servers check tokens with the fake sign-in service instead (test/a11y/fake-sign-in.ts), which refuses every one.
 */
export const FAKE_SUPABASE_URL = 'http://127.0.0.1:9'

export interface A11yVariant {
  /** The Playwright project name. */
  name: 'a11y-on' | 'a11y-off'
  /** The build folder, at the repository root. */
  dist: string
  /** The switches the build turns on, comma-separated; a name after a minus is turned off. */
  flags: string
  /** Where wrangler pages dev serves it. */
  port: number
  /** Each server needs its own inspector port, or the second one fails to start. */
  inspectorPort: number
  /**
   * The server's own local database folder (wrangler's --persist-to), inside
   * A11Y_PERSIST. No two servers share one, so neither ever waits on the
   * other's lock.
   */
  persist: string
  /** Set for the builds whose server runs from its own copy of functions/ with ORG_NEWS_ON set (A11Y_ORG_NEWS_SERVERS). */
  serveFrom?: string
}

/**
 * The a11y-off build's switches: the three decision 117 wrote on, turned off again, the one Email page's two
 * (mailOnePage and mailRequestsTab, on in the app since their switch-on change) and the About page's two (newAbout
 * and aboutChampions, on in the app since theirs), the new Tournaments page (newTournaments, on in the app since its
  * switch-on change), the page header photos (pageHeaderPhotos, on in the app since its switch-on) and the News page (newNews,
  * on in the app since its own change), so the build is
  * the site as it was with every redesign switch off, as its specs expect: today's header with Profile and its account
  * links, the governance pages with their side menu, the Tournaments page as it was (the single list with its calendar
  * block), every page header without its hall photo, and the old Admin (adminHome).
  */
 export const A11Y_OFF_FLAGS = '-newLook,-themeHeritage,-newNav,-mailOnePage,-mailRequestsTab,-newAbout,-aboutChampions,-newTournaments,-pageHeaderPhotos,-adminHome,-newNews'

export const A11Y_VARIANTS: readonly A11yVariant[] = [
  { name: 'a11y-on', dist: 'dist-a11y-on', flags: 'newLook,themeHeritage,newNav,siteSearch,eventStrip,eventStripLive,liveMarker,newAbout,scanner2,aboutChampions,governanceTidy,orgNews', port: 8801, inspectorPort: 9231, persist: `${A11Y_PERSIST}/on`, serveFrom: `${A11Y_PERSIST}/org-news-on-server` },
  { name: 'a11y-off', dist: 'dist-a11y-off', flags: A11Y_OFF_FLAGS, port: 8802, inspectorPort: 9232, persist: `${A11Y_PERSIST}/off` },
]

/** The a11y-on build's switches, read from its own entry, so the clubs build cannot drift from it. */
function a11yOnFlags(): string {
  const on = A11Y_VARIANTS.find((v) => v.name === 'a11y-on')
  if (!on || !on.flags) throw new Error('[a11y setup] the a11y-on build has no switches to build the clubs build from.')
  return on.flags
}

/** The folder the clubs build's server runs from: a copy of functions/, made afresh by every setup run. */
export const A11Y_CLUBS_SERVER = `${A11Y_PERSIST}/clubs-server`

/**
 * The clubs build: a variant of its own type, so that A11yVariant, which the
 * readers of the two builds take their names from, stays the two names.
 */
export interface A11yClubsVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-clubs'
  /** The folder the server runs from, inside A11Y_PERSIST: its copy of functions/ (makeClubsServer). */
  serveFrom: string
}

/** Any of the builds. */
export type AnyA11yVariant = A11yVariant | A11yClubsVariant | A11yEmailVariant | A11yHomeVariant | A11ySealVariant | A11yScholasticVariant | A11yNewsVariant | A11yLiveVariant | A11yTournamentsVariant | A11yFollowsVariant | A11yMembershipVariant | A11yMastheadVariant | A11yNavyVariant

/**
 * The third build, for the new club pages alone: the a11y-on build's seven
 * switches and newClubs, nothing else, on its own port, inspector port and
 * database, served from A11Y_CLUBS_SERVER. Only the clubs pages' own spec
 * files (test/a11y/clubs-*.spec.ts) run on it. It is not in A11Y_VARIANTS,
 * which every reader that means the two builds goes on reading.
 */
export const A11Y_CLUBS_VARIANT: A11yClubsVariant = {
  name: 'a11y-clubs',
  dist: 'dist-a11y-clubs',
  // The two clubs switches that ship on are named too, so the specs that read the build's own list know the page draws them (test/a11y/listFirst.ts).
  flags: `${a11yOnFlags()},newClubs,clubsStickyMap,clubsListFirst`,
  port: 8803,
  inspectorPort: 9233,
  persist: `${A11Y_PERSIST}/clubs`,
  serveFrom: A11Y_CLUBS_SERVER,
}

/**
 * The email build: a variant of its own type, for the same reason as the clubs build's. Its server runs from the tree's
 * functions/ as the first two do, since the Email page's switches are the page's alone.
 */
export interface A11yEmailVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-email'
}

/**
 * The fourth build, for the one Email page alone: the a11y-on build's seven switches and mailOnePage and
 * mailRequestsTab, nothing else (mailAsk, the Requests tab's other half, ships on in the tree), on its own port,
 * inspector port and database. Only the Email page's own spec files (test/a11y/email-*.spec.ts) run on it. The two
 * switches stay off in the app itself; only this build turns them on.
 */
export const A11Y_EMAIL_VARIANT: A11yEmailVariant = {
  name: 'a11y-email',
  dist: 'dist-a11y-email',
  flags: `${a11yOnFlags()},mailOnePage,mailRequestsTab`,
  port: 8804,
  inspectorPort: 9234,
  persist: `${A11Y_PERSIST}/email`,
}

/** The home build's type, apart from A11yVariant for the same reason as the email build's. */
export interface A11yHomeVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-home'
}

/**
 * The fifth build, for the new home page alone: the a11y-on build's seven switches, newHome, homeV2 and sitePhotos, nothing else, on its own
 * port, inspector port and database, served from the tree's functions/. Only test/a11y/home-new.spec.ts, home-v2.spec.ts and
 * home-site-photo.spec.ts run on it. newHome ships on in the app itself, so this build's flag changes nothing; it is kept so the build
 * stays named for the page. sitePhotos is off in the app, and on here so the home top can draw a photo an admin chose (the server's own
 * twin stays off, so the page's request for the photos answers 404 and the built-in photo is drawn, as the other home specs expect).
 */
export const A11Y_HOME_VARIANT: A11yHomeVariant = {
  name: 'a11y-home',
  dist: 'dist-a11y-home',
  flags: `${a11yOnFlags()},newHome,homeV2,sitePhotos`,
  port: 8805,
  inspectorPort: 9235,
  persist: `${A11Y_PERSIST}/home`,
}


/** The Seal Left header builds' type, apart from A11yVariant for the same reason as the clubs build's. */
export interface A11ySealVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-seal' | 'a11y-seal-event'
}

/**
 * The sixth build, for the Seal Left page header (decision 127) alone: the a11y-on build's switches and pageHeaderSeal,
 * nothing else, on its own port, inspector port and database. Only the header's own spec files (test/a11y/seal-*.spec.ts)
 * run on it. The switch stays off in the app itself; only this build turns it on.
 */
export const A11Y_SEAL_VARIANT: A11ySealVariant = {
  name: 'a11y-seal',
  dist: 'dist-a11y-seal',
  flags: `${a11yOnFlags()},pageHeaderSeal`,
  port: 8807,
  inspectorPort: 9237,
  persist: `${A11Y_PERSIST}/seal`,
  serveFrom: `${A11Y_PERSIST}/org-news-seal-server`,
}

/** The seventh build: the sixth's switches and newEventPage, so the new event page's band wears the seal too. Same spec files. */
export const A11Y_SEAL_EVENT_VARIANT: A11ySealVariant = {
  name: 'a11y-seal-event',
  dist: 'dist-a11y-seal-event',
  flags: `${a11yOnFlags()},pageHeaderSeal,newEventPage`,
  port: 8808,
  inspectorPort: 9238,
  persist: `${A11Y_PERSIST}/seal-event`,
}

/** The Scholastic build's type, apart from A11yVariant for the same reason as the email build's. */
export interface A11yScholasticVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-scholastic'
}

/**
 * The ninth build, for the new Scholastic page and its look alone: the a11y-on build's seven switches, newScholastic and
 * themeScholastic, nothing else, on its own port, inspector port and database, served from the tree's functions/. Only
 * test/a11y/scholastic-*.spec.ts runs on it. The two switches stay
 * off in the app itself; only this build turns them on.
 */
export const A11Y_SCHOLASTIC_VARIANT: A11yScholasticVariant = {
  name: 'a11y-scholastic',
  dist: 'dist-a11y-scholastic',
  flags: `${a11yOnFlags()},newScholastic,themeScholastic`,
  port: 8809,
  inspectorPort: 9239,
  persist: `${A11Y_PERSIST}/scholastic`,
}

/** The News build's type, apart from A11yVariant for the same reason as the clubs build's. */
export interface A11yNewsVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-news'
  /** Seed files loaded after SEED_FILE into this build's database alone. */
  extraSeeds: readonly string[]
}

/**
 * The tenth build, for the new News page and the results index alone: the a11y-on build's switches and newNews (which is on
 * in the app now, so naming it changes nothing and keeps the build's list as it was), on its own port, inspector port and
 * database, served from the tree's functions/. The News pages' own spec files (test/a11y/news-*.spec.ts) run on it, and so
 * do the rows of test/a11y/scopes.spec.ts's matrix that name it. It is a build of its own for its database, which holds
 * scripts/seed/news-fixtures.sql after the shared seed.
 */
export const A11Y_NEWS_VARIANT: A11yNewsVariant = {
  name: 'a11y-news',
  dist: 'dist-a11y-news',
  flags: `${a11yOnFlags()},newNews`,
  port: 8810,
  inspectorPort: 9240,
  persist: `${A11Y_PERSIST}/news`,
  serveFrom: `${A11Y_PERSIST}/org-news-news-server`,
  extraSeeds: ['scripts/seed/news-fixtures.sql'],
}

/** The new Tournaments page's build type, apart from A11yVariant for the same reason as the clubs build's. */
export interface A11yTournamentsVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-tournaments'
}

/**
 * The twelfth build, for the new Tournaments page and its partner pages (WS04): the a11y-on build's switches and
 * newTournaments, nothing else, on its own port, inspector port and database, served from the tree's functions/. Only
 * test/a11y/tournaments-new.spec.ts, and the pages of scopes.spec.ts that name this build, run on it. newTournaments
 * stays off in the app itself; only this build turns it on.
 */
export const A11Y_TOURNAMENTS_VARIANT: A11yTournamentsVariant = {
  name: 'a11y-tournaments',
  dist: 'dist-a11y-tournaments',
  flags: `${a11yOnFlags()},newTournaments`,
  port: 8812,
  inspectorPort: 9242,
  persist: `${A11Y_PERSIST}/tournaments`,
}

/** The live pages build's type, apart from A11yVariant for the same reason as the clubs build's. */
export interface A11yLiveVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-live'
}

/**
 * The build for the live pages alone (WS07): the a11y-on build's switches and newLive, nothing else, on its own
 * port, inspector port and database, served from the tree's functions/. Only the live pages' own spec files
 * (test/a11y/live-*.spec.ts and hall-tv.spec.ts) run on it. newLive stays off in the app itself; only this build turns it on.
 */
export const A11Y_LIVE_VARIANT: A11yLiveVariant = {
  name: 'a11y-live',
  dist: 'dist-a11y-live',
  flags: `${a11yOnFlags()},newLive,hallTvPolish`,
  port: 8811,
  inspectorPort: 9241,
  persist: `${A11Y_PERSIST}/live`,
}

/** The follow star's build's type, apart from A11yVariant for the same reason as the email build's. */
export interface A11yFollowsVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-follows'
}

/**
 * The build for the follow star (WS07) alone: the a11y-on build's seven switches and followerAlerts, nothing
 * else, on its own port, inspector port and database, served from the tree's functions/. Only
 * test/a11y/follows-*.spec.ts runs on it. The switch stays off in the app itself; only this build turns it on.
 */
export const A11Y_FOLLOWS_VARIANT: A11yFollowsVariant = {
  name: 'a11y-follows',
  dist: 'dist-a11y-follows',
  flags: `${a11yOnFlags()},followerAlerts`,
  port: 8813,
  inspectorPort: 9243,
  persist: `${A11Y_PERSIST}/follows`,
}

/** The Membership and Give build's type, apart from A11yVariant for the same reason as the clubs build's. */
export interface A11yMembershipVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-membership'
}

/**
 * The build for the new Membership page and the Give pages alone (WS12): the a11y-on build's switches,
 * newMembership and joinPath (the guided join and renew path its Join leads into), nothing else, on its own port, inspector port and database, served from the tree's functions/. Only
 * test/a11y/give-membership-*.spec.ts runs on it. newMembership stays off in the app itself; only this build turns it
 * on. It is a build of its own, and not a switch added to a11y-on, since newMembership changes /membership, which
 * test/a11y/scopes.spec.ts and test/a11y/baseline.json read with it off.
 */
export const A11Y_MEMBERSHIP_VARIANT: A11yMembershipVariant = {
  name: 'a11y-membership',
  dist: 'dist-a11y-membership',
  flags: `${a11yOnFlags()},newMembership,joinPath`,
  port: 8814,
  inspectorPort: 9244,
  persist: `${A11Y_PERSIST}/membership`,
}

/** The tucked masthead build's type, apart from A11yVariant for the same reason as the clubs build's. */
export interface A11yMastheadVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-masthead'
}

/**
 * The build for the home page's tucked masthead, the phone Menu sheet's two buttons and the colophon footer alone: the
 * a11y-on build's switches, mastheadTucked, footerColophon and donatePresets (the Donate dialog with amount buttons, read by masthead-donate.spec.ts), nothing else, on its own port, inspector port and
 * database, served from the tree's functions/. Only test/a11y/masthead-*.spec.ts runs on it. The two switches are the
 * new homepage's own: homeV2 turns them on with the rest of its parts, so every build draws them on the home page, and
 * only the home page (the masthead on /, the colophon on /; every other page keeps the bar and the new footer). This
 * build names them anyway, so it still holds them if homeV2 is taken off.
 */
export const A11Y_MASTHEAD_VARIANT: A11yMastheadVariant = {
  name: 'a11y-masthead',
  dist: 'dist-a11y-masthead',
  flags: `${a11yOnFlags()},mastheadTucked,footerColophon,donatePresets`,
  port: 8830,
  inspectorPort: 9260,
  persist: `${A11Y_PERSIST}/masthead`,
}

/** The navy header and phone tab bar build's type, apart from A11yVariant for the same reason as the clubs build's. */
export interface A11yNavyVariant extends Omit<A11yVariant, 'name'> {
  name: 'a11y-navy'
}

/**
 * The build for the navy header's row of sections and the phone's tab bar with Home alone (W01 and W07 of the visual
 * review): the a11y-on build's switches, navyFamily (which every other build holds off, so the specs keep reading the
 * header they were written for; the app ships it on) and tabBarHome, nothing else, on its own port, inspector port and
 * database, served from the tree's functions/. Only test/a11y/navy-*.spec.ts runs on it.
 */
export const A11Y_NAVY_VARIANT: A11yNavyVariant = {
  name: 'a11y-navy',
  dist: 'dist-a11y-navy',
  // headerNoChampions ships on, and is named so the navy header's specs read the bar without a champions link (navy-header-no-champions.spec.ts).
  flags: `${a11yOnFlags()},navyFamily,tabBarHome,headerNoChampions`,
  port: 8831,
  inspectorPort: 9261,
  persist: `${A11Y_PERSIST}/navy`,
}

/** All fifteen builds: the two, the clubs build, the email build, the home build, the two Seal Left builds, the Scholastic build, the tournaments build, the News build, the live pages build, the follow star's build, then the Membership and Give build, then the tucked masthead build, then the navy header and tab bar build. The setup's loops and playwright.config.ts's projects and servers read this. */
export const A11Y_ALL_VARIANTS: readonly AnyA11yVariant[] = [...A11Y_VARIANTS, A11Y_CLUBS_VARIANT, A11Y_EMAIL_VARIANT, A11Y_HOME_VARIANT, A11Y_SEAL_VARIANT, A11Y_SEAL_EVENT_VARIANT, A11Y_SCHOLASTIC_VARIANT, A11Y_TOURNAMENTS_VARIANT, A11Y_NEWS_VARIANT, A11Y_LIVE_VARIANT, A11Y_FOLLOWS_VARIANT, A11Y_MEMBERSHIP_VARIANT, A11Y_MASTHEAD_VARIANT, A11Y_NAVY_VARIANT]

/** The environment every wrangler command here runs with. */
export const WRANGLER_ENV = { WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: process.env.CI ?? '1' }

/** The fake settings the two servers run with. Fake values only. */
export const A11Y_VARS_FILE = '.dev.vars.a11y'

/**
 * Secrets the functions read that the a11y servers must hold empty. Each is
 * passed to wrangler as an empty binding (-b NAME=), which overrides any value
 * a developer keeps in .dev.vars, .env or their shell, so no test server ever
 * holds a key that could charge a card, send mail, read the Facebook page or
 * call the scanning service. With an empty key every such call is refused,
 * but not every function stops before calling out: the Facebook feed and the
 * scanner check for a missing key first, while createCheckoutSession, and the
 * Resend helpers while Resend sends, still send their request to
 * api.stripe.com or api.resend.com (with no key, so it is refused there).
 * Those requests run in the worker, where page.route cannot stop them.
 * Amazon SES's transport stops before any request when its keys are empty.
 * test/unit/browser-test-wiring.test.ts checks that every setting the
 * functions read is either here, in .dev.vars.a11y, or a database or storage
 * binding.
 */
export const A11Y_EMPTY_SECRETS = [
  'STRIPE_SECRET_KEY',
  'RESEND_API_KEY',
  'FACEBOOK_PAGE_TOKEN',
  'FACEBOOK_PAGE_ID',
  // Instagram's own key and account, bound empty, so the Instagram feed answers an empty list and asks nothing.
  'INSTAGRAM_ACCESS_TOKEN',
  'INSTAGRAM_ACCOUNT_ID',
  'ANTHROPIC_API_KEY',
  // The keys of the links in optional email: with none, as on the Preview environment, no link is signed and every link
  // answers that it isn't working.
  'MAIL_LINK_SECRET',
  'MAIL_LINK_SECRET_PREVIOUS',
  'SES_ACCESS_KEY_ID',
  'SES_SECRET_ACCESS_KEY',
  'SES_SNS_TOPIC_ARN',
  // The spam check's two keys, each bound empty for the local server, as on the Preview environment until set, so
  // a form that checks refuses in words. This list reaches the server alone; the page's own key is emptied for the
  // browser builds by buildVariant below.
  'TURNSTILE_SECRET_KEY',
  'VITE_TURNSTILE_SITE_KEY',
  // The secret of the expiring tokens in links: with none, as on the Preview environment until it is set, no token is made.
  'SIGNING_SECRET',
  'SIGNING_SECRET_PREVIOUS',
] as const

/**
 * The settings for `wrangler pages dev`, as command-line arguments:
 *
 * - one `-b NAME=value` per line of .dev.vars.a11y, which overrides the
 *   production values in wrangler.toml's [vars];
 * - one empty `-b NAME=` per name in A11Y_EMPTY_SECRETS.
 *
 * `wrangler pages dev` (4.112) still reads a developer's .dev.vars even when
 * --env-file is given, so that flag is not used: a -b binding overrides every
 * other source, which is what keeps a real key out of the servers. Only plain
 * NAME=value lines are allowed in the file, so nothing in it can change the
 * command.
 */
export function a11yServerArgs(text = readFileSync(join(ROOT, A11Y_VARS_FILE), 'utf8')): string[] {
  const args: string[] = []
  const named = new Set<string>()
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    if (!/^[A-Z][A-Z0-9_]*=[A-Za-z0-9._:/@-]*$/.test(line)) {
      throw new Error(`${A11Y_VARS_FILE} has a line that is not a plain NAME=value: "${line}"`)
    }
    const name = line.slice(0, line.indexOf('='))
    if ((A11Y_EMPTY_SECRETS as readonly string[]).includes(name)) {
      throw new Error(`${A11Y_VARS_FILE} sets ${name}, which the a11y servers must hold empty.`)
    }
    named.add(name)
    args.push('-b', line)
  }
  for (const name of A11Y_EMPTY_SECRETS) if (!named.has(name)) args.push('-b', `${name}=`)
  return args
}

/**
 * The environment the two servers run with. CLOUDFLARE_INCLUDE_PROCESS_ENV is
 * forced off so wrangler never copies a key from the developer's shell into
 * the functions. CLOUDFLARE_CF_FETCH_ENABLED is off so the local server never
 * fetches its file of request details from Cloudflare, nor fetches it again
 * when it goes stale; the local server (miniflare) reads that name.
 */
export const A11Y_SERVER_ENV = { ...WRANGLER_ENV, CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false' }

/**
 * Runs one step with node. With `quiet`, its output is shown only when it
 * fails (wrangler d1 execute prints a JSON result for every statement).
 */
function run(label: string, args: string[], env: Record<string, string> = {}, quiet = false): void {
  const started = Date.now()
  console.log(`[a11y setup] ${label}`)
  const result = spawnSync(process.execPath, args, {
    cwd: ROOT,
    stdio: quiet ? 'pipe' : 'inherit',
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
  if (result.status !== 0) {
    if (quiet) console.error(`${result.stdout ?? ''}${result.stderr ?? ''}`)
    throw new Error(`[a11y setup] ${label} failed (exit ${result.status ?? result.signal}).`)
  }
  console.log(`[a11y setup] ${label}: done in ${((Date.now() - started) / 1000).toFixed(1)} s`)
}

const VITE = join(ROOT, 'node_modules/vite/bin/vite.js')
const WRANGLER = join(ROOT, 'node_modules/wrangler/bin/wrangler.js')

/** Builds one variant into its own folder. */
export function buildVariant(variant: AnyA11yVariant): void {
  run(
    `build ${variant.dist} (VITE_FLAGS=${variant.flags || 'none'})`,
    [VITE, 'build', '--mode', 'a11y', '--outDir', variant.dist, '--emptyOutDir', '--logLevel', 'warn'],
    {
      NODE_ENV: 'production',
      VITE_FLAGS: variant.flags,
      VITE_SUPABASE_URL: FAKE_SUPABASE_URL,
      VITE_SUPABASE_ANON_KEY: 'fake-anon-key-for-a11y-tests',
      // Empty on purpose: the clubs map shows its "no key" message instead of
      // loading Google Maps.
      VITE_GOOGLE_MAPS_API_KEY: '',
      VITE_FORMSPREE_FORM_ID: '',
      // Empty on purpose: no env file on the machine can put a spam check
      // key into a browser build, so no form loads the provider's script.
      VITE_TURNSTILE_SITE_KEY: '',
      VITE_SITE_URL: `http://127.0.0.1:${variant.port}`,
    },
  )
}

/**
 * Deletes one server's database folder and builds the seeded database in it:
 * the same migrations and the same seed for every server.
 */
export function buildDatabase(variant: AnyA11yVariant): void {
  if (!variant.persist.startsWith(`${A11Y_PERSIST}/`)) {
    throw new Error(`[a11y setup] ${variant.persist} is not inside ${A11Y_PERSIST}.`)
  }
  rmSync(join(ROOT, variant.persist), { recursive: true, force: true })
  run(
    `apply migrations to the local a11y database in ${variant.persist}`,
    [WRANGLER, 'd1', 'migrations', 'apply', 'lca-db', '--local', '--persist-to', variant.persist],
    WRANGLER_ENV,
  )
  run(
    `load ${SEED_FILE} into ${variant.persist}`,
    [WRANGLER, 'd1', 'execute', 'lca-db', '--local', '--persist-to', variant.persist, `--file=${SEED_FILE}`, '--yes'],
    WRANGLER_ENV,
    true,
  )
  // A build that reads rows the shared seed does not hold loads its own file after it (the News build's).
  for (const extra of 'extraSeeds' in variant ? variant.extraSeeds : []) {
    run(
      `load ${extra} into ${variant.persist}`,
      [WRANGLER, 'd1', 'execute', 'lca-db', '--local', '--persist-to', variant.persist, `--file=${extra}`, '--yes'],
      WRANGLER_ENV,
      true,
    )
  }
}

/** The one file of functions/ the clubs server's copy changes, by its path inside functions/. */
export const CLUB_PAGES_FILE = 'utils/clubs/pages.ts'

/** The line of that file the copy changes, as the tree holds it, and as the copy holds it. */
export const CLUB_PAGES_LINE = { tree: 'export const CLUB_PAGES_ON = false', copy: 'export const CLUB_PAGES_ON = true' } as const

/**
 * What the clubs server's folder reaches in the repository by a link rather
 * than a copy: the folders outside functions/ the functions import from
 * (domain/, and src/ for one import of types alone), the installed packages,
 * and the two files wrangler reads beside functions/ (wrangler.toml, for the
 * database and storage bindings, and package.json). wrangler compiles and
 * serves through the links, so nothing else is copied.
 */
export const A11Y_CLUBS_LINKS = ['domain', 'src', 'node_modules', 'wrangler.toml', 'package.json'] as const

/** Every file under a folder, by its path inside it with / between parts, in order. Refuses a link, which a copy would follow. */
function filesUnder(dir: string, inside = ''): string[] {
  const out: string[] = []
  for (const entry of readdirSync(join(dir, inside), { withFileTypes: true })) {
    const path = inside ? `${inside}/${entry.name}` : entry.name
    if (entry.isSymbolicLink()) throw new Error(`[a11y setup] ${path} in ${dir} is a link; functions/ must hold files only.`)
    if (entry.isDirectory()) out.push(...filesUnder(dir, path))
    else out.push(path)
  }
  return out.sort()
}

/**
 * Whether the tree's file holds the CLUB_PAGES_ON line unset, so the copy
 * sets it, or already set, as it will once the club pages ship on, so the
 * copy is the tree's unchanged. Each form counts only as a whole line.
 * Throws for any other state: the line in neither form, in both, or in one
 * form more than once.
 */
export function clubPagesLineSet(text: string): boolean {
  const lines = text.split('\n')
  const unset = lines.filter((line) => line === CLUB_PAGES_LINE.tree).length
  const set = lines.filter((line) => line === CLUB_PAGES_LINE.copy).length
  if (unset === 1 && set === 0) return false
  if (unset === 0 && set === 1) return true
  const stop = 'so the clubs server cannot be made. Stopping.'
  if (set === 0) throw new Error(`[a11y setup] functions/${CLUB_PAGES_FILE} holds the line "${CLUB_PAGES_LINE.tree}" ${unset} times, not once, ${stop}`)
  if (unset === 0) throw new Error(`[a11y setup] functions/${CLUB_PAGES_FILE} holds the line "${CLUB_PAGES_LINE.copy}" ${set} times, not once, ${stop}`)
  throw new Error(
    `[a11y setup] functions/${CLUB_PAGES_FILE} holds the line "${CLUB_PAGES_LINE.tree}" ${unset} times and the line "${CLUB_PAGES_LINE.copy}" ${set} times, not one of them once, ${stop}`,
  )
}

/**
 * The file's text with the one CLUB_PAGES_ON line set: changed when the tree
 * holds it unset, and as it is when the tree already holds it set. Throws
 * for any other state, as clubPagesLineSet says.
 */
export function setClubPagesLine(text: string): string {
  if (clubPagesLineSet(text)) return text
  const lines = text.split('\n')
  lines[lines.indexOf(CLUB_PAGES_LINE.tree)] = CLUB_PAGES_LINE.copy
  return lines.join('\n')
}

/**
 * How the copy differs from the tree's functions/ other than by the one
 * line: a file one has and the other has not, a file whose bytes differ, or
 * in CLUB_PAGES_FILE any line but that one. When the tree's CLUB_PAGES_FILE
 * already holds the line set (and not unset), the copy must differ from the
 * tree in nothing at all. An empty list is the copy as it must be.
 */
export function copyDifferences(treeDir: string, copyDir: string): string[] {
  const problems: string[] = []
  const tree = filesUnder(treeDir)
  const copy = filesUnder(copyDir)
  for (const path of tree) if (!copy.includes(path)) problems.push(`${path} is missing from the copy`)
  for (const path of copy) if (!tree.includes(path)) problems.push(`${path} is in the copy and not in functions/`)
  for (const path of tree.filter((p) => copy.includes(p))) {
    const a = readFileSync(join(treeDir, path))
    const b = readFileSync(join(copyDir, path))
    if (path !== CLUB_PAGES_FILE) {
      if (!a.equals(b)) problems.push(`${path} differs`)
      continue
    }
    const before = a.toString('utf8').split('\n')
    const after = b.toString('utf8').split('\n')
    if (before.length !== after.length) {
      problems.push(`${path} has ${after.length} lines in the copy and ${before.length} in functions/`)
      continue
    }
    const changed = before.flatMap((line, i) => (line !== after[i] ? [i] : []))
    const alreadySet = before.filter((line) => line === CLUB_PAGES_LINE.copy).length === 1 && !before.includes(CLUB_PAGES_LINE.tree)
    if (alreadySet) {
      if (!a.equals(b)) problems.push(`${path} differs in ${changed.length} lines, though functions/ already holds the CLUB_PAGES_ON line set`)
      continue
    }
    const one = changed.length === 1 && before[changed[0]] === CLUB_PAGES_LINE.tree && after[changed[0]] === CLUB_PAGES_LINE.copy
    if (!one) problems.push(`${path} differs in ${changed.length} lines, not in the one CLUB_PAGES_ON line alone`)
  }
  return problems
}

/** The names at the repository root that the copy's relative imports reach outside functions/. */
export function reachedOutside(folder: string): string[] {
  const reached = new Set<string>()
  for (const path of filesUnder(join(folder, 'functions'))) {
    if (!/\.[cm]?[jt]sx?$/.test(path)) continue
    const file = join(folder, 'functions', path)
    for (const m of readFileSync(file, 'utf8').matchAll(/\bfrom\s+['"](\.{1,2}\/[^'"]+)['"]|\bimport\s*\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      const top = relative(folder, resolve(dirname(file), m[1] ?? m[2])).split(sep)[0]
      if (top !== 'functions') reached.add(top)
    }
  }
  return [...reached].sort()
}

/**
 * Makes the folder the clubs build's server runs from, afresh: a copy of
 * functions/ with the one CLUB_PAGES_ON line set, and a link to each of
 * A11Y_CLUBS_LINKS. Stops with a plain error unless exactly that one line
 * was found and changed, the copy differs from functions/ by that line
 * alone, and every folder the functions import from outside functions/ is
 * linked. Once the tree itself holds the line set, the copy is the tree's
 * unchanged and must differ from it in nothing. The tree's functions/ is
 * only read.
 */
export function makeClubsServer(): void {
  if (!A11Y_CLUBS_SERVER.startsWith(`${A11Y_PERSIST}/`)) throw new Error(`[a11y setup] ${A11Y_CLUBS_SERVER} is not inside ${A11Y_PERSIST}.`)
  const started = Date.now()
  const folder = join(ROOT, A11Y_CLUBS_SERVER)
  console.log(`[a11y setup] make ${A11Y_CLUBS_SERVER}: functions/ copied with CLUB_PAGES_ON set`)
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  cpSync(join(ROOT, 'functions'), join(folder, 'functions'), { recursive: true })
  const file = join(folder, 'functions', CLUB_PAGES_FILE)
  writeFileSync(file, setClubPagesLine(readFileSync(file, 'utf8')))
  const problems = copyDifferences(join(ROOT, 'functions'), join(folder, 'functions'))
  if (problems.length > 0) throw new Error(`[a11y setup] the copy of functions/ in ${A11Y_CLUBS_SERVER} is not the tree's with one line set: ${problems.join('; ')}. Stopping.`)
  const unlinked = reachedOutside(folder).filter((name) => !(A11Y_CLUBS_LINKS as readonly string[]).includes(name))
  if (unlinked.length > 0) throw new Error(`[a11y setup] the functions import from ${unlinked.join(', ')}, which ${A11Y_CLUBS_SERVER} does not link. Stopping.`)
  for (const name of A11Y_CLUBS_LINKS) {
    const target = join(ROOT, name)
    if (!existsSync(target)) throw new Error(`[a11y setup] ${name} is missing. Run npm ci first.`)
    symlinkSync(target, join(folder, name), statSync(target).isDirectory() ? 'dir' : 'file')
  }
  console.log(`[a11y setup] make ${A11Y_CLUBS_SERVER}: done in ${((Date.now() - started) / 1000).toFixed(1)} s`)
}

/** The one file of functions/ the News servers' copies change, by its path inside functions/. */
export const ORG_NEWS_FILE = 'utils/news/orgNews.ts'

/** The line of that file the copies change, as the tree holds it, and as a copy holds it. */
export const ORG_NEWS_LINE = { tree: 'export const ORG_NEWS_ON = false', copy: 'export const ORG_NEWS_ON = true' } as const

/**
 * The text of orgNews.ts with the one ORG_NEWS_ON line set. Throws unless the line is there exactly once, unset: the
 * tree ships it off, and a server that reads it on is a copy.
 */
export function setOrgNewsLine(text: string): string {
  const lines = text.split('\n')
  const unset = lines.filter((line) => line === ORG_NEWS_LINE.tree).length
  if (unset !== 1 || lines.some((line) => line === ORG_NEWS_LINE.copy)) {
    throw new Error(`[a11y setup] functions/${ORG_NEWS_FILE} holds the line "${ORG_NEWS_LINE.tree}" ${unset} times, not once, so the News servers cannot be made. Stopping.`)
  }
  lines[lines.indexOf(ORG_NEWS_LINE.tree)] = ORG_NEWS_LINE.copy
  return lines.join('\n')
}

/**
 * The builds whose server shows the association's own posts: each runs from a copy of functions/ with ORG_NEWS_ON set
 * (makeOrgNewsServers), and its build turns orgNews on (the a11y-on build's switches hold it, so the News and seal builds
 * have it too). Every other build, a11y-off among them, runs from the tree's functions/ with the constant off, so
 * test/a11y/association-posts-off.spec.ts reads the site as it ships.
 */
export function orgNewsVariants(): AnyA11yVariant[] {
  return A11Y_ALL_VARIANTS.filter((variant) => 'serveFrom' in variant && variant.serveFrom?.includes('/org-news-'))
}

/**
 * Makes the folder of each build in `variants`, afresh: a copy of functions/ with the one ORG_NEWS_ON line set, and a link
 * to each of A11Y_CLUBS_LINKS, as the clubs server's folder is made. Stops with a plain error unless the copy differs
 * from functions/ in that one line alone. The tree's functions/ is only read.
 */
export function makeOrgNewsServers(variants: readonly AnyA11yVariant[]): void {
  for (const variant of variants) {
    const where = variant.serveFrom
    if (!where || !where.startsWith(`${A11Y_PERSIST}/`)) throw new Error(`[a11y setup] ${String(where)} is not inside ${A11Y_PERSIST}.`)
    const started = Date.now()
    const folder = join(ROOT, where)
    console.log(`[a11y setup] make ${where}: functions/ copied with ORG_NEWS_ON set`)
    rmSync(folder, { recursive: true, force: true })
    mkdirSync(folder, { recursive: true })
    cpSync(join(ROOT, 'functions'), join(folder, 'functions'), { recursive: true })
    const file = join(folder, 'functions', ORG_NEWS_FILE)
    writeFileSync(file, setOrgNewsLine(readFileSync(file, 'utf8')))
    const tree = filesUnder(join(ROOT, 'functions'))
    const copy = filesUnder(join(folder, 'functions'))
    const problems = [
      ...tree.filter((path) => !copy.includes(path)).map((path) => `${path} is missing from the copy`),
      ...copy.filter((path) => !tree.includes(path)).map((path) => `${path} is in the copy and not in functions/`),
      ...tree.filter((path) => path !== ORG_NEWS_FILE && copy.includes(path) && !readFileSync(join(ROOT, 'functions', path)).equals(readFileSync(join(folder, 'functions', path)))).map((path) => `${path} differs`),
    ]
    if (problems.length > 0) throw new Error(`[a11y setup] the copy of functions/ in ${where} is not the tree's with one line set: ${problems.join('; ')}. Stopping.`)
    const unlinked = reachedOutside(folder).filter((name) => !(A11Y_CLUBS_LINKS as readonly string[]).includes(name))
    if (unlinked.length > 0) throw new Error(`[a11y setup] the functions import from ${unlinked.join(', ')}, which ${where} does not link. Stopping.`)
    for (const name of A11Y_CLUBS_LINKS) {
      const target = join(ROOT, name)
      if (!existsSync(target)) throw new Error(`[a11y setup] ${name} is missing. Run npm ci first.`)
      symlinkSync(target, join(folder, name), statSync(target).isDirectory() ? 'dir' : 'file')
    }
    console.log(`[a11y setup] make ${where}: done in ${((Date.now() - started) / 1000).toFixed(1)} s`)
  }
}

/**
 * The builds a run asks for, by the project names in LCA_PW_PROJECTS, a
 * comma separated list as playwright.config.ts keeps it, so CI can give each
 * of its accessibility jobs a few builds of its own. Every build when the
 * list is unset or "all", or when a name in it holds a *, as the config
 * starts every server then. Names of other projects are passed over. Throws
 * for a name that starts with a11y and names no build, and for a list that
 * names no build at all, so a slip never builds nothing. For example:
 *   LCA_PW_PROJECTS=a11y-clubs,a11y-tournaments node --no-warnings --experimental-strip-types test/a11y/global-setup.ts
 */
export function selectedVariants(saved: string | undefined = process.env.LCA_PW_PROJECTS): AnyA11yVariant[] {
  if (saved === undefined || saved === '' || saved === 'all') return [...A11Y_ALL_VARIANTS]
  const names = saved.split(',').map((name) => name.trim()).filter(Boolean)
  if (names.some((name) => name.includes('*'))) return [...A11Y_ALL_VARIANTS]
  const known = A11Y_ALL_VARIANTS.map((variant) => variant.name as string)
  const unknown = names.filter((name) => name.startsWith('a11y') && !known.includes(name))
  if (unknown.length > 0) throw new Error(`[a11y setup] LCA_PW_PROJECTS names ${unknown.join(', ')}, which is no accessibility build. Stopping.`)
  const chosen = A11Y_ALL_VARIANTS.filter((variant) => names.includes(variant.name))
  if (chosen.length === 0) throw new Error(`[a11y setup] LCA_PW_PROJECTS (${saved}) names no accessibility build. Stopping.`)
  return chosen
}

/**
 * The builds made for those asked for, each with its database: each of them,
 * and both a11y-on and a11y-off when either is asked for, because
 * builds.spec.ts in each of the two checks that the other's folder holds
 * different files, and signed-in-edges.spec.ts visits the other's server,
 * which playwright.config.ts starts with it.
 */
export function variantsToBuild(chosen: readonly AnyA11yVariant[]): AnyA11yVariant[] {
  const pair = A11Y_VARIANTS.map((variant) => variant.name as string)
  const wantsPair = chosen.some((variant) => pair.includes(variant.name))
  return A11Y_ALL_VARIANTS.filter((variant) => chosen.includes(variant) || (wantsPair && pair.includes(variant.name)))
}

export default async function globalSetup(): Promise<void> {
  for (const path of [VITE, WRANGLER]) {
    if (!existsSync(path)) throw new Error(`[a11y setup] ${path} is missing. Run npm ci first.`)
  }
  const chosen = selectedVariants()
  console.log(`[a11y setup] builds asked for: ${chosen.map((variant) => variant.name).join(', ')}`)
  const built = variantsToBuild(chosen)
  for (const variant of built) buildVariant(variant)
  // Whatever an earlier run left, the old shared database included, goes first.
  rmSync(join(ROOT, A11Y_PERSIST), { recursive: true, force: true })
  for (const variant of built) buildDatabase(variant)
  if (chosen.includes(A11Y_CLUBS_VARIANT)) makeClubsServer()
  makeOrgNewsServers(orgNewsVariants().filter((variant) => built.includes(variant)))
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  globalSetup().catch((err: unknown) => {
    console.error((err as Error).message)
    process.exit(1)
  })
}
