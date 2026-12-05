// test/unit/feed-stale-switch.test.ts
//
// feedStaleNote, the switch for the yellow dot on the home page's feeds and
// its "Let the webmaster know", has a server half, since the functions cannot
// read src/lib/features.ts: FEED_STALE_REPORT_ON in functions/utils/feedStale.ts.
// The two are turned on in the same change, so they are held equal here in
// the ways test/unit/family-view-switch.test.ts holds its pair.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { FEED_STALE_REPORT_ON } from '../../functions/utils/feedStale'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const FILE = 'functions/utils/feedStale.ts'

function switchWritten(name: string): boolean {
  const found = [...read('src/lib/features.ts').matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
  expect(found, `${name} is set once in src/lib/features.ts`).toHaveLength(1)
  return found[0][1] === 'true'
}

describe('FEED_STALE_REPORT_ON follows feedStaleNote', () => {
  it('FEED_STALE_REPORT_ON equals FEATURES.feedStaleNote, and both ship off', () => {
    expect(typeof FEED_STALE_REPORT_ON).toBe('boolean')
    expect(FEED_STALE_REPORT_ON).toBe(FEATURES.feedStaleNote)
    expect(FEED_STALE_REPORT_ON).toBe(false)
  })

  it('functions/utils/feedStale.ts writes FEED_STALE_REPORT_ON once, as src/lib/features.ts writes feedStaleNote', () => {
    const found = [...read(FILE).matchAll(/^export const FEED_STALE_REPORT_ON = (true|false)$/gm)]
    expect(found).toHaveLength(1)
    expect(found[0][1] === 'true').toBe(switchWritten('feedStaleNote'))
  })

  it('FEED_STALE_REPORT_ON says what it turns on and names its switch and this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const FEED_STALE_REPORT_ON =')
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain('feedStaleNote in')
    expect(comment).toContain('test/unit/feed-stale-switch.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing', () => {
    const text = read(FILE)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })

  it('is read first in the one handler that uses it, at each call, never copied at module load', () => {
    const handler = read('functions/api/feed-stale-report.ts')
    expect(handler).toContain("import { FEED_STALE_REPORT_ON } from '../utils/feedStale'")
    const post = handler.slice(handler.indexOf('export const onRequestPost'))
    expect(post.indexOf('if (!FEED_STALE_REPORT_ON)')).toBeGreaterThan(0)
    expect(post.indexOf('if (!FEED_STALE_REPORT_ON)')).toBeLessThan(post.indexOf('parseBody'))
    expect(handler).not.toMatch(/=\s*FEED_STALE_REPORT_ON\b/)
  })

  it('is the switch both feeds read before drawing the dot', () => {
    expect(read('src/components/FacebookFeed.tsx')).toContain('FEATURES.feedStaleNote && savedAt')
    expect(read('src/components/InstagramFeed.tsx')).toContain('FEATURES.feedStaleNote && savedAt')
  })
})
