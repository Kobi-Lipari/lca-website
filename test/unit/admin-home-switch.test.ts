// test/unit/admin-home-switch.test.ts
//
// adminHome, the switch for the admin home,
// has a server half, since the functions cannot read src/lib/features.ts
// (brief 0.2): ADMIN_HOME_ON in functions/utils/admin/queue.ts. The
// two are turned on in the same change, so they are held equal here in the
// four ways test/unit/public-answer-switches.test.ts holds the trim's pairs:
// as the modules export them; as each file writes its value, once, the way
// vite.config.ts's switchInBuild reads src/lib/features.ts; by the comment
// above the constant, which says what it turns on and names the switch and
// this file; and by the constant's file reading no setting of its
// environment, so nothing outside the code can turn it on.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { ADMIN_HOME_ON } from '../../functions/utils/admin/queue'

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

const PAIR = { feature: 'adminHome', constant: 'ADMIN_HOME_ON', file: 'functions/utils/admin/queue.ts', value: ADMIN_HOME_ON } as const

describe('ADMIN_HOME_ON follows adminHome', () => {
  it('ADMIN_HOME_ON equals FEATURES.adminHome', () => {
    expect(typeof PAIR.value).toBe('boolean')
    expect(PAIR.value).toBe(FEATURES[PAIR.feature])
  })

  it('functions/utils/admin/queue.ts writes ADMIN_HOME_ON as src/lib/features.ts writes adminHome', () => {
    expect(constantWritten(PAIR.file, PAIR.constant)).toBe(switchWritten(PAIR.feature))
  })

  it('ADMIN_HOME_ON says what it turns on and names its switch and this file', () => {
    const text = read(PAIR.file)
    const at = text.indexOf(`export const ${PAIR.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(PAIR.feature)
    expect(comment).toContain('test/unit/admin-home-switch.test.ts')
  })

  it('reads no setting of the environment: a constant in the code alone', () => {
    expect(read(PAIR.file)).not.toMatch(/\benv\b|process\.|import\.meta/)
  })
})
