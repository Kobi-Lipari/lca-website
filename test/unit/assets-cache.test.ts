// test/unit/assets-cache.test.ts
//
// The long cache of the built files. public/_headers gives everything under
// /assets a year and `immutable`, which is right only while every file there
// has a hash of its contents in its name. So:
//
// - the rule is there, once, with exactly that value, and public/ holds no
//   assets folder of its own (whatever is put there would be copied to
//   /assets as it is named and cached for a year)
// - vite.config.ts does not rename the built files: no assetFileNames,
//   entryFileNames or chunkFileNames, so the build keeps its default
//   assets/[name]-[hash][extname] for the scripts, the stylesheet, the fonts
//   and the pictures
// - the rules before it still keep the admin pages out of every cache, and
//   the one for every page does not set Cache-Control, so no rule fights
//   another over it.
//
// Reads files; starts no build.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../..')
const headers = readFileSync(join(ROOT, 'public/_headers'), 'utf8')

/** The rules of the headers file: an address line, then its indented header lines. */
function rules(): Map<string, string[]> {
  const out = new Map<string, string[]>()
  let current: string | null = null
  for (const line of headers.split('\n')) {
    if (line.startsWith('#') || line.trim() === '') continue
    if (/^\S/.test(line)) {
      current = line.trim()
      out.set(current, [])
    } else if (current) out.get(current)!.push(line.trim())
  }
  return out
}

describe('the long cache of the hashed files', () => {
  it('gives /assets/* a year and immutable, in one rule', () => {
    const all = rules()
    expect([...all.keys()].filter((k) => k.startsWith('/assets'))).toEqual(['/assets/*'])
    expect(all.get('/assets/*')).toEqual(['Cache-Control: public, max-age=31536000, immutable'])
  })

  it('has no unhashed file for the rule to hold: nothing in public/assets, and the build\'s file names are Vite\'s hashed default', () => {
    expect(existsSync(join(ROOT, 'public/assets'))).toBe(false)
    const config = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8')
    for (const key of ['assetFileNames', 'entryFileNames', 'chunkFileNames', 'assetsDir']) expect(config, key).not.toContain(key)
  })

  it('keeps the champion photographs a week, and not as immutable: their names carry no hash', () => {
    expect(rules().get('/champions/photos/*')).toEqual(['Cache-Control: public, max-age=604800, stale-while-revalidate=2592000'])
  })

  it('leaves the other rules their own words: the admin pages stay private, and no other rule sets Cache-Control for the pages', () => {
    const all = rules()
    expect(all.get('/admin')).toContain('Cache-Control: private, no-store')
    expect(all.get('/admin/*')).toContain('Cache-Control: private, no-store')
    const withCache = [...all.entries()].filter(([, lines]) => lines.some((l) => l.startsWith('Cache-Control'))).map(([k]) => k)
    expect(withCache).toEqual(['/admin', '/admin/*', '/assets/*', '/champions/photos/*'])
  })
})
