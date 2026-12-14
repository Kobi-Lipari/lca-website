// test/home-lighter/setup.ts
//
// Builds the two browser builds the lighter homepage is read on, side by side, each with its own local database
// (never a remote one): the homepage as it is (the a11y-home build's switches) and the same with homeLighter on.
// Both databases hold the shared seed and scripts/seed/home-lighter.sql, which adds the events a real calendar has
// (eight in Louisiana) so the two pages are measured on the same, full calendar. The shipped flags and the other
// builds are untouched.
// Usage: node --no-warnings --experimental-strip-types test/home-lighter/setup.ts
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { A11Y_HOME_VARIANT, A11Y_PERSIST, A11Y_SERVER_ENV, ROOT, buildDatabase, buildVariant, type A11yEmailVariant } from '../a11y/global-setup.ts'

type HomeVariant = A11yEmailVariant & { name: string }

/** The homepage as it is now: the a11y-home build's switches. */
export const HOME_CURRENT = {
  ...A11Y_HOME_VARIANT,
  name: 'current',
  dist: 'dist-home-current',
  // The page as the app ships it: the a11y builds read the navy header and footer family, the guided join path, the parent guide and
  // Site settings off unless a build names them, so this one does.
  flags: `${A11Y_HOME_VARIANT.flags},navyFamily,joinPath,parentGuide,siteSettings`,
  port: 8861,
  inspectorPort: 9291,
  persist: `${A11Y_PERSIST}/home-current`,
} as unknown as HomeVariant

/** The same with the lighter homepage on. */
export const HOME_LIGHTER = {
  ...HOME_CURRENT,
  name: 'lighter',
  dist: 'dist-home-lighter',
  flags: `${HOME_CURRENT.flags},homeLighter`,
  port: 8862,
  inspectorPort: 9292,
  persist: `${A11Y_PERSIST}/home-lighter`,
} as unknown as HomeVariant

export const HOME_VARIANTS = [HOME_CURRENT, HOME_LIGHTER] as const

export const LIGHTER_SEED = 'scripts/seed/home-lighter.sql'

function setup(): void {
  for (const variant of HOME_VARIANTS) {
    buildVariant(variant)
    buildDatabase(variant)
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'lca-db', '--local', '--persist-to', variant.persist, `--file=${LIGHTER_SEED}`, '--yes'],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...A11Y_SERVER_ENV } },
    )
    if (r.status !== 0) {
      console.error(`${r.stdout}${r.stderr}`)
      throw new Error('[home-lighter setup] loading the calendar seed failed.')
    }
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) setup()
