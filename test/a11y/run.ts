// test/a11y/run.ts
//
// npm run test:a11y, once test/a11y/global-setup.ts has made the builds: Playwright once for each turn below, one after
// another, so that only that turn's test servers exist. Playwright starts every server a run needs before its first test and
// keeps them all to its last. Each server holds several hundred megabytes and its build watcher keeps part of a processor
// core busy even while nothing asks it anything, so all of them at once filled a 16 GB machine. A server that then loses one
// of its runtime processes does not come back: every later test on it meets a refused connection.
//
// Each --project named is a turn of its own, but for a11y-on and a11y-off, which share one: a spec of each visits the other's
// server. Anything else given (--grep, --trace, a file name) goes to every turn. Each turn keeps its own results and report,
// under test-results/ and playwright-report/. Every turn runs even after one has failed, and the run fails if any did.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** The projects whose servers start together whichever of them is asked for (playwright.config.ts). */
const PAIR: readonly string[] = ['a11y-on', 'a11y-off']

export interface Turn {
  /** What the turn is called, in its folder names and in the summary. */
  name: string
  /** The arguments after `playwright test`. */
  args: string[]
}

/** The turns a command line asks for: the projects in the order named, each once. */
export function turns(argv: readonly string[]): Turn[] {
  const projects: string[] = []
  const rest: string[] = []
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--project') projects.push(argv[++i] ?? '')
    else if (argv[i].startsWith('--project=')) projects.push(argv[i].slice('--project='.length))
    else rest.push(argv[i])
  }
  if (projects.length === 0) throw new Error('[a11y run] no --project is named. Stopping.')
  const groups: string[][] = []
  for (const project of new Set(projects)) {
    const pair = PAIR.includes(project) ? groups.find((group) => group.some((other) => PAIR.includes(other))) : undefined
    if (pair) pair.push(project)
    else groups.push([project])
  }
  // A filter can leave a turn with no test of its own, which must not fail the run; without one, an empty turn still does.
  const filtered = rest.length > 0 ? ['--pass-with-no-tests'] : []
  return groups.map((group) => {
    const name = group.join('+')
    return { name, args: [...group.map((project) => `--project=${project}`), `--output=test-results/${name}`, ...filtered, ...rest] }
  })
}

function main(argv: readonly string[]): number {
  const cli = join(ROOT, 'node_modules/@playwright/test/cli.js')
  const failed: string[] = []
  for (const turn of turns(argv)) {
    console.log(`\n[a11y run] ${turn.name}`)
    const result = spawnSync(process.execPath, [cli, 'test', ...turn.args], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, PLAYWRIGHT_HTML_OUTPUT_DIR: join(ROOT, 'playwright-report', turn.name) },
    })
    // Stopped by hand (Control C): stop here rather than start the next turn.
    if (result.signal !== null || result.status === 130) return 130
    if (result.status !== 0) failed.push(turn.name)
  }
  console.log(failed.length === 0
    ? '\n[a11y run] every turn passed.'
    : `\n[a11y run] failed: ${failed.join(', ')}. Each has its report in playwright-report/<name>.`)
  return failed.length === 0 ? 0 : 1
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)))
}
