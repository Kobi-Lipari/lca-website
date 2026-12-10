// test/a11y-event/setup.ts
//
// Builds the one extra browser build for the event page's readiness test: the a11y-on switches and newEventPage,
// nothing else (dist-a11y-event), with its own local database (.wrangler/a11y/event) holding the shared seed and
// scripts/seed/event-page.sql. The shipped flags and the other builds are untouched.
// Usage: node --no-warnings --experimental-strip-types test/a11y-event/setup.ts
import { spawnSync } from 'node:child_process'
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { A11Y_PERSIST, A11Y_VARIANTS, A11Y_SERVER_ENV, ROOT, buildDatabase, buildVariant, type A11yEmailVariant } from '../a11y/global-setup.ts'

const on = A11Y_VARIANTS.find((v) => v.name === 'a11y-on')!

export const A11Y_EVENT_VARIANT = {
  name: 'a11y-event',
  dist: 'dist-a11y-event',
  flags: `${on.flags},newEventPage`,
  port: 8805,
  inspectorPort: 9235,
  persist: `${A11Y_PERSIST}/event`,
} as unknown as A11yEmailVariant & { name: 'a11y-event' }

/** The same build with newEventPage turned off (it ships on), to compare the old page's links with the new one's. Its database is a copy. */
export const A11Y_EVENT_OLD_VARIANT = { ...A11Y_EVENT_VARIANT, name: 'a11y-event-old', dist: 'dist-a11y-event-old', flags: `${on.flags},-newEventPage`, port: 8806, inspectorPort: 9236, persist: `${A11Y_PERSIST}/event-old` } as unknown as typeof A11Y_EVENT_VARIANT

export const EVENT_SEED = 'scripts/seed/event-page.sql'

function setup(): void {
  buildVariant(A11Y_EVENT_VARIANT)
  buildDatabase(A11Y_EVENT_VARIANT)
  const r = spawnSync(
    process.execPath,
    [join(ROOT, 'node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'lca-db', '--local', '--persist-to', A11Y_EVENT_VARIANT.persist, `--file=${EVENT_SEED}`, '--yes'],
    { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...A11Y_SERVER_ENV } },
  )
  if (r.status !== 0) {
    console.error(`${r.stdout}${r.stderr}`)
    throw new Error('[a11y-event setup] loading the event seed failed.')
  }
  buildVariant(A11Y_EVENT_OLD_VARIANT)
  rmSync(join(ROOT, A11Y_EVENT_OLD_VARIANT.persist), { recursive: true, force: true })
  cpSync(join(ROOT, A11Y_EVENT_VARIANT.persist), join(ROOT, A11Y_EVENT_OLD_VARIANT.persist), { recursive: true })
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) setup()
