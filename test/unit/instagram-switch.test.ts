// test/unit/instagram-switch.test.ts
//
// instagram, the switch for LCA's Instagram links and the home page's
// Instagram section, has a server half, since the functions cannot read
// src/lib/features.ts: INSTAGRAM_ON in functions/utils/instagram.ts. The two
// are turned on in the same change, so they are held equal here in the ways
// test/unit/family-view-switch.test.ts holds its pair: as the modules export
// them; as each file writes its value, once; by the comment above the
// constant, which says what it turns on and names the switch and this file;
// by the constant's file reading no setting of its surroundings and importing
// nothing; and by the one handler reading it first, at each call.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { INSTAGRAM_ON } from '../../functions/utils/instagram'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

function switchWritten(name: string): boolean {
  const found = [...read('src/lib/features.ts').matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
  expect(found, `${name} is set once in src/lib/features.ts`).toHaveLength(1)
  return found[0][1] === 'true'
}

function constantWritten(path: string, name: string): boolean {
  const found = [...read(path).matchAll(new RegExp(`^export const ${name} = (true|false)$`, 'gm'))]
  expect(found, `${name} is set once in ${path}`).toHaveLength(1)
  return found[0][1] === 'true'
}

const FILE = 'functions/utils/instagram.ts'

describe('INSTAGRAM_ON follows instagram', () => {
  it('INSTAGRAM_ON equals FEATURES.instagram, and both ship off', () => {
    expect(typeof INSTAGRAM_ON).toBe('boolean')
    expect(INSTAGRAM_ON).toBe(FEATURES.instagram)
    expect(INSTAGRAM_ON).toBe(false)
  })

  it('functions/utils/instagram.ts writes INSTAGRAM_ON as src/lib/features.ts writes instagram', () => {
    expect(constantWritten(FILE, 'INSTAGRAM_ON')).toBe(switchWritten('instagram'))
  })

  it('INSTAGRAM_ON says what it turns on and names its switch and this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const INSTAGRAM_ON =')
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain('instagram in src/lib/features.ts')
    expect(comment).toContain('test/unit/instagram-switch.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing: a constant in the code alone', () => {
    const text = read(FILE)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })

  it('is read first in the one handler that uses it, at each call, never copied at module load', () => {
    const handler = read('functions/api/instagram-posts.ts')
    expect(handler).toContain('import { INSTAGRAM_ON } from "../utils/instagram";')
    const get = handler.slice(handler.indexOf('export const onRequestGet'))
    expect(get.indexOf('if (!INSTAGRAM_ON)')).toBeGreaterThan(0)
    expect(get.indexOf('if (!INSTAGRAM_ON)')).toBeLessThan(get.indexOf('env.INSTAGRAM_ACCESS_TOKEN'))
    expect(handler).not.toMatch(/=\s*INSTAGRAM_ON\b/)
  })

  it('is the switch the home page\'s section and today\'s header and footer read', () => {
    expect(read('src/pages/HomePage.tsx')).toContain('{FEATURES.instagram && <InstagramFeed limit={6} />}')
    expect(read('src/components/layout/Navbar.tsx').match(/FEATURES\.instagram &&/g)).toHaveLength(2)
    expect(read('src/components/layout/Footer.tsx')).toContain('{FEATURES.instagram && <TodaysInstagramButton />}')
  })
})
