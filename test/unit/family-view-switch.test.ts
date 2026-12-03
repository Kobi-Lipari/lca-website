// test/unit/family-view-switch.test.ts
//
// familyView, the switch for a parent switching to a child's page (decision
// 104), has a server half, since the functions cannot read
// src/lib/features.ts: FAMILY_VIEW_ON in functions/utils/familyView.ts. The
// two are turned on in the same change, so they are held equal here in the
// four ways test/unit/board-photos-switch.test.ts holds its pair: as the
// modules export them; as each file writes its value, once; by the comment
// above the constant, which says what it turns on and names the switch and
// this file; and by the constant's file reading no setting of its
// surroundings and importing nothing, so nothing outside the code can turn
// it on.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { FAMILY_VIEW_ON } from '../../functions/utils/familyView'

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

const PAIR = { feature: 'familyView', constant: 'FAMILY_VIEW_ON', file: 'functions/utils/familyView.ts', value: FAMILY_VIEW_ON } as const

describe('FAMILY_VIEW_ON follows familyView', () => {
  it('FAMILY_VIEW_ON equals FEATURES.familyView, and both ship off', () => {
    expect(typeof PAIR.value).toBe('boolean')
    expect(PAIR.value).toBe(FEATURES[PAIR.feature])
    expect(PAIR.value).toBe(false)
  })

  it('functions/utils/familyView.ts writes FAMILY_VIEW_ON as src/lib/features.ts writes familyView', () => {
    expect(constantWritten(PAIR.file, PAIR.constant)).toBe(switchWritten(PAIR.feature))
  })

  it('FAMILY_VIEW_ON says what it turns on and names its switch and this file', () => {
    const text = read(PAIR.file)
    const at = text.indexOf(`export const ${PAIR.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(PAIR.feature)
    expect(comment).toContain('test/unit/family-view-switch.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing: a constant in the code alone', () => {
    const text = read(PAIR.file)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })

  it('is read inside the one handler that uses it, at each call, never copied at module load', () => {
    const handler = read('functions/api/me/children/[id].ts')
    expect(handler).toContain("import { FAMILY_VIEW_ON } from '../../../utils/familyView'")
    const get = handler.slice(handler.indexOf('export const onRequestGet'))
    expect(get.indexOf('if (!FAMILY_VIEW_ON)')).toBeGreaterThan(0)
    expect(get.indexOf('if (!FAMILY_VIEW_ON)')).toBeLessThan(get.indexOf('requireAuthedMember'))
    expect(handler).not.toMatch(/=\s*FAMILY_VIEW_ON\b/)
  })
})
