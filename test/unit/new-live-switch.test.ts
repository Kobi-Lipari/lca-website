// test/unit/new-live-switch.test.ts
//
// newLive, the switch for the live pages, has a server half, since the functions cannot read
// src/lib/features.ts (brief 0.2): NEW_LIVE_ON in functions/utils/live/published.ts. The two are
// turned on in the same change, so they are held equal here: as the modules export them, and as each
// file writes its value, once.
//
// It also holds the assumption that keeps newLive off today: nothing under functions/ or workers/
// writes round_publications yet, so the live pages, which show an event under way only for rounds
// that are published, would show none of its pairings. When a publish action lands, this case fails
// on purpose: read the note above newLive in src/lib/features.ts, then move it.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { NEW_LIVE_ON } from '../../functions/utils/live/published'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

function written(path: string, pattern: RegExp): boolean {
  const found = [...read(path).matchAll(pattern)]
  expect(found, `${path} writes its value once`).toHaveLength(1)
  return found[0][1] === 'true'
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === 'node_modules' || name === '.wrangler') return []
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) ? [path] : []
  })
}

describe('newLive and NEW_LIVE_ON', () => {
  it('are equal as exported', () => {
    expect(NEW_LIVE_ON).toBe(FEATURES.newLive)
  })

  it('are equal as each file writes them', () => {
    expect(written('functions/utils/live/published.ts', /^export const NEW_LIVE_ON = (true|false)$/gm))
      .toBe(written('src/lib/features.ts', /^\s*newLive:\s*(true|false),/gm))
  })

  it('stays off while nothing writes round_publications, which the live pages need to show a round', () => {
    const writers = ['functions', 'workers']
      .flatMap((dir) => sourceFiles(join(ROOT, dir)))
      .filter((file) => !/\.test\.ts$/.test(file) && !file.includes('/db/schema.ts'))
      .filter((file) => /INSERT\s+(?:OR\s+\w+\s+)?INTO\s+round_publications|insert\(\s*roundPublications\s*\)|UPDATE\s+round_publications/i.test(readFileSync(file, 'utf8')))
    expect(writers, 'a publish action now writes round_publications; revisit the note above newLive').toEqual([])
    expect(FEATURES.newLive).toBe(false)
  })
})
