// test/unit/board-photos-switch.test.ts
//
// boardPhotosSelf, the switch for a seat holder's own photo on the Board page
// (decision 19), has a server half, since the functions cannot read
// src/lib/features.ts (brief 0.2): BOARD_PHOTOS_SELF_ON in
// functions/utils/boardPhotos.ts. The two are turned on in the same change,
// so they are held equal here in the four ways
// test/unit/creation-switch.test.ts holds its pair: as the modules export
// them; as each file writes its value, once, the way vite.config.ts's
// switchInBuild reads src/lib/features.ts; by the comment above the
// constant, which says what it turns on and names the switch and this file;
// and by the constant's file reading no setting of its surroundings and
// importing nothing, so nothing outside the code can turn it on.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { BOARD_PHOTOS_SELF_ON } from '../../functions/utils/boardPhotos'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

/** The switch's value as src/lib/features.ts writes it: the one `name: true,` or `name: false,` line. */
function switchWritten(name: string): boolean {
  const found = [...read('src/lib/features.ts').matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
  expect(found, `${name} is set once in src/lib/features.ts`).toHaveLength(1)
  return found[0][1] === 'true'
}

/** The constant's value as its file writes it: the one `export const NAME = true` or `= false` line. */
function constantWritten(path: string, name: string): boolean {
  const found = [...read(path).matchAll(new RegExp(`^export const ${name} = (true|false)$`, 'gm'))]
  expect(found, `${name} is set once in ${path}`).toHaveLength(1)
  return found[0][1] === 'true'
}

const PAIR = { feature: 'boardPhotosSelf', constant: 'BOARD_PHOTOS_SELF_ON', file: 'functions/utils/boardPhotos.ts', value: BOARD_PHOTOS_SELF_ON } as const

describe('BOARD_PHOTOS_SELF_ON follows boardPhotosSelf', () => {
  it('BOARD_PHOTOS_SELF_ON equals FEATURES.boardPhotosSelf, and both ship off', () => {
    expect(typeof PAIR.value).toBe('boolean')
    expect(PAIR.value).toBe(FEATURES[PAIR.feature])
    expect(PAIR.value).toBe(false)
  })

  it('functions/utils/boardPhotos.ts writes BOARD_PHOTOS_SELF_ON as src/lib/features.ts writes boardPhotosSelf', () => {
    expect(constantWritten(PAIR.file, PAIR.constant)).toBe(switchWritten(PAIR.feature))
  })

  it('BOARD_PHOTOS_SELF_ON says what it turns on and names its switch and this file', () => {
    const text = read(PAIR.file)
    const at = text.indexOf(`export const ${PAIR.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(PAIR.feature)
    expect(comment).toContain('test/unit/board-photos-switch.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing: a constant in the code alone', () => {
    const text = read(PAIR.file)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })
})
