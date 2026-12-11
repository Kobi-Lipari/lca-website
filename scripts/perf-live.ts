// scripts/perf-live.ts
//
// The live pairings page's lab check (npm run perf:live), for WS07 acceptance
// criterion 1: with 100 players in 5 sections, the pairings page loads in under
// 1.5 seconds on a simulated 4G network, and a round published while the page
// is open shows within 30 seconds, with no reload. The result is a measurement
// written down in REDESIGN_STATUS.md; the script prints a verdict for each
// figure and never fails on one, since a lab run moves from machine to machine.
//
// It builds and starts nothing. Serve the live pages' build first, the way
// the accessibility tests do (npm run test:a11y builds dist-a11y-live and its
// database in .wrangler/a11y/live; wrangler pages dev serves them on port 8811),
// then run this against that server. What it does:
//   1. checks that the address is this computer's (127.0.0.1 or localhost; any
//      other host is refused) and that something answers there;
//   2. writes a seeded event into the server's local database folder with
//      wrangler d1 execute --local --persist-to, only ever a local database:
//      100 entered players in 5 sections of 20, round 1 paired and published;
//   3. opens the pairings page in headless Chromium with the network slowed to
//      1.6 Mbps down, 750 kbps up and 150 ms latency, and times it from the
//      navigation to the first board drawn;
//   4. with the page still open, publishes round 2 by a second local write and
//      times it from the end of the write to "Round 2" showing on the page;
//   5. removes the event.
//
// The browser is the one the browser tests use: PW_CHROMIUM_PATH when set,
// otherwise Playwright's own Chromium.
//
// Usage (see package.json):
//   npm run perf:live [-- --url <address>] [-- --persist <folder>] [-- --keep]
//     --url <address>    where the server listens (http://127.0.0.1:8811)
//     --persist <folder> the server's database folder, inside .wrangler
//                        (.wrangler/a11y/live)
//     --keep             leave the seeded event in the database
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { A11Y_LIVE_VARIANT, ROOT, WRANGLER_ENV } from '../test/a11y/global-setup.ts'

export const EVENT_ID = 'perf-live-event'
export const PLAYERS = 100
export const SECTIONS = 5

/** Criterion 1's two limits, in milliseconds. */
export const LOAD_LIMIT_MS = 1500
export const SHOW_LIMIT_MS = 30_000

/** Simulated 4G, as Chrome's DevTools preset has it: bytes per second, and milliseconds. */
export const NETWORK = { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 } as const

export interface Options {
  url: string
  persist: string
  keep: boolean
}

/** Whether an address is this computer's own: the only place this script may drive. */
export function isLocalAddress(address: string): boolean {
  let host: string
  try {
    host = new URL(address).hostname
  } catch {
    return false
  }
  return host === '127.0.0.1' || host === 'localhost'
}

/** The options from the command line; an unknown one, a host that is not this computer's or a folder outside .wrangler stops the run. */
export function parseOptions(argv: string[]): Options {
  const options: Options = { url: `http://127.0.0.1:${A11Y_LIVE_VARIANT.port}`, persist: A11Y_LIVE_VARIANT.persist, keep: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--keep') options.keep = true
    else if (argv[i] === '--url') {
      const value = argv[++i]
      if (!value || !isLocalAddress(value)) throw new Error('--url takes an address on this computer (127.0.0.1 or localhost); any other host is refused.')
      options.url = value.replace(/\/$/, '')
    } else if (argv[i] === '--persist') {
      const value = argv[++i]
      if (!value || !/^\.wrangler\/[\w./-]+$/.test(value) || value.includes('..')) throw new Error('--persist takes a folder inside .wrangler.')
      options.persist = value
    } else throw new Error(`Unknown option ${argv[i]}. Use --url <address>, --persist <folder> or --keep.`)
  }
  if (!isLocalAddress(options.url)) throw new Error('The server address must be on this computer.')
  return options
}

const sectionName = (s: number) => `Section ${s + 1}`
const sectionId = (s: number) => `perf-live-s${s + 1}`
const memberId = (n: number) => `perf-live-m${n}`

/** Everything the event wrote, removed, children first. Safe to run before the first seed. */
export function cleanupSql(): string {
  const id = `'${EVENT_ID}'`
  return [
    `DELETE FROM round_publications WHERE tournament_id = ${id};`,
    `DELETE FROM tournament_games WHERE tournament_id = ${id};`,
    `DELETE FROM registrations WHERE tournament_id = ${id};`,
    `DELETE FROM tournament_sections WHERE tournament_id = ${id};`,
    `DELETE FROM tournaments WHERE id = ${id};`,
    `DELETE FROM members WHERE id LIKE 'perf-live-m%';`,
  ].join('\n')
}

/** The games of one round: the players of each section paired by rating order, board by board. */
export function roundGamesSql(round: number): string {
  const per = PLAYERS / SECTIONS
  const rows: string[] = []
  for (let s = 0; s < SECTIONS; s++) {
    for (let b = 0; b < per / 2; b++) {
      // Shift the pairing each round so no two rounds repeat a board.
      const a = s * per + b
      const c = s * per + per / 2 + ((b + round - 1) % (per / 2))
      const [white, black] = round % 2 === 1 ? [a, c] : [c, a]
      rows.push(`('perf-live-g${round}-${s + 1}-${b + 1}', '${EVENT_ID}', ${round}, ${b + 1}, '${sectionName(s)}', '${memberId(white)}', '${memberId(black)}', 'pending', '${sectionId(s)}')`)
    }
  }
  return `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result, section_id) VALUES\n${rows.join(',\n')};`
}

/** Publishes a round for every section and makes it the event's current one. */
export function publishSql(round: number): string {
  const rows = Array.from({ length: SECTIONS }, (_, s) => `('${EVENT_ID}', ${round}, '${sectionId(s)}', datetime('now'))`)
  return [
    `INSERT INTO round_publications (tournament_id, round, section_id, published_at) VALUES\n${rows.join(',\n')};`,
    `UPDATE tournaments SET live_state = 'live', current_round = ${round} WHERE id = '${EVENT_ID}';`,
  ].join('\n')
}

/** The whole seed: the event, five sections, a hundred players entered, round 1 paired and published. */
export function seedSql(): string {
  const members: string[] = []
  const entries: string[] = []
  for (let n = 0; n < PLAYERS; n++) {
    const s = Math.floor(n / (PLAYERS / SECTIONS))
    members.push(`('${memberId(n)}', '${memberId(n)}@perf.invalid', 'Player ${String(n + 1).padStart(3, '0')} Sample', 'active', 'member', ${2000 - n * 10})`)
    entries.push(`('perf-live-r${n}', '${EVENT_ID}', '${memberId(n)}', '${sectionName(s)}', '${sectionId(s)}', 'paid')`)
  }
  const sections = Array.from({ length: SECTIONS }, (_, s) => `('${sectionId(s)}', '${EVENT_ID}', ${s}, '${sectionName(s)}')`)
  return [
    cleanupSql(),
    `INSERT INTO tournaments (id, name, location, date, entry_fee, sections, rounds, status, registration_status, is_visible, live_state, current_round)
     VALUES ('${EVENT_ID}', 'Perf Check Open', 'Baton Rouge, LA', date('now'), 0, '[]', 3, 'active', 'closed', 1, 'live', 1);`,
    `INSERT INTO tournament_sections (id, tournament_id, position, name) VALUES\n${sections.join(',\n')};`,
    `INSERT INTO members (id, email, full_name, membership_status, role, uscf_rating) VALUES\n${members.join(',\n')};`,
    `INSERT INTO registrations (id, tournament_id, member_id, section, section_id, payment_status) VALUES\n${entries.join(',\n')};`,
    roundGamesSql(1),
    publishSql(1),
  ].join('\n')
}

/** One verdict line for a figure against its limit. */
export function verdict(label: string, ms: number, limitMs: number): string {
  const seconds = (ms / 1000).toFixed(2)
  return `${label}: ${seconds} s (limit ${(limitMs / 1000).toFixed(1)} s) ${ms < limitMs ? 'within the limit' : 'OVER the limit'}`
}

/** Runs SQL against the server's local database folder. Always --local, never a remote database. */
function writeLocal(sql: string, persist: string): void {
  const folder = mkdtempSync(join(tmpdir(), 'perf-live-'))
  const file = join(folder, 'write.sql')
  try {
    writeFileSync(file, sql)
    const result = spawnSync(
      process.execPath,
      [join(ROOT, 'node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'lca-db', '--local', '--persist-to', persist, `--file=${file}`, '--yes'],
      { cwd: ROOT, env: { ...process.env, ...WRANGLER_ENV }, encoding: 'utf8' },
    )
    if (result.status !== 0) throw new Error(`The local database write failed:\n${result.stdout}\n${result.stderr}`)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2))
  try {
    await fetch(`${options.url}/api/health`)
  } catch {
    throw new Error(`Nothing answers at ${options.url}. Serve the live pages' build there first (see the top of this file).`)
  }

  writeLocal(seedSql(), options.persist)
  console.log(`Seeded ${PLAYERS} players in ${SECTIONS} sections, round 1 published (${options.persist}).`)

  const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {})
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...NETWORK })

    const started = Date.now()
    await page.goto(`${options.url}/tournaments/${EVENT_ID}/pairings`, { waitUntil: 'commit' })
    // Read on every frame: a locator wait checks at growing gaps (up to 500 ms), which rounds the time up to the next check.
    await page.waitForFunction(() => document.querySelector('[data-game-id]') !== null, undefined, { timeout: 60_000, polling: 'raf' })
    const loadMs = Date.now() - started
    console.log(verdict('Pairings page, first board drawn on simulated 4G', loadMs, LOAD_LIMIT_MS))

    writeLocal(`${roundGamesSql(2)}\n${publishSql(2)}`, options.persist)
    const published = Date.now()
    await page.waitForFunction(() => document.body.innerText.includes('Round 2'), undefined, { timeout: SHOW_LIMIT_MS * 2, polling: 250 })
    const showMs = Date.now() - published
    console.log(verdict('Round 2 shown on the open page, no reload', showMs, SHOW_LIMIT_MS))
  } finally {
    await browser.close()
    if (!options.keep) {
      writeLocal(cleanupSql(), options.persist)
      console.log('Removed the seeded event.')
    }
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}
