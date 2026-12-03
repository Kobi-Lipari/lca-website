// test/unit/club-photos-switch.test.ts
//
// clubPhotos, the switch for a club's photos (WS09 step 36), has a server
// half, since the functions cannot read src/lib/features.ts (brief 0.2):
// CLUB_PHOTOS_ON in functions/utils/clubs/photoSwitch.ts. The two are turned
// on in the same change, so they are held equal here in the four ways
// test/unit/creation-switch.test.ts holds its pair: as the modules export
// them; as each file writes its value, once, the way vite.config.ts's
// switchInBuild reads src/lib/features.ts; by the comment above the
// constant, which says what it turns on and names the switch and this file;
// and by the constant's file reading no setting of its surroundings and
// importing nothing, so nothing outside the code can turn it on.
//
// The photos live in the keepers' editor, so the site draws them only with
// clubKeepers on as well (photosOn in src/areas/clubs/switches.ts), as the
// server answers them only with CLUB_KEEPERS_ON set.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES, type FeatureName, type Features } from '@/lib/features'
import { photosOn } from '@/areas/clubs/switches'
import { CLUB_PHOTOS_ON } from '../../functions/utils/clubs/photoSwitch'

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

const PAIR = { feature: 'clubPhotos', constant: 'CLUB_PHOTOS_ON', file: 'functions/utils/clubs/photoSwitch.ts', value: CLUB_PHOTOS_ON } as const

describe('CLUB_PHOTOS_ON follows clubPhotos', () => {
  it('CLUB_PHOTOS_ON equals FEATURES.clubPhotos, and both ship off', () => {
    expect(typeof PAIR.value).toBe('boolean')
    expect(PAIR.value).toBe(FEATURES[PAIR.feature])
    expect(PAIR.value).toBe(false)
  })

  it('functions/utils/clubs/photoSwitch.ts writes CLUB_PHOTOS_ON as src/lib/features.ts writes clubPhotos', () => {
    expect(constantWritten(PAIR.file, PAIR.constant)).toBe(switchWritten(PAIR.feature))
  })

  it('CLUB_PHOTOS_ON says what it turns on and names its switch and this file', () => {
    const text = read(PAIR.file)
    const at = text.indexOf(`export const ${PAIR.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(PAIR.feature)
    expect(comment).toContain('test/unit/club-photos-switch.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing: a constant in the code alone', () => {
    const text = read(PAIR.file)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })
})

describe('photosOn', () => {
  const NAMES = Object.keys(FEATURES) as FeatureName[]
  const ALL_OFF = Object.fromEntries(NAMES.map((n) => [n, false])) as Features
  const withOn = (...names: FeatureName[]): Features => ({ ...ALL_OFF, ...Object.fromEntries(names.map((n) => [n, true])) })

  it('holds only with clubPhotos and clubKeepers both on, and is off as the tree ships', () => {
    expect(photosOn(withOn('clubPhotos', 'clubKeepers'))).toBe(true)
    expect(photosOn(withOn('clubPhotos'))).toBe(false)
    expect(photosOn(withOn('clubKeepers'))).toBe(false)
    expect(photosOn()).toBe(false)
  })
})
