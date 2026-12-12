// test/unit/assets-cache.test.ts
//
// The caching of the built files under /assets. public/_headers sets no
// Cache-Control for /assets, because Cloudflare Pages answers an address it
// holds no file for with the app's shell (status 200, text/html): under a
// year-long `immutable` rule, a page from before a deploy that asks for a
// hashed file the deploy removed would be handed that HTML as a script, and
// a browser or the edge would keep it for a year. So:
//
// - no rule in the headers file covers /assets, or any address that would
//   reach it (a rule for every address that sets Cache-Control would too)
// - public/ holds no assets folder of its own, and vite.config.ts does not
//   rename the built files, so whatever is under /assets keeps Vite's hashed
//   default assets/[name]-[hash][extname]
// - the rules for the admin pages still keep them out of every cache, and
//   they are the only rules that set Cache-Control.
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

describe('the caching of the built files', () => {
  it('has no rule for /assets and no long or immutable Cache-Control anywhere', () => {
    expect([...rules().keys()].filter((k) => k.startsWith('/assets'))).toEqual([])
    expect(headers).not.toMatch(/immutable/i)
    expect(headers).not.toMatch(/max-age=\d{5,}/)
  })

  it('has no unhashed file under public/assets, and the build\'s file names are Vite\'s hashed default', () => {
    expect(existsSync(join(ROOT, 'public/assets'))).toBe(false)
    const config = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8')
    for (const key of ['assetFileNames', 'entryFileNames', 'chunkFileNames', 'assetsDir']) expect(config, key).not.toContain(key)
  })

  it('keeps the admin pages private, and sets Cache-Control for no other address', () => {
    const all = rules()
    expect(all.get('/admin')).toContain('Cache-Control: private, no-store')
    expect(all.get('/admin/*')).toContain('Cache-Control: private, no-store')
    const withCache = [...all.entries()].filter(([, lines]) => lines.some((l) => l.startsWith('Cache-Control'))).map(([k]) => k)
    expect(withCache).toEqual(['/admin', '/admin/*'])
  })
})
