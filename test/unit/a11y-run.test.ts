// test/unit/a11y-run.test.ts
//
// npm run test:a11y gives Playwright its projects a turn at a time (test/a11y/run.ts), so that only one turn's test servers
// exist. These hold the turns to the script's own list: every project runs, once, and no turn starts more servers than the
// pair that needs each other.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A11Y_ALL_VARIANTS, A11Y_VARIANTS } from '../a11y/global-setup.ts'
import { turns } from '../a11y/run.ts'

const ROOT = join(__dirname, '../..')
const script = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts['test:a11y']
const argv = script.split('test/a11y/run.ts ')[1].split(' ')
const projectsOf = (args: string[]) => args.filter((a) => a.startsWith('--project=')).map((a) => a.slice('--project='.length))

describe('the turns of npm run test:a11y', () => {
  it('run every build\'s project once, each alone but for a11y-on and a11y-off', () => {
    const all = turns(argv).map((t) => projectsOf(t.args))
    expect(all.flat().sort()).toEqual(A11Y_ALL_VARIANTS.map((v) => v.name as string).sort())
    const pair = A11Y_VARIANTS.map((v) => v.name as string)
    expect(all.filter((group) => group.length > 1)).toEqual([pair])
  })

  it('keep each turn\'s results apart, and pass everything else on to each turn', () => {
    const [first, second] = turns(['--project=a11y-on', '--project', 'a11y-news', '--project=a11y-off', '--trace', 'off'])
    expect(first).toEqual({ name: 'a11y-on+a11y-off', args: ['--project=a11y-on', '--project=a11y-off', '--output=test-results/a11y-on+a11y-off', '--pass-with-no-tests', '--trace', 'off'] })
    expect(second).toEqual({ name: 'a11y-news', args: ['--project=a11y-news', '--output=test-results/a11y-news', '--pass-with-no-tests', '--trace', 'off'] })
  })

  it('take a project named twice once, and let an empty turn fail when nothing narrows the run', () => {
    expect(turns(['--project=a11y-news', '--project=a11y-news'])).toEqual([{ name: 'a11y-news', args: ['--project=a11y-news', '--output=test-results/a11y-news'] }])
  })

  it('stop when no project is named, rather than run every one at once', () => {
    expect(() => turns(['--trace', 'off'])).toThrow(/no --project is named/)
  })
})
