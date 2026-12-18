// playwright.config.ts
//
// The browser tests. Five projects, none of them part of npm test or CI's
// build-and-test job:
//
// a11y-on and a11y-off (npm run test:a11y)
//   The site built twice with `vite build --mode a11y` by
//   test/a11y/global-setup.ts, which npm run test:a11y runs first: once with
//   the switches newLook, themeHeritage, newNav, siteSearch, eventStrip,
//   eventStripLive and liveMarker on (dist-a11y-on) and once with none
//   (dist-a11y-off, the site as visitors see it today). Each build is
//   served by `wrangler pages dev`, with the functions folder, on its own
//   port, on its own local database built from the migrations and
//   scripts/seed/fixtures.sql (.wrangler/a11y/on and .wrangler/a11y/off;
//   two servers on one SQLite file locked each other out now and then, and
//   a page whose data request met the lock drew its empty state). Each line
//   of .dev.vars.a11y (fake values only) is passed to wrangler as a binding,
//   replacing the production values in wrangler.toml's [vars], and every
//   real secret the functions read is bound empty (A11Y_EMPTY_SECRETS in
//   test/a11y/global-setup.ts), which overrides anything in a developer's own
//   .dev.vars, .env or shell. So no test can sign in or use a real service
//   (a checkout or an email may still send a request, which is refused for
//   want of a key; see A11Y_EMPTY_SECRETS).
//   The specs stub the Facebook feed in the browser. Neither project runs
//   the clubs pages' own spec files (test/a11y/clubs-*.spec.ts).
//
// a11y-clubs (npm run test:a11y)
//   The new club pages (WS09 step 24): the a11y-on build's switches and
//   newClubs, nothing else (dist-a11y-clubs), on its own port and its own
//   local database (.wrangler/a11y/clubs), with the same bindings and the
//   same seed. Its server runs from .wrangler/a11y/clubs-server, the copy of
//   functions/ the setup makes with CLUB_PAGES_ON set, so it alone answers
//   as the server will once the club pages are on; the tree's constant stays
//   false. It runs only the clubs pages' own spec files, and its server is
//   started only when the project is asked for.
//
// a11y-seal and a11y-seal-event (npm run test:a11y)
//   The Seal Left page header (decision 127): the a11y-on build's switches and
//   pageHeaderSeal (dist-a11y-seal), and the same with newEventPage
//   (dist-a11y-seal-event), each on its own port (8807, 8808) and local
//   database, served from the tree's functions/. Only the header's own spec
//   files (test/a11y/seal-*.spec.ts) run on them.
//
// a11y-email (npm run test:a11y)
//   The one Email page: the a11y-on build's switches, mailOnePage and
//   mailRequestsTab, nothing else (dist-a11y-email), on its own port and its
//   own local database (.wrangler/a11y/email), with the same bindings and the
//   same seed, served from the tree's functions/. It runs only the Email
//   page's own spec files (test/a11y/email-*.spec.ts), and its server is
//   started only when the project is asked for.
//
// e2e-preview (npm run test:e2e)
//   Runs against a branch preview deployment named by E2E_BASE_URL. This
//   file refuses to start that project with no URL, or with a URL on
//   louisianachess.org (www or the bare domain), the Pages production
//   address, or a deployment's own address (<8 hex>.lca-website.pages.dev),
//   which for a production deployment runs on production data. It is run
//   by hand, or by .github/workflows/e2e-preview.yml, which runs only when
//   started by hand.
//
// Browser: CI installs Playwright's Chromium (npx playwright install
// --with-deps chromium). Where another Chromium is already installed, set
// PW_CHROMIUM_PATH to its executable to use that one instead.
import { defineConfig, devices } from '@playwright/test'
import { join } from 'node:path'
import { A11Y_ALL_VARIANTS, A11Y_CLUBS_VARIANT, A11Y_EMAIL_VARIANT, A11Y_NAVY_VARIANT, A11Y_FOLLOWS_VARIANT, A11Y_HOME_VARIANT, A11Y_LIVE_VARIANT, A11Y_MASTHEAD_VARIANT, A11Y_MEMBERSHIP_VARIANT, A11Y_NEWS_VARIANT, A11Y_SCHOLASTIC_VARIANT, A11Y_SEAL_EVENT_VARIANT, A11Y_SEAL_VARIANT, A11Y_SERVER_ENV, A11Y_TOURNAMENTS_VARIANT, A11Y_VARIANTS, ROOT, a11yServerArgs } from './test/a11y/global-setup.ts'

/** The clubs pages' own spec files, which only the a11y-clubs project runs. */
const CLUBS_SPECS = /(^|[\\/])clubs-[^\\/]*\.spec\.ts$/

/** The layout shift guard, which the a11y-on build and the home, clubs and news builds each run for their own page. */
const CLS_SPEC = /(^|[\\/])cls-guard\.spec\.ts$/

/**
 * The button rule's two specs (docs/style/buttons.md), over the public pages. The a11y-on build runs them for most pages;
 * the membership build runs them for /join, which only it draws as visitors see it (the list in test/a11y/public-pages.ts
 * says which). The a11y-off build is every redesign switch off, a look no visitor sees, so it leaves them out. The Home
 * page visitors see is read by test/home-lighter/home-lighter.spec.ts.
 */
const BUTTON_SPECS = /(^|[\\/])(one-gold|links-underlined)\.spec\.ts$/

/** The Email page's own spec files, which only the a11y-email project runs. */
const EMAIL_SPECS = /(^|[\\/])email-[^\\/]*\.spec\.ts$/

/** The new home page's own spec files (and the one that reads its top with a chosen site photo, which needs sitePhotos on), which only the a11y-home project runs. */
const HOME_SPECS = /(^|[\\/])home-(new|v2|site-photo)\.spec\.ts$/

/** The follow star's own spec files, which only the a11y-follows project runs. */
const FOLLOWS_SPECS = /(^|[\\/])follows-[^\\/]*\.spec\.ts$/

/** The Membership and Give pages' own spec files, which only the a11y-membership project runs. */
const MEMBERSHIP_SPECS = /(^|[\\/])give-membership-[^\\/]*\.spec\.ts$/

/** The navy header's and the phone tab bar with Home's own spec files, which only the a11y-navy project runs. */
const NAVY_SPECS = /(^|[\\/])navy-[^\\/]*\.spec\.ts$/

/** The tucked masthead's own spec files, which only the a11y-masthead project runs. */
const MASTHEAD_SPECS = /(^|[\\/])masthead-[^\\/]*\.spec\.ts$/

/** The live pages' own spec files, which only the a11y-live project runs. */
const LIVE_SPECS = /(^|[\\/])(live-[^\\/]*|hall-tv)\.spec\.ts$/

/** The News pages' own spec files, which only the a11y-news project runs. */
const NEWS_SPECS = /(^|[\\/])news-[^\\/]*\.spec\.ts$/

/** The Scholastic page's own spec files, which only the a11y-scholastic project runs. */
const SCHOLASTIC_SPECS = /(^|[\\/])scholastic-[^\\/]*\.spec\.ts$/
/** The Seal Left header's own spec files, which only the two seal projects run. */
const SEAL_SPECS = /(^|[\\/])seal-[^\\/]*\.spec\.ts$/
/** The new Tournaments page's own spec file, and the scopes spec, which the a11y-tournaments project also runs (for the pages that name it). */
const TOURNAMENTS_SPECS = /(^|[\\/])(tournaments-new|manual-event-page|scopes)\.spec\.ts$/
/** The spec file that only the a11y-tournaments project runs. */
const TOURNAMENTS_ONLY = /(^|[\\/])(tournaments-new|manual-event-page)\.spec\.ts$/

const SEAL_NAMES: readonly string[] = [A11Y_SEAL_VARIANT.name, A11Y_SEAL_EVENT_VARIANT.name]

/** Hosts the end-to-end tests must never run against: the live site. */
const PRODUCTION_HOSTS = ['louisianachess.org', 'lca-website.pages.dev', 'main.lca-website.pages.dev']

/**
 * A single deployment's own address, such as 1a2b3c4d.lca-website.pages.dev.
 * A production deployment's address runs with production's database and keys,
 * so none of these is accepted; a branch preview uses its branch name.
 */
const DEPLOYMENT_HOST = /^[0-9a-f]{8}\.lca-website\.pages\.dev$/

/**
 * The end-to-end base URL, checked. Throws, so Playwright refuses to start,
 * when it is empty, not a web address, or the live site.
 */
export function checkE2EBaseUrl(raw: string | undefined): string {
  const value = (raw ?? '').trim()
  if (!value) {
    throw new Error('E2E_BASE_URL is empty. Set it to a branch preview address, such as https://my-branch.lca-website.pages.dev.')
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`E2E_BASE_URL is not a web address: "${value}".`)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`E2E_BASE_URL must start with https:// or http://, not "${url.protocol}".`)
  }
  const host = url.hostname.toLowerCase().replace(/\.+$/, '')
  const live = PRODUCTION_HOSTS.some((p) => host === p) || host.endsWith('.louisianachess.org') || DEPLOYMENT_HOST.test(host)
  if (live) {
    throw new Error(`E2E_BASE_URL points at the live site (${host}). The end-to-end tests run only against a branch preview.`)
  }
  return url.origin
}

/**
 * The projects this run asked for, from --project on the command line, or
 * "all" when none was named. Worked out once, in the main process, and handed
 * to the test workers through the environment, because the workers load this
 * file again with a different command line.
 */
function selectedProjects(): string[] | 'all' {
  const saved = process.env.LCA_PW_PROJECTS
  if (saved) return saved === 'all' ? 'all' : saved.split(',')
  const names: string[] = []
  const argv = process.argv
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--project') names.push(argv[i + 1] ?? '')
    else if (argv[i].startsWith('--project=')) names.push(argv[i].slice('--project='.length))
  }
  process.env.LCA_PW_PROJECTS = names.length > 0 ? names.join(',') : 'all'
  return names.length > 0 ? names : 'all'
}

const selected = selectedProjects()
const wants = (prefix: string) => selected === 'all' || selected.some((name) => name.startsWith(prefix) || name.includes('*'))

/** a11y-on and a11y-off, whose servers start together: a spec of each visits the other's (signed-in-edges.spec.ts). */
const PAIR: readonly string[] = A11Y_VARIANTS.map((variant) => variant.name)

/**
 * Whether a run starts this build's server: when every project is asked for,
 * when a name asked for holds a *, or when this build's own project is asked
 * for by its whole name, a11y-on and a11y-off counting as one. A run that asks
 * for some builds alone, as each of CI's accessibility jobs does, starts their
 * servers and no other.
 */
const startsServer = (name: string) => selected === 'all' || selected.some((asked) => asked === name || asked.includes('*') || (PAIR.includes(name) && PAIR.includes(asked)))

const e2eBaseURL = wants('e2e') ? checkE2EBaseUrl(process.env.E2E_BASE_URL) : undefined

const chromiumPath = process.env.PW_CHROMIUM_PATH
const launchOptions = chromiumPath ? { executablePath: chromiumPath } : {}

export default defineConfig({
  outputDir: 'test-results',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // The fake sign-in service the accessibility servers check tokens with (test/a11y/fake-sign-in.ts). It starts after
  // the servers, which ask it nothing until a test sends a request, and stops when the run ends.
  globalSetup: wants('a11y') ? join(ROOT, 'test/a11y/fake-sign-in.ts') : undefined,
  use: {
    ...devices['Desktop Chrome'],
    launchOptions,
    trace: 'retain-on-failure',
  },
  projects: [
    ...A11Y_ALL_VARIANTS.map((variant) => ({
      name: variant.name,
      testDir: 'test/a11y',
      // The baseline is recorded from the site as it is today, so only the
      // build with no switches on runs it. The clubs build runs the clubs
      // pages' own specs and nothing else; the two builds run every spec but
      // those.
      testMatch: variant.name === A11Y_CLUBS_VARIANT.name ? [CLUBS_SPECS, CLS_SPEC] : variant.name === A11Y_EMAIL_VARIANT.name ? [EMAIL_SPECS] : variant.name === A11Y_HOME_VARIANT.name ? [HOME_SPECS, CLS_SPEC] : variant.name === A11Y_NEWS_VARIANT.name ? [NEWS_SPECS, CLS_SPEC] : variant.name === A11Y_LIVE_VARIANT.name ? [LIVE_SPECS] : variant.name === A11Y_MEMBERSHIP_VARIANT.name ? [MEMBERSHIP_SPECS, BUTTON_SPECS] : variant.name === A11Y_MASTHEAD_VARIANT.name ? [MASTHEAD_SPECS] : variant.name === A11Y_NAVY_VARIANT.name ? [NAVY_SPECS] : SEAL_NAMES.includes(variant.name) ? [SEAL_SPECS] : variant.name === A11Y_SCHOLASTIC_VARIANT.name ? [SCHOLASTIC_SPECS] : variant.name === A11Y_TOURNAMENTS_VARIANT.name ? [TOURNAMENTS_SPECS] : variant.name === A11Y_FOLLOWS_VARIANT.name ? [FOLLOWS_SPECS] : variant.name === 'a11y-off' ? [/\.spec\.ts$/, /baseline\.ts$/] : [/\.spec\.ts$/],
      testIgnore: variant.name === A11Y_CLUBS_VARIANT.name || variant.name === A11Y_EMAIL_VARIANT.name || variant.name === A11Y_HOME_VARIANT.name || variant.name === A11Y_NEWS_VARIANT.name || SEAL_NAMES.includes(variant.name) || variant.name === A11Y_SCHOLASTIC_VARIANT.name || variant.name === A11Y_LIVE_VARIANT.name || variant.name === A11Y_TOURNAMENTS_VARIANT.name || variant.name === A11Y_FOLLOWS_VARIANT.name || variant.name === A11Y_MEMBERSHIP_VARIANT.name || variant.name === A11Y_MASTHEAD_VARIANT.name || variant.name === A11Y_NAVY_VARIANT.name ? [] : [CLUBS_SPECS, EMAIL_SPECS, HOME_SPECS, SEAL_SPECS, SCHOLASTIC_SPECS, NEWS_SPECS, LIVE_SPECS, TOURNAMENTS_ONLY, FOLLOWS_SPECS, MEMBERSHIP_SPECS, MASTHEAD_SPECS, NAVY_SPECS, ...(variant.name === 'a11y-off' ? [BUTTON_SPECS] : [])],
      use: { baseURL: `http://127.0.0.1:${variant.port}` },
    })),
    {
      name: 'e2e-preview',
      testDir: 'test/e2e',
      testMatch: [/\.spec\.ts$/],
      // A trace records every value typed into a form, the test passwords
      // included, and the workflow keeps the report, so this project records
      // no trace, screenshot or video.
      use: { baseURL: e2eBaseURL, trace: 'off', screenshot: 'off', video: 'off' },
    },
  ],
  webServer: wants('a11y')
    ? A11Y_ALL_VARIANTS.filter((variant) => startsServer(variant.name)).map((variant) => {
      // The clubs server runs from its copy of functions/, so it reaches the
      // build and its database by their full paths.
      const from = 'serveFrom' in variant ? variant.serveFrom : null
      const at = (path: string) => (from ? join(ROOT, path) : path)
      return {
        command: [
          `node ${at('node_modules/wrangler/bin/wrangler.js')} pages dev`,
          at(variant.dist),
          `--ip 127.0.0.1 --port ${variant.port} --inspector-port ${variant.inspectorPort}`,
          // Each server on its own database, never the other's.
          `--persist-to ${at(variant.persist)}`,
          '--show-interactive-dev-session=false --log-level warn',
          ...a11yServerArgs(),
        ].join(' '),
        url: `http://127.0.0.1:${variant.port}/`,
        cwd: from ? join(ROOT, from) : ROOT,
        env: A11Y_SERVER_ENV,
        // Compiling the functions and starting the runtime takes a while.
        timeout: 180_000,
        // A server left over from another run could be serving another
        // database, so never reuse one.
        reuseExistingServer: false,
        stdout: 'ignore' as const,
        stderr: 'pipe' as const,
      }
    })
    : [],
})
