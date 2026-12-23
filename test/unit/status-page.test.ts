// REDESIGN_STATUS.md is the one-page current status of the site, and
// docs/decisions.md is the index of the numbered decisions. These tests hold
// both to the code: the switch lists to src/lib/features.ts, the migration
// numbers to migrations/, and the decision count to the highest decision the
// code cites. A change to any of them updates the page in the same change.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DECLARED_SWITCHES } from '../../src/lib/features'

const ROOT = join(__dirname, '..', '..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const PAGE = read('REDESIGN_STATUS.md')
const INDEX = read('docs/decisions.md')
const ARCHIVE = 'docs/history/REDESIGN_STATUS-2026-11-18.md'

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const path = `${dir}/${name}`
    if (statSync(join(ROOT, path)).isDirectory()) out.push(...walk(path))
    else out.push(path)
  }
  return out
}

/** The backticked names on the line that starts with the given bold label. */
function namesOn(label: string): string[] {
  const line = PAGE.split('\n').find((l) => l.startsWith(`**${label}:**`))
  expect(line, label).toBeDefined()
  return [...line!.matchAll(/`([A-Za-z0-9]+)`/g)].map((m) => m[1])
}

describe('REDESIGN_STATUS.md, the switches', () => {
  const on = namesOn('On')
  const off = namesOn('Off')

  it('lists every switch that is on in src/lib/features.ts on the On line, and nothing else', () => {
    const expected = Object.entries(DECLARED_SWITCHES).filter(([, v]) => v).map(([k]) => k).sort()
    expect([...on].sort()).toEqual(expected)
  })

  it('lists every switch that is off on the Off line, and nothing else', () => {
    const expected = Object.entries(DECLARED_SWITCHES).filter(([, v]) => !v).map(([k]) => k).sort()
    expect([...off].sort()).toEqual(expected)
  })

  it('names each switch once across the two lines, so none is both on and off', () => {
    const all = [...on, ...off]
    expect(new Set(all).size).toBe(all.length)
    expect(all.length).toBe(Object.keys(DECLARED_SWITCHES).length)
  })

  it('names in the workstream table only switches that exist', () => {
    // Only the table's own rows: the line above the table names the branch `main`, which is no switch.
    const rows = PAGE.slice(PAGE.indexOf('## Workstreams'), PAGE.indexOf('## Migrations'))
      .split('\n')
      .filter((line) => line.startsWith('|'))
    expect(rows.length).toBeGreaterThan(16)
    const named = rows.flatMap((row) => [...row.matchAll(/`([a-z][A-Za-z0-9]+)`/g)].map((m) => m[1]))
    expect(named.length).toBeGreaterThan(20)
    for (const name of named) expect(Object.keys(DECLARED_SWITCHES), name).toContain(name)
  })
})

describe('REDESIGN_STATUS.md, the migrations', () => {
  const numbers = readdirSync(join(ROOT, 'migrations'))
    .map((f) => /^(\d{4})_.*\.sql$/.exec(f)?.[1])
    .filter((n): n is string => Boolean(n))
    .map(Number)
  const highest = Math.max(...numbers)
  const pad = (n: number) => String(n).padStart(4, '0')

  it('gives the highest migration on main and the next free number', () => {
    expect(PAGE).toContain(`The highest migration on \`main\` is ${pad(highest)}; the next free number is ${pad(highest + 1)}.`)
  })

  it('names as unused only numbers below the highest that have no migration', () => {
    const sentence = /Numbers ([^.]+) are not used\./.exec(PAGE)?.[1]
    expect(sentence).toBeDefined()
    const unused = [...sentence!.matchAll(/\b(\d{4})\b/g)].map((m) => Number(m[1]))
    const gaps = Array.from({ length: highest }, (_, i) => i + 1).filter((n) => !numbers.includes(n))
    expect(unused).toEqual(gaps)
  })
})

describe('docs/decisions.md, the decisions index', () => {
  const rows = INDEX.split('\n')
    .map((l) => /^\| (\d+) \| [^|]* \| ([^|]+) \| [^|]+ \|$/.exec(l))
    .filter((m): m is RegExpExecArray => Boolean(m))
  const numbers = rows.map((m) => Number(m[1]))

  // Every source file is read once, as this file loads: reading the whole tree takes longer on a busy machine than a single
  // test is given.
  let cited = 0
  const sources = ['src', 'functions', 'domain', 'workers', 'scripts', 'test'].flatMap(walk).filter((f) => /\.(?:ts|tsx|js|mjs|css|json|sql)$/.test(f))
  for (const file of sources) for (const m of read(file).matchAll(/\bdecision (\d+)\b/gi)) cited = Math.max(cited, Number(m[1]))

  it('has one row for each number from 1 up, with no gap and no repeat, each saying what was decided', () => {
    expect(numbers.length).toBeGreaterThan(0)
    expect(numbers).toEqual(Array.from({ length: numbers.length }, (_, i) => i + 1))
    for (const m of rows) expect(m[2].trim().length, `decision ${m[1]}`).toBeGreaterThan(10)
  })

  it('reaches the highest decision the code cites, and the status page names it as the latest', () => {
    expect(cited).toBeGreaterThan(0)
    expect(Math.max(...numbers)).toBeGreaterThanOrEqual(cited)
    expect(PAGE).toContain(`the latest decision is ${Math.max(...numbers)}.`)
  })
})

describe('REDESIGN_STATUS.md, its shape', () => {
  it('stays one page', () => {
    expect(Buffer.byteLength(PAGE)).toBeLessThan(12_000)
    expect(PAGE.split('\n').length).toBeLessThan(120)
  })

  it('links to files that are there, the old record among them', () => {
    const links = [...PAGE.matchAll(/\]\(([^)#]+)\)/g)].map((m) => m[1])
    expect(links).toContain(ARCHIVE)
    expect(links).toContain('docs/decisions.md')
    for (const link of links) expect(existsSync(join(ROOT, link)), link).toBe(true)
  })

  it('gives the date it was last checked with its weekday', () => {
    expect(PAGE).toMatch(/^Last checked: (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), [A-Z][a-z]+ \d{1,2}, \d{4}, against `main` at `[0-9a-f]{8}`\.$/m)
  })

  it('uses no long dashes in the page, the index or the history note', () => {
    for (const text of [PAGE, INDEX, read('docs/history/README.md')]) expect(text).not.toMatch(/[–—]/)
  })
})
