// test/unit/check-chunks.test.ts
//
// scripts/check-chunks.ts (npm run check:chunks) keeps the first load from splitting into many small files. Small
// built folders are written here by hand, one that passes and one for each way to fail, and the script is run as npm
// runs it. vite.config.ts is read for the groups that keep the shared files together, and package.json and the CI
// workflow for the way the check is run.
import { afterAll, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CHARSET_WINDOW, checkBuild, MAX_ASSET_FILES, MAX_ENTRY_FILES, MAX_PRELOAD_LINKS, measureBuild } from '../../scripts/check-chunks'

const ROOT = join(__dirname, '../..')
const SCRIPT = 'scripts/check-chunks.ts'
const work = mkdtempSync(join(tmpdir(), 'check-chunks-'))
afterAll(() => rmSync(work, { recursive: true, force: true }), 60_000)

interface Shape { preloads?: number; chain?: number; assets?: number; padBeforeCharset?: number; noCharset?: boolean; noEntry?: boolean }

/** A built folder: index.html with the given head, an entry script importing a chain of files, and filler assets. */
function fixture(name: string, shape: Shape = {}): string {
  const dir = join(work, name)
  mkdirSync(join(dir, 'assets'), { recursive: true })
  const chain = shape.chain ?? 5
  // index.js imports c1.js, which imports c2.js, and so on: the entry plus `chain` files.
  for (let i = 1; i <= chain; i++) writeFileSync(join(dir, `assets/c${i}.js`), i < chain ? `import{a}from"./c${i + 1}.js";export{a};` : 'export const a=1;')
  // A dynamic import is not counted.
  writeFileSync(join(dir, 'assets/lazy.js'), 'export const z=1;')
  writeFileSync(join(dir, 'assets/index-AAAAAAAA.js'), (chain > 0 ? 'import"./c1.js";' : '') + 'const p=()=>import("./lazy.js");export{p};')
  const filler = (shape.assets ?? 10) - (chain + 2)
  for (let i = 0; i < filler; i++) writeFileSync(join(dir, `assets/f${i}.css`), 'a{}')
  const links = Array.from({ length: shape.preloads ?? 8 }, (_, i) => `<link rel="modulepreload" crossorigin href="/assets/c${(i % Math.max(chain, 1)) + 1}.js">`).join('\n')
  const head = `${' '.repeat(shape.padBeforeCharset ?? 0)}${shape.noCharset ? '' : '<meta charset="UTF-8" />'}\n<title>x</title>\n${shape.noEntry ? '' : '<script type="module" crossorigin src="/assets/index-AAAAAAAA.js"></script>'}\n${links}`
  writeFileSync(join(dir, 'index.html'), `<!doctype html><html><head>${head}</head><body></body></html>`)
  return dir
}

const run = (...args: string[]) => spawnSync(process.execPath, ['--no-warnings', '--experimental-strip-types', SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8' })

describe('measureBuild and checkBuild', () => {
  it('count the preload links, the files the first script reaches by static import and the assets, and pass a small build', () => {
    const dir = fixture('ok', { preloads: 8, chain: 5, assets: 20 })
    expect(measureBuild(dir)).toMatchObject({ preloadLinks: 8, entryFiles: 6, assetFiles: 20 })
    expect(checkBuild(dir)).toEqual([])
  })

  it('does not count a dynamic import as one of the files the first script reaches', () => {
    expect(measureBuild(fixture('dynamic', { chain: 0, assets: 5 })).entryFiles).toBe(1)
  })

  it('fails past the preload links the head may name, at the line and not before it', () => {
    expect(checkBuild(fixture('links-at', { preloads: MAX_PRELOAD_LINKS }))).toEqual([])
    expect(checkBuild(fixture('links-over', { preloads: MAX_PRELOAD_LINKS + 1 })).join()).toMatch(/modulepreload links/)
  })

  it('fails when the first script reaches too many files, at the line and not before it', () => {
    expect(checkBuild(fixture('entry-at', { chain: MAX_ENTRY_FILES - 1, assets: MAX_ENTRY_FILES + 5 }))).toEqual([])
    expect(checkBuild(fixture('entry-over', { chain: MAX_ENTRY_FILES, assets: MAX_ENTRY_FILES + 5 })).join()).toMatch(/static imports/)
  })

  it('fails when the build wrote too many asset files', () => {
    expect(checkBuild(fixture('assets-over', { assets: MAX_ASSET_FILES + 1 })).join()).toMatch(/files under assets/)
  })

  it('fails when the page names no first script, and does not pass on a count of zero', () => {
    const dir = fixture('no-entry', { noEntry: true })
    expect(measureBuild(dir)).toMatchObject({ entry: null, entryFiles: 0 })
    expect(checkBuild(dir).join()).toMatch(/no first script/)
  })

  it('fails when the charset is past the first 1024 bytes, or the page has none', () => {
    expect(checkBuild(fixture('charset-late', { padBeforeCharset: CHARSET_WINDOW })).join()).toMatch(/meta charset/)
    expect(checkBuild(fixture('charset-none', { noCharset: true })).join()).toMatch(/meta charset/)
  })
})

describe('npm run check:chunks', () => {
  it('exits 0 with a one-line account for a build within the bounds', () => {
    const r = run('--dir', fixture('cli-ok'))
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/First load within bounds: 8 preload links, 6 files from the first script/)
  })

  it('exits 1 and names the problem for a build that has grown', () => {
    const r = run('--dir', fixture('cli-bad', { preloads: 43 }))
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/43 modulepreload links/)
  })

  it('exits 1 for a build whose page names no first script', () => {
    const r = run('--dir', fixture('cli-no-entry', { noEntry: true }))
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/no first script/)
  })

  it('exits 1 for a folder with no index.html', () => {
    const r = run('--dir', join(work, 'nowhere'))
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/holds no index\.html/)
  })
})

describe('the way the first load is kept together', () => {
  const config = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8')

  it('vite.config.ts names the preload helper and core groups beside features and utils, and has no icons group (it would put every icon in every first load)', () => {
    expect(config).not.toContain("name: 'icons'")
    for (const name of ['features', 'preload-helper', 'core', 'utils']) expect(config, name).toContain(`name: '${name}'`)
    expect(config).toMatch(/name: 'preload-helper', priority: 20, minShareCount: 2/)
  })

  it('leaves the head script as it was: no import of a page file from the head, no early fetch, no stylesheet preload', () => {
    expect(config).not.toContain('entryFiles')
    expect(config).not.toContain('import(h.slice')
    expect(config).not.toContain('EARLY_LIVE_SCRIPT')
    expect(config).not.toContain('css:')
  })

  it('package.json has the script, and the CI build job runs it right after the build', () => {
    expect(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts['check:chunks']).toContain('scripts/check-chunks.ts')
    const ci = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')
    expect(ci.indexOf('run: npm run build')).toBeGreaterThan(-1)
    expect(ci.indexOf('run: npm run check:chunks')).toBeGreaterThan(ci.indexOf('run: npm run build'))
    expect(ci.indexOf('run: npm run check:chunks')).toBeLessThan(ci.indexOf('run: npm run typecheck:functions'))
  })
})
